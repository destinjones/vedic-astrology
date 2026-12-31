/**
 * Best places to live: the chart moved to cities around the world (lib/places.ts), shown as a podium,
 * a map with the planet lines, a top ten and the reasons for whichever city is picked.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { GRAHAS, type Chart as EngineChart, type Engine, type GrahaId } from '@vedic/engine';
import { LAND } from '@vedic/sky/land';
import type { BirthInput } from '../types/chart';
import { birthQuality } from '../lib/birthQuality';
import { countryName, loadGazetteer, searchPlacesIn, type GazetteerPlace } from '../lib/gazetteer';
import {
  GOAL_LABEL, GOALS, kmBetween, LINE_KINDS, LINE_LABEL, planetLine, reasons, scoreFor, scorePlace, skyFrame, spreadOut, verdict,
  type Factor, type Goal, type Longitudes, type PlaceScore,
} from '../lib/places';
import { useI18n } from '../i18n';
import { Orb } from './Orb';
import './places.css';

interface Props {
  context: { engine: Engine; chart: EngineChart };
  input: BirthInput;
}

type View = Goal | 'overall';
interface City { key: string; name: string; country: string; latitude: number; longitude: number }
type Ranked = City & { score: PlaceScore };

const VIEWS: View[] = ['overall', ...GOALS];
const viewLabel = (v: View) => (v === 'overall' ? 'All round' : GOAL_LABEL[v]);
const ICON: Record<View, string> = { overall: '✦', career: '▲', love: '♥', money: '◆', health: '✚', peace: '☾' };

/** Large cities for the world view; smaller ones once a country is chosen. */
const WORLD = { minPop: 250_000, apart: 120, limit: 900, listApart: 900 };
const COUNTRY = { minPop: 20_000, apart: 30, limit: 600, listApart: 80 };

const tone = (score: number) => verdict(score).toLowerCase();
const cityOf = (p: GazetteerPlace): City => ({
  key: `${p.latitude},${p.longitude}`, name: p.name, country: [p.admin, countryName(p.country)].filter(Boolean).join(', '),
  latitude: p.latitude, longitude: p.longitude,
});

function Ring({ score, size = 62 }: { score: number; size?: number }) {
  return (
    <span className={`pl-ring is-${tone(score)}`} style={{ width: size, height: size, '--p': score } as React.CSSProperties} role="img" aria-label={`Score ${score} out of 100, ${verdict(score)}`}>
      <b>{score}</b>
    </span>
  );
}

function Why({ factor, hard }: { factor: Factor; hard?: boolean }) {
  return (
    <li className={hard ? 'is-hard' : 'is-good'}>
      <Orb id={factor.planet} size={30} />
      <span>{factor.text}</span>
    </li>
  );
}

/* ---------- map ---------- */

interface Box { x: number; y: number; w: number }
const WORLD_BOX: Box = { x: 0, y: 0, w: 360 };

/** Line colours that stay apart from each other on the dark map (the planets' own glows are too alike). */
const LINE_COLOR: Record<GrahaId, string> = {
  sun: '#ffb347', moon: '#e8ecff', mars: '#ff6b5e', mercury: '#5fe3a1', jupiter: '#ffd84d',
  venus: '#ff8fd0', saturn: '#6f9bff', rahu: '#b58cff', ketu: '#4fd6d6',
};

/** A 2:1 window holding all the points, with a margin. */
function boxAround(points: { latitude: number; longitude: number }[], min = 30): Box {
  const xs = points.map((p) => p.longitude + 180);
  const ys = points.map((p) => 90 - p.latitude);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const w = Math.min(360, Math.max(min, (x1 - x0) * 1.2, (y1 - y0) * 2.4));
  const clamp = (v: number, hi: number) => Math.max(0, Math.min(hi, v));
  return { x: clamp((x0 + x1) / 2 - w / 2, 360 - w), y: clamp((y0 + y1) / 2 - w / 4, 180 - w / 2), w };
}

interface MapProps {
  box: Box;
  cities: Ranked[];
  top: Ranked[];
  view: View;
  picked?: Ranked;
  born: { latitude: number; longitude: number };
  lines: { planet: GrahaId; name: string; parts: { kind: string; label: string; points: { latitude: number; longitude: number }[][] }[] }[];
  onPick: (key: string) => void;
}

function PlacesMap({ box, cities, top, view, picked, born, lines, onPick }: MapProps) {
  // sizes are set for the whole world and shrink with the window, so pins look the same when zoomed
  const k = box.w / 360;
  const x = (lon: number) => lon + 180;
  const y = (lat: number) => 90 - lat;
  return (
    <svg className="pl-map" viewBox={`${box.x} ${box.y} ${box.w} ${box.w / 2}`} role="img" aria-label="Map of the best places for your chart. The same places are listed below it.">
      <rect x="0" y="0" width="360" height="180" className="sea" />
      {[-60, -30, 0, 30, 60].map((lat) => <line key={lat} x1="0" x2="360" y1={y(lat)} y2={y(lat)} className="grat" strokeWidth={0.3 * k} />)}
      {[-120, -60, 0, 60, 120].map((lon) => <line key={lon} y1="0" y2="180" x1={x(lon)} x2={x(lon)} className="grat" strokeWidth={0.3 * k} />)}
      <path d={LAND.d} className="land" strokeWidth={0.35 * k} />
      {lines.map((l) => l.parts.map((part) => part.points.map((seg, i) => (
        <polyline key={`${l.planet}-${part.kind}-${i}`} className={`pl-line is-${part.kind}`} stroke={LINE_COLOR[l.planet]} strokeWidth={1.1 * k}
          strokeDasharray={part.kind === 'dsc' || part.kind === 'ic' ? `${3 * k} ${2 * k}` : undefined}
          points={seg.map((p) => `${x(p.longitude)},${y(p.latitude)}`).join(' ')}>
          <title>{l.name}: {part.label}</title>
        </polyline>
      ))))}
      {cities.map((c) => (
        <circle key={c.key} className={`pl-dot is-${tone(scoreFor(c.score, view))}`} cx={x(c.longitude)} cy={y(c.latitude)} r={1.1 * k} onClick={() => onPick(c.key)}>
          <title>{c.name}: {scoreFor(c.score, view)}</title>
        </circle>
      ))}
      {lines.map((l) => l.parts.map((part, n) => {
        const seg = part.points.find((s) => s.some((p) => x(p.longitude) > box.x && x(p.longitude) < box.x + box.w));
        if (!seg) return null;
        // stagger the names down the map so neighbouring lines do not write over each other
        const want = box.y + (box.w / 2) * (0.1 + 0.2 * ((n + lines.indexOf(l) * 2) % 5));
        const at = seg.reduce((a, b) => (Math.abs(y(b.latitude) - want) < Math.abs(y(a.latitude) - want) ? b : a));
        return (
          <text key={`${l.planet}-${part.kind}-t`} className="pl-line-name" x={x(at.longitude)} y={y(at.latitude)} fontSize={4 * k} strokeWidth={1.1 * k} fill={LINE_COLOR[l.planet]} textAnchor="middle">
            {l.name} · {part.label}
          </text>
        );
      }))}
      <g className="pl-born" transform={`translate(${x(born.longitude)} ${y(born.latitude)}) scale(${k})`}>
        <circle r="3.2" />
        <text y="8.6" textAnchor="middle">born here</text>
      </g>
      {[...top].reverse().map((c) => {
        const rank = top.indexOf(c) + 1;
        return (
          <g key={c.key} className={`pl-pin${rank <= 3 ? ' is-top' : ''}${picked?.key === c.key ? ' is-picked' : ''}`}
            transform={`translate(${x(c.longitude)} ${y(c.latitude)}) scale(${k})`} onClick={() => onPick(c.key)}>
            <title>{rank}. {c.name}: {scoreFor(c.score, view)}</title>
            <path d="M0 0 C-2 -4 -5 -6 -5 -10 a5 5 0 1 1 10 0 C5 -6 2 -4 0 0Z" />
            <text y="-8.2" textAnchor="middle">{rank}</text>
          </g>
        );
      })}
      {picked && (
        <g transform={`translate(${x(picked.longitude)} ${y(picked.latitude)}) scale(${k})`} className="pl-here">
          <circle r="5" />
          {!top.some((c) => c.key === picked.key) && <circle r="2" className="core" />}
        </g>
      )}
    </svg>
  );
}

/* ---------- section ---------- */

export default function PlacesSection({ context, input }: Props) {
  const { v } = useI18n();
  const { engine, chart } = context;
  const [gazetteer, setGazetteer] = useState<GazetteerPlace[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<View>('overall');
  const [country, setCountry] = useState('');
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [query, setQuery] = useState('');
  const [added, setAdded] = useState<City[]>([]);
  const [shownLines, setShownLines] = useState<GrahaId[]>(['jupiter', 'venus']);

  useEffect(() => {
    let live = true;
    loadGazetteer().then((g) => { if (live) setGazetteer(g); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);

  const longitudes = useMemo(() => Object.fromEntries(GRAHAS.map((g) => [g, chart.planets[g].longitude])) as Longitudes, [chart]);
  const { jdUt, ayanamsa, ayanamsaValue } = chart.meta;
  const rate = useMemo(() => (c: City): Ranked => ({ ...c, score: scorePlace(longitudes, engine.anglesAt(jdUt, c.latitude, c.longitude, ayanamsa)) }), [engine, longitudes, jdUt, ayanamsa]);

  const born = useMemo(() => rate({ key: 'born', name: input.place.split(',')[0] || 'Your birth place', country: 'where you were born', latitude: input.latitude, longitude: input.longitude }), [rate, input]);

  const countries = useMemo(() => {
    const codes = new Set(gazetteer?.filter((p) => p.population >= COUNTRY.minPop).map((p) => p.country));
    return [...codes].map((c) => [c, countryName(c)] as const).sort((a, b) => a[1].localeCompare(b[1]));
  }, [gazetteer]);

  const rules = country ? COUNTRY : WORLD;
  const cities = useMemo(() => {
    if (!gazetteer) return [];
    const big = gazetteer.filter((p) => p.population >= rules.minPop && (!country || p.country === country) && Math.abs(p.latitude) < 66);
    return spreadOut(big, (p) => p, rules.apart, rules.limit).map((p) => rate(cityOf(p)));
  }, [gazetteer, country, rules, rate]);

  // ties keep the list's order, which is largest city first
  const ranked = useMemo(() => [...cities].sort((a, b) => scoreFor(b.score, view) - scoreFor(a.score, view)), [cities, view]);
  const top = useMemo(() => spreadOut(ranked, (c) => c, rules.listApart, 10), [ranked, rules]);
  const mine = useMemo(() => added.map(rate), [added, rate]);

  const picked = [...mine, born, ...ranked].find((c) => c.key === pickedKey) ?? top[0];
  const found = useMemo(() => (gazetteer && query.trim().length > 1 ? searchPlacesIn(gazetteer, query, 6) : []), [gazetteer, query]);

  const sky = useMemo(() => skyFrame(jdUt, engine.anglesAt(jdUt, 0, 0, ayanamsa).midheaven, ayanamsaValue), [engine, jdUt, ayanamsa, ayanamsaValue]);
  const lines = useMemo(() => shownLines.map((planet) => ({
    planet,
    name: v.planets[planet].name,
    parts: LINE_KINDS.map((kind) => ({ kind, label: LINE_LABEL[kind], points: planetLine(sky, longitudes[planet], kind) })),
  })), [shownLines, sky, longitudes, v]);

  const box = zoomed && picked ? boxAround([picked], 50) : country && cities.length ? boxAround(cities) : WORLD_BOX;
  const pick = (key: string) => { setPickedKey(key); };
  const change = (next: View) => { setView(next); setPickedKey(null); setZoomed(false); };
  const quality = birthQuality(input);

  // on a phone the map is wider than the screen: keep the picked city in view
  const scroller = useRef<HTMLDivElement>(null);
  const at = picked ? (picked.longitude + 180 - box.x) / box.w : 0.5;
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = at * el.scrollWidth - el.clientWidth / 2;
  }, [at, gazetteer]);

  if (failed) return <p className="muted">The list of cities did not load. Check your connection and open this chart again.</p>;
  if (!gazetteer) return <p className="muted" role="status">Moving your chart around the world…</p>;

  const why = picked && reasons(picked.score, view);

  return (
    <div className="pl">
      {quality && quality.level !== 'unrated' && (
        <p className="reading-note">{quality.title}. These rankings depend heavily on the birth time: four minutes can change which places come first.</p>
      )}
      <div className="pl-goals" role="radiogroup" aria-label="What matters most">
        {VIEWS.map((x) => (
          <button key={x} type="button" role="radio" aria-checked={x === view} className={x === view ? 'is-active' : ''} onClick={() => change(x)}>
            <i aria-hidden="true">{ICON[x]}</i>{viewLabel(x)}
          </button>
        ))}
      </div>
      <p className="pl-caveat muted">Ranked by your chart alone. It knows nothing about safety, war, cost of living or visas.</p>
      <div className="pl-controls">
        <label className="field">
          <span>Where to look</span>
          <select value={country} onChange={(e) => { setCountry(e.target.value); setPickedKey(null); setZoomed(false); }}>
            <option value="">The whole world</option>
            {countries.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
        </label>
        <div className="field pl-check">
          <label htmlFor="pl-search">Check any town</label>
          <input id="pl-search" type="search" autoComplete="off" placeholder="Where you live now, or dream of" value={query} onChange={(e) => setQuery(e.target.value)} />
          {found.length > 0 && (
            <ul className="pl-found">
              {found.map((f) => (
                <li key={`${f.latitude},${f.longitude}`}>
                  <button type="button" onClick={() => {
                    const [name, ...rest] = f.name.split(', ');
                    const city = { key: `mine:${f.latitude},${f.longitude}`, name, country: rest.join(', '), latitude: f.latitude, longitude: f.longitude };
                    setAdded((a) => [city, ...a.filter((c) => c.key !== city.key)].slice(0, 6));
                    setPickedKey(city.key);
                    setQuery('');
                    setZoomed(false);
                  }}>{f.name}</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <h4 className="pl-title">Your best {country ? `places in ${countryName(country)}` : 'places in the world'} for {view === 'overall' ? 'life all round' : GOAL_LABEL[view].toLowerCase()}</h4>
      <ol className="pl-podium">
        {top.slice(0, 3).map((c, i) => {
          const good = reasons(c.score, view).good[0];
          return (
            <li key={c.key}>
              <button type="button" aria-pressed={picked?.key === c.key} onClick={() => pick(c.key)}>
                <span className="pl-medal">{i + 1}</span>
                <Ring score={scoreFor(c.score, view)} size={78} />
                <b>{c.name}</b>
                <small>{c.country}</small>
                <em className={`is-${tone(scoreFor(c.score, view))}`}>{verdict(scoreFor(c.score, view))}</em>
                {good && <span className="pl-because"><Orb id={good.planet} size={34} />{good.text}</span>}
              </button>
            </li>
          );
        })}
      </ol>

      <div className="pl-map-wrap">
        <div className="pl-scroll" ref={scroller} tabIndex={0} role="group" aria-label="Map, scrolls sideways on a small screen">
          <PlacesMap box={box} cities={cities} top={top} view={view} picked={picked} born={born} lines={lines} onPick={pick} />
        </div>
        <button type="button" className="btn-ghost sm pl-zoom" aria-pressed={zoomed} onClick={() => setZoomed((z) => !z)}>
          {zoomed ? 'Show all' : `Zoom to ${picked?.name ?? 'city'}`}
        </button>
      </div>
      <p className="pl-key muted">
        <span><i className="is-great" />Great</span><span><i className="is-good" />Good</span><span><i className="is-mixed" />Mixed</span><span><i className="is-hard" />Hard</span>
        <span>Numbers are your top ten.</span>
      </p>
      <div className="pl-lines" role="group" aria-label="Planet lines on the map">
        <span className="muted">Planet lines:</span>
        {GRAHAS.map((g) => (
          <button key={g} type="button" aria-pressed={shownLines.includes(g)} style={{ '--glow': LINE_COLOR[g] } as React.CSSProperties}
            onClick={() => setShownLines((s) => (s.includes(g) ? s.filter((x) => x !== g) : [...s, g]))}>
            <Orb id={g} size={24} />{v.planets[g].name}
          </button>
        ))}
      </div>
      <p className="muted pl-note">A line marks where that planet was exactly rising, setting, high overhead (career) or underfoot (home) when you were born. The closer a town is to a line, the more you feel the planet there. Solid lines are rising and career, dashed lines are partners and home.</p>

      {picked && why && (
        <section className="pl-detail" aria-live="polite">
          <header>
            <Ring score={scoreFor(picked.score, view)} size={84} />
            <div>
              <h4>{picked.name}</h4>
              <p className="muted">{picked.country} · {v.signs[picked.score.risingSign - 1]} rises here · {Math.round(kmBetween(born, picked)).toLocaleString()} km from your birth place</p>
            </div>
          </header>
          <ul className="pl-bars">
            {GOALS.map((g) => (
              <li key={g} className={g === view ? 'is-active' : ''}>
                <span><i aria-hidden="true">{ICON[g]}</i>{GOAL_LABEL[g]}</span>
                <span className="pl-bar"><span className={`is-${tone(picked.score.scores[g])}`} style={{ width: `${picked.score.scores[g]}%` }} /></span>
                <b>{picked.score.scores[g]}</b>
                <small>{verdict(picked.score.scores[g])}</small>
              </li>
            ))}
          </ul>
          <div className="pl-why">
            <div>
              <h5>What helps</h5>
              {why.good.length ? <ul>{why.good.slice(0, 4).map((f) => <Why key={f.text} factor={f} />)}</ul> : <p className="muted">Nothing stands out.</p>}
            </div>
            <div>
              <h5>What to watch</h5>
              {why.hard.length ? <ul>{why.hard.slice(0, 4).map((f) => <Why key={f.text} factor={f} hard />)}</ul> : <p className="muted">Nothing stands out.</p>}
            </div>
          </div>
        </section>
      )}

      <div className="pl-pair">
        <div>
          <h5>The top ten</h5>
          <ol className="pl-list" start={1}>
            {top.map((c, i) => (
              <li key={c.key}>
                <button type="button" aria-pressed={picked?.key === c.key} onClick={() => pick(c.key)}>
                  <span className="pl-rank">{i + 1}</span>
                  <span className="pl-name"><b>{c.name}</b><small>{c.country}</small></span>
                  <span className="pl-bar"><span className={`is-${tone(scoreFor(c.score, view))}`} style={{ width: `${scoreFor(c.score, view)}%` }} /></span>
                  <b>{scoreFor(c.score, view)}</b>
                </button>
              </li>
            ))}
          </ol>
        </div>
        <div>
          <h5>Compare with</h5>
          <ul className="pl-list">
            {[born, ...mine].map((c) => (
              <li key={c.key}>
                <button type="button" aria-pressed={picked?.key === c.key} onClick={() => pick(c.key)}>
                  <span className="pl-rank" aria-hidden="true">{c.key === 'born' ? '◎' : '＋'}</span>
                  <span className="pl-name"><b>{c.name}</b><small>{c.country}</small></span>
                  <span className="pl-bar"><span className={`is-${tone(scoreFor(c.score, view))}`} style={{ width: `${scoreFor(c.score, view)}%` }} /></span>
                  <b>{scoreFor(c.score, view)}</b>
                </button>
              </li>
            ))}
          </ul>
          <p className="muted pl-note">Use “Check any town” above to add your own places here.</p>
        </div>
      </div>

      <details className="pl-how">
        <summary>How this is worked out</summary>
        <p>Your birth moment stays the same, so the planets keep their places in the sky. Moving town turns the horizon, which changes your rising point and the house each planet falls in. Each town is scored on planets near those four points, and on where the planets and house rulers land.</p>
        <p>This is mostly a modern technique (relocation charts and planet lines), not classical Vedic astrology, and the weighting is this app's own. It knows nothing about jobs, cost of living, safety, visas or family, so treat it as something to reflect on, not a reason to move by itself.</p>
      </details>
    </div>
  );
}
