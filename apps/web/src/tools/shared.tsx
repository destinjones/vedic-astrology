import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Engine, GrahaId, KpChart } from '@vedic/engine';
import { CITIES, type City } from '../data/cities';
import { readLastChart } from '../lib/lastChart';
import { NAKSHATRAS, PLANET_BY_ID, signInfo } from '../data/constants';
import { searchPlaces } from '../engine';
import { Orb } from '../components/Orb';
import { ART, grahaArt } from '../data/art';
import { onWheel, spread, wedge } from '../lib/chartLayout';

// ------------------------------------------------------------ engine

let enginePromise: Promise<Engine> | null = null;
/** The Swiss Ephemeris engine, loaded once on first use */
export function useEngine() {
  const [engine, setEngine] = useState<Engine | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!enginePromise) {
      enginePromise = import('@vedic/engine').then((m) => m.createEngine());
      enginePromise.catch(() => { enginePromise = null; });
    }
    let live = true;
    enginePromise.then((e) => live && setEngine(e)).catch((e) => live && setError(String(e?.message ?? e)));
    return () => { live = false; };
  }, []);
  return { engine, error };
}

// ------------------------------------------------------------ the page of one tool

/**
 * A tool's page: its form on the left, the answer on the right, and wide results below.
 * Until there is an answer the right side explains the method; after that the same words fold up under the form.
 */
export function ToolLayout({ title, form, helpTitle, help, beside, children, answer }: {
  title: string; form: ReactNode; helpTitle: string; help: ReactNode;
  /** goes under the form */ beside?: ReactNode;
  /** goes on the right */ answer?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <>
      <div className="tools-grid">
        <div className="tools-stack">
          <section className="card">
            <div className="card-head"><h3>{title}</h3></div>
            {form}
            {answer && <details className="kp-explain"><summary>{helpTitle}</summary>{help}</details>}
          </section>
          {beside}
        </div>
        <div className="tools-stack">
          {answer || (
            <section className="card tools-help">
              <div className="card-head"><h3>{helpTitle}</h3></div>
              {help}
            </section>
          )}
        </div>
      </div>
      {children}
    </>
  );
}

// ------------------------------------------------------------ places and saved birth

export interface Place extends City {}

export interface SavedBirth { name?: string; date: string; time: string; place: string; latitude: number; longitude: number; timezone: string }

/** The birth details last used in the chart explorer (same browser) */
export function loadSavedBirth(): SavedBirth | null {
  try {
    const v = readLastChart() as SavedBirth | null;
    if (typeof v?.date === 'string' && typeof v?.time === 'string' && Number.isFinite(v?.latitude)) return v;
  } catch { /* ignore */ }
  return null;
}

const PLACE_KEY = 'vedic.tools.place';
export function loadPlace(): Place {
  try { const s = localStorage.getItem(PLACE_KEY); if (s) return JSON.parse(s); } catch { /* ignore */ }
  const b = loadSavedBirth();
  if (b) return { name: b.place, latitude: b.latitude, longitude: b.longitude, timezone: b.timezone };
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return CITIES.find((c) => c.timezone === zone) ?? CITIES[0];
}
export function savePlace(p: Place) {
  try { localStorage.setItem(PLACE_KEY, JSON.stringify(p)); } catch { /* ignore */ }
}

/** City search box: offline list first, Open-Meteo search as you type */
export function PlaceField({ label, value, onChange }: { label: string; value: Place; onChange: (p: Place) => void }) {
  const [text, setText] = useState(value.name);
  const [open, setOpen] = useState(false);
  const [remote, setRemote] = useState<City[]>([]);
  useEffect(() => setText(value.name), [value.name]);
  const offline = useMemo(() => {
    const q = text.trim().toLowerCase();
    if (q.length < 2) return [];
    return CITIES.filter((c) => c.name.toLowerCase().includes(q)).slice(0, 4);
  }, [text]);
  useEffect(() => {
    const q = text.trim();
    if (!open || q.length < 3 || q === value.name) { setRemote([]); return; }
    const ctl = new AbortController();
    const t = setTimeout(() => {
      searchPlaces(q, ctl.signal)
        .then((r) => setRemote(r.map((g) => ({ name: g.name, latitude: g.latitude, longitude: g.longitude, timezone: g.timezone }))))
        .catch(() => {});
    }, 400);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [text, open, value.name]);
  const matches = useMemo(() => {
    const seen = new Set<string>();
    return [...remote, ...offline].filter((c) => (seen.has(c.name) ? false : (seen.add(c.name), true))).slice(0, 7);
  }, [remote, offline]);
  return (
    <label className="field place-field">
      <span>{label}</span>
      <input
        value={text}
        onChange={(e) => { setText(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Start typing a city…"
      />
      {open && matches.length > 0 && (
        <ul className="suggest">
          {matches.map((c) => (
            <li key={c.name}>
              <button type="button" onMouseDown={() => { onChange(c); setText(c.name); setOpen(false); }}>
                {c.name} <small className="muted">{c.timezone}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
      <small className="muted">{value.latitude.toFixed(3)}°, {value.longitude.toFixed(3)}° · {value.timezone}</small>
    </label>
  );
}

// ------------------------------------------------------------ formatting

export const pname = (g: GrahaId) => PLANET_BY_ID[g].name;
export function Planet({ id, short, retrograde }: { id: GrahaId; short?: boolean; retrograde?: boolean }) {
  const p = PLANET_BY_ID[id];
  return (
    <span className="kp-planet" title={p.name}>
      <Orb id={id} size={24} />{short ? p.abbr : p.name}
      {retrograde && id !== 'rahu' && id !== 'ketu' && <small className="kp-retro" title="Retrograde">R</small>}
    </span>
  );
}
export const dms = (deg: number) => {
  let s = Math.round(deg * 3600);
  const d = Math.floor(s / 3600); s -= d * 3600;
  const m = Math.floor(s / 60); s -= m * 60;
  return `${d}°${String(m).padStart(2, '0')}′${String(s).padStart(2, '0')}″`;
};
export const signDeg = (lon: number) => {
  const sign = Math.floor(lon / 30) + 1;
  return `${signInfo(sign).short} ${dms(lon - (sign - 1) * 30)}`;
};
export const nakName = (n: number) => NAKSHATRAS[n - 1].name;

export function fmtLocal(iso: string, tz: string, opts: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' }) {
  try { return new Intl.DateTimeFormat(undefined, { ...opts, timeZone: tz }).format(new Date(iso)); } catch { return iso; }
}
/** "YYYY-MM-DD" and "HH:mm" for an instant in a zone */
export function localParts(d: Date, tz: string) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
export const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;

// ------------------------------------------------------------ KP tables, used by KP and Prashna

export function KpCuspTable({ chart, highlight }: { chart: KpChart; highlight?: number }) {
  return (
    <div className="table-wrap">
      <table className="kp-table">
        <thead><tr><th>Cusp</th><th>Position</th><th>Sign lord</th><th>Star lord</th><th>Sub lord</th><th>Sub-sub</th><th title="KP horary number">No.</th></tr></thead>
        <tbody>
          {chart.cusps.map((c) => (
            <tr key={c.house} className={highlight === c.house ? 'is-hl' : ''}>
              <td><b>{c.house}</b></td>
              <td className="mono">{signDeg(c.longitude)}</td>
              <td><Planet id={c.lords.sign} short /></td>
              <td><Planet id={c.lords.star} short /></td>
              <td className="kp-sub"><Planet id={c.lords.sub} short /></td>
              <td><Planet id={c.lords.subSub} short /></td>
              <td className="mono muted">{c.kpNumber}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const ORDER: GrahaId[] = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'rahu', 'ketu'];

export function KpPlanetTable({ chart }: { chart: KpChart }) {
  return (
    <div className="table-wrap">
      <table className="kp-table">
        <thead><tr><th>Planet</th><th>Position</th><th>Bhava</th><th>Nakshatra</th><th>Star lord</th><th>Sub lord</th><th>Sub-sub</th></tr></thead>
        <tbody>
          {ORDER.map((g) => {
            const p = chart.planets[g];
            return (
              <tr key={g}>
                <td><Planet id={g} retrograde={p.retrograde} /></td>
                <td className="mono">{signDeg(p.longitude)}</td>
                <td>{p.house}</td>
                <td>{nakName(p.nakshatra)}</td>
                <td><Planet id={p.lords.star} short /></td>
                <td className="kp-sub"><Planet id={p.lords.sub} short /></td>
                <td><Planet id={p.lords.subSub} short /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const hs = (xs: number[]) => (xs.length ? xs.join(', ') : '–');

export function KpSignificationTable({ chart, mark }: { chart: KpChart; mark?: { good: number[]; bad: number[] } }) {
  const cell = (xs: number[]) => (
    <span className="kp-houses">
      {xs.length ? xs.map((h) => <span key={h} className={mark?.good.includes(h) ? 'h-good' : mark?.bad.includes(h) ? 'h-bad' : ''}>{h}</span>) : '–'}
    </span>
  );
  return (
    <div className="table-wrap">
      <table className="kp-table">
        <thead>
          <tr>
            <th>Planet</th>
            <th title="Houses occupied by the planet's star lord">A · star lord's bhava</th>
            <th title="House the planet occupies">B · own bhava</th>
            <th title="Houses owned by the star lord">C · star lord owns</th>
            <th title="Houses the planet owns">D · owns</th>
            <th>All</th>
          </tr>
        </thead>
        <tbody>
          {ORDER.map((g) => {
            const s = chart.significations[g];
            return (
              <tr key={g}>
                <td><Planet id={g} /></td>
                <td>{cell(s.levelA)}</td>
                <td>{cell(s.levelB)}</td>
                <td>{cell(s.levelC)}</td>
                <td>{cell(s.levelD)}{s.agent.length > 0 && <small className="muted" title="Nodes act for their sign lord"> +{hs(s.agent)}</small>}</td>
                <td>{cell(s.houses)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function KpHouseTable({ chart }: { chart: KpChart }) {
  const ps = (xs: GrahaId[]) => (xs.length ? <span className="kp-plist">{xs.map((g) => <Planet key={g} id={g} short />)}</span> : <span className="muted">–</span>);
  return (
    <div className="table-wrap">
      <table className="kp-table">
        <thead><tr><th>House</th><th>A · in star of occupants</th><th>B · occupants</th><th>C · in star of owner</th><th>D · owner</th></tr></thead>
        <tbody>
          {chart.houseSignificators.map((h) => (
            <tr key={h.house}>
              <td><b>{h.house}</b></td>
              <td>{ps(h.levelA)}</td>
              <td>{ps(h.levelB)}</td>
              <td>{ps(h.levelC)}</td>
              <td>{ps(h.levelD)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function RulingPlanets({ chart }: { chart: KpChart }) {
  const r = chart.ruling;
  const rows: [string, GrahaId][] = [
    ['Lagna sub lord', r.lagnaSubLord],
    ['Lagna star lord', r.lagnaStarLord],
    ['Lagna sign lord', r.lagnaSignLord],
    ['Moon star lord', r.moonStarLord],
    ['Moon sign lord', r.moonSignLord],
    ['Day lord', r.dayLord],
  ];
  return (
    <div>
      <div className="kp-rp">
        {rows.map(([k, g]) => (
          <div key={k} className="kp-rp-item"><small className="muted">{k}</small><Planet id={g} /></div>
        ))}
      </div>
      <p className="muted kp-note">Ruling planets, strongest first: {r.planets.map(pname).join(', ')}.</p>
    </div>
  );
}

/** The gold zodiac wheel with the chart's own unequal houses in its middle. The ascendant is on the left. */
export function KpWheel({ chart, highlight }: { chart: KpChart; highlight?: number }) {
  const rim = 157;
  const k = rim / ART.radii.rim;
  const inner = Math.min(ART.radii.rashiInner, ART.radii.nakshatraInner) * k;
  const hub = 30;
  const turn = chart.cusps[0].longitude - 180;
  const polar = onWheel(turn);
  const plate = (20.4 / 20) * rim * 2;
  const around = spread(ORDER.map((g) => chart.planets[g].longitude), 10.8);
  return (
    <svg viewBox="0 0 400 400" className="wheel-svg wheel-art kp-wheel" role="img" aria-label={`KP chart, ${signInfo(Math.floor(chart.cusps[0].longitude / 30) + 1).name} rising`}>
      <g transform={`rotate(${turn} 200 200)`}>
        <image href={ART.wheelDisc} x={200 - plate / 2} y={200 - plate / 2} width={plate} height={plate} />
      </g>
      <circle cx={200} cy={200} r={inner} className="kp-wheel-floor" />
      {chart.cusps.map((c, i) => {
        const span = (chart.cusps[(i + 1) % 12].longitude - c.longitude + 360) % 360;
        const [x, y] = polar(c.longitude + span / 2, inner * 0.72);
        return (
          <g key={c.house}>
            <path d={wedge(polar, c.longitude, c.longitude + span, hub, inner)} className={`kp-wheel-house${highlight === c.house ? ' is-hl' : ''}`} />
            <text x={x} y={y} className="kp-wheel-num" textAnchor="middle" dominantBaseline="central">{c.house}</text>
          </g>
        );
      })}
      {chart.cusps.map((c) => {
        const [x1, y1] = polar(c.longitude, hub);
        const [x2, y2] = polar(c.longitude, c.house % 3 === 1 ? rim + 3 : inner);
        return <line key={c.house} x1={x1} y1={y1} x2={x2} y2={y2} className={c.house % 3 === 1 ? 'kp-wheel-angle' : 'kp-wheel-cusp'} />;
      })}
      <circle cx={200} cy={200} r={hub} className="kp-wheel-hub" />
      {ORDER.map((g, i) => {
        const p = PLANET_BY_ID[g];
        const lon = chart.planets[g].longitude;
        const [x, y] = polar(around[i], 180);
        const r = 15;
        return (
          <g key={g} className="wheel-planet">
            <path className="wheel-tie" d={`M${polar(lon, rim * 0.985)} L${polar(lon, rim * 1.035)} L${x},${y}`} />
            <circle cx={x} cy={y} r={r + 1.2} />
            <image href={grahaArt(g).orb} x={x - r} y={y - r} width={2 * r} height={2 * r} />
            <text className="chart-abbr" x={x} y={y + r + 3} textAnchor="middle">{p.abbr}</text>
            <title>{`${p.name} ${signDeg(lon)}, house ${chart.planets[g].house}`}</title>
          </g>
        );
      })}
    </svg>
  );
}
