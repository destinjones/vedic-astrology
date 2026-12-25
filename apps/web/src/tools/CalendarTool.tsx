import { useEffect, useMemo, useState } from 'react';
import { panchangaMonth, type Engine, type GrahaId, type PanchangaDay, type PanchangaDayNatal, type TimeSpan } from '@vedic/engine';
import { PLANET_BY_ID } from '../data/constants';
import { PlaceField, fmtLocal, loadPlace, loadSavedBirth, localParts, savePlace, type Place } from './shared';
import { CardScene, Medal, MoonPhase, Orb } from '../components/Orb';

const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const LIMB_LABEL = { tithi: 'Tithi', nakshatra: 'Nakshatra', yoga: 'Yoga', karana: 'Karana', rashi: 'Moon enters' } as const;

const t = (iso: string | undefined, tz: string) => (iso ? fmtLocal(iso, tz, { timeStyle: 'short' }) : '–');
const spanText = (s: TimeSpan | undefined, tz: string) => (s ? `${t(s.start, tz)} – ${t(s.end, tz)}` : '–');

function special(d: PanchangaDay): string | null {
  const x = d.atSunrise.tithi;
  // soft hyphens: a phone's cells are narrower than these words
  if (x === 15) return 'Pur\u00ADnima';
  if (x === 30) return 'Ama\u00ADvasya';
  if (x === 11 || x === 26) return 'Eka\u00ADdashi';
  return null;
}

export function CalendarTool({ engine }: { engine: Engine }) {
  const saved = loadSavedBirth();
  const [place, setPlace] = useState<Place>(loadPlace);
  const [month, setMonth] = useState(() => localParts(new Date(), place.timezone).date.slice(0, 7));
  const [personal, setPersonal] = useState(!!saved);
  const [sel, setSel] = useState<number | null>(null);

  const natal = useMemo<PanchangaDayNatal | null>(() => {
    if (!saved) return null;
    try {
      const c = engine.computeChart({ date: saved.date, time: saved.time, place: { latitude: saved.latitude, longitude: saved.longitude, timezone: saved.timezone } }, { vargas: ['D1'], dashaLevels: 1 });
      return { label: saved.name, moonNakshatra: c.planets.moon.nakshatra, moonSign: c.planets.moon.sign };
    } catch { return null; }
  }, [engine, saved?.date, saved?.time, saved?.latitude, saved?.longitude]); // eslint-disable-line react-hooks/exhaustive-deps

  const [y, m] = month.split('-').map(Number);
  const days = useMemo(() => {
    try {
      return panchangaMonth(engine, y, m, { latitude: place.latitude, longitude: place.longitude, timezone: place.timezone, natals: personal && natal ? [natal] : [] });
    } catch { return []; }
  }, [engine, y, m, place.latitude, place.longitude, place.timezone, personal, natal]);

  const today = localParts(new Date(), place.timezone).date;
  useEffect(() => {
    const i = days.findIndex((d) => d.date === today);
    setSel(i >= 0 ? i : 0);
  }, [days, today]);

  const shift = (n: number) => {
    const d = new Date(Date.UTC(y, m - 1 + n, 1));
    setMonth(d.toISOString().slice(0, 7));
  };
  const lead = days.length ? days[0].weekday : 0;
  const tz = place.timezone;
  const day = sel !== null ? days[sel] : null;

  return (
    <>
      <section className="card cal-form birth-form">
        <PlaceField label="Place" value={place} onChange={(p) => { setPlace(p); savePlace(p); }} />
        <label className="field"><span>Month</span><input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} /></label>
        {natal && (
          <label className="field check">
            <input type="checkbox" checked={personal} onChange={(e) => setPersonal(e.target.checked)} />
            <span>Mark Tara bala and Chandrashtama for {saved?.name || 'my saved chart'}</span>
          </label>
        )}
      </section>

      <div className="cal-layout">
        <section className="card cal-card">
          <div className="card-head">
            <h3>{new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 1)))}</h3>
            <div>
              <button className="btn-ghost" onClick={() => shift(-1)} aria-label="Previous month">‹</button>
              <button className="btn-ghost" onClick={() => shift(1)} aria-label="Next month">›</button>
            </div>
          </div>
          <div className="cal-grid" role="group" aria-label="Panchanga month">
            {WEEK.map((w) => <div key={w} className="cal-wd" aria-hidden>{w}</div>)}
            {Array.from({ length: lead }, (_, i) => <div key={`x${i}`} />)}
            {days.map((d, i) => {
              const sp = special(d);
              const p = d.personal[0];
              return (
                <button key={d.date} aria-pressed={sel === i} className={`cal-day${sel === i ? ' is-active' : ''}${d.date === today ? ' is-today' : ''}`} onClick={() => setSel(i)}>
                  <span className="cal-num">{Number(d.date.slice(8))}</span>
                  <MoonPhase angle={phase(d)} size={44} />
                  <span className="cal-tithi">{sp ?? `${d.atSunrise.paksha === 'shukla' ? 'Shukla' : 'Krishna'} ${((d.atSunrise.tithi - 1) % 15) + 1}`}</span>
                  <span className="cal-nak">{d.atSunrise.nakshatraName}</span>
                  <span className="cal-flags">
                    {d.bhadra.length > 0 && <i className="is-bad" data-short="B" title="Bhadra (Vishti) during the day">Bhadra</i>}
                    {d.panchaka.length > 0 && <i data-short="P" title="Panchaka during the day">Panchaka</i>}
                    {p && p.chandrashtama.length > 0 && <i className="is-bad" data-short="8" title="The Moon is in the 8th sign from your birth Moon">Moon in 8th</i>}
                    {p && [3, 5, 7].includes(p.tara.number) && <i className="is-bad" data-short="T" title="A harmful tara at sunrise">{p.tara.name}</i>}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
        {day && <DayCard d={day} tz={tz} />}
      </div>

      {day && <DayDetail d={day} tz={tz} />}

      <section className="card tools-help">
        <div className="card-head"><h3>How the day is read</h3></div>
        <p>Each Vedic day runs from sunrise to the next sunrise. The tithi and nakshatra shown in a cell are the ones in force at sunrise, as printed panchangas give them; the day view lists every change through the day.</p>
        <p><b>Rahu kalam, Yamaganda and Gulika kalam</b> are fixed eighths of the daylight, different for each weekday. <b>Abhijit</b> is the 8th of the 15 day muhurtas, around local noon, skipped on Wednesdays. <b>Horas</b> split the day and the night into twelve each, starting with the weekday's lord and running Saturn, Jupiter, Mars, Sun, Venus, Mercury, Moon.</p>
        <p><b>Bhadra</b> is the Vishti karana; where she dwells depends on the Moon's sign. <b>Panchaka</b> marks the Moon in Aquarius and Pisces. <b>Chandrashtama</b> is the Moon in the 8th sign from your birth Moon.</p>
      </section>
    </>
  );
}

/** How far the Moon is from the Sun at sunrise, from the middle of the tithi: near enough to draw it. */
const phase = (d: PanchangaDay) => (d.atSunrise.tithi - 0.5) * 12;

/** The chosen day beside the month: its Moon, its star and the five limbs. */
function DayCard({ d, tz }: { d: PanchangaDay; tz: string }) {
  const a = d.atSunrise;
  return (
    <section className="card cal-today" aria-live="polite">
      <CardScene name="moons" />
      <MoonPhase angle={phase(d)} size={168} />
      <h3>{fmtLocal(d.sunrise ?? `${d.date}T12:00:00Z`, tz, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
      <p>{a.paksha === 'shukla' ? 'Shukla' : 'Krishna'} {a.tithiName}, the Moon {a.paksha === 'shukla' ? 'growing' : 'waning'}</p>
      <dl>
        <div className="has-medal"><Medal star={a.nakshatra} size={54} /><dt>Nakshatra</dt><dd>{a.nakshatraName}</dd></div>
        <div className="has-medal"><Medal sign={a.moonSign} size={54} /><dt>Moon sign</dt><dd>{a.moonSignName}</dd></div>
        <div><dt>Yoga</dt><dd>{a.yogaName}</dd></div>
        <div><dt>Karana</dt><dd>{a.karanaName}</dd></div>
        <div><dt>Sunrise</dt><dd>{t(d.sunrise, tz)}</dd></div>
        <div><dt>Sunset</dt><dd>{t(d.sunset, tz)}</dd></div>
      </dl>
    </section>
  );
}

/** The daylight as one band, with the hours to avoid and the good one marked on it. */
function DayBar({ d, tz, now }: { d: PanchangaDay; tz: string; now: number }) {
  if (!d.sunrise || !d.sunset) return null;
  const from = Date.parse(d.sunrise);
  const to = Date.parse(d.sunset);
  const at = (ms: number) => `${((ms - from) / (to - from)) * 100}%`;
  const spans = ([['Rahu kalam', 'bad', d.rahuKalam], ['Yamaganda', 'bad', d.yamaganda], ['Gulika', 'mid', d.gulikaKalam], ['Abhijit', 'good', d.abhijit]] as const)
    .flatMap(([name, tone, s]) => (s ? [{ name, tone, a: Date.parse(s.start), b: Date.parse(s.end) }] : []));
  // a mark on every third full hour of the place's own clock
  const hours: number[] = [];
  for (let ms = Math.ceil(from / 9e5) * 9e5; ms < to; ms += 9e5) {
    const [h, min] = localParts(new Date(ms), tz).time.split(':').map(Number);
    if (min === 0 && h % 3 === 0) hours.push(ms);
  }
  return (
    <div className="day-bar">
      <div className="day-band" role="img" aria-label={`Daylight from ${t(d.sunrise, tz)} to ${t(d.sunset, tz)}, with ${spans.map((s) => s.name).join(', ')} marked. The times are in the table below.`}>
        {spans.map((s) => <span key={s.name} className={`is-${s.tone}`} style={{ left: at(s.a), width: `${((s.b - s.a) / (to - from)) * 100}%` }}><b>{s.name}</b></span>)}
        {now > from && now < to && <i className="day-now" style={{ left: at(now) }} />}
      </div>
      <div className="day-hours" aria-hidden>
        {hours.map((ms) => <span key={ms} style={{ left: at(ms) }}>{fmtLocal(new Date(ms).toISOString(), tz, { hour: 'numeric' })}</span>)}
      </div>
    </div>
  );
}

function DayDetail({ d, tz }: { d: PanchangaDay; tz: string }) {
  const now = Date.now();
  const p = d.personal[0];
  return (
    <section className="card">
      <div className="card-head">
        <h3>{fmtLocal(d.sunrise ?? `${d.date}T12:00:00Z`, tz, { dateStyle: 'full' })}</h3>
        <span className="muted">{d.weekdayName} · day lord {PLANET_BY_ID[d.dayLord].name}</span>
      </div>
      {!d.hasSunrise && <p className="muted">The Sun does not rise and set here today, so the day periods and horas are left out.</p>}
      <DayBar d={d} tz={tz} now={now} />
      <div className="cal-detail">
        <div>
          <h4>Sun and day periods</h4>
          <table className="kp-table cal-table">
            <tbody>
              <tr><th>Sunrise</th><td>{t(d.sunrise, tz)}</td></tr>
              <tr><th>Sunset</th><td>{t(d.sunset, tz)}</td></tr>
              <tr className="bad"><th>Rahu kalam</th><td>{spanText(d.rahuKalam, tz)}</td></tr>
              <tr className="bad"><th>Yamaganda</th><td>{spanText(d.yamaganda, tz)}</td></tr>
              <tr className="mid"><th>Gulika kalam</th><td>{spanText(d.gulikaKalam, tz)}</td></tr>
              <tr className="good"><th>Abhijit</th><td>{d.abhijit ? spanText(d.abhijit, tz) : 'not on Wednesdays'}</td></tr>
              {d.bhadra.map((b, i) => <tr key={i} className={b.loka === 'earth' ? 'bad' : 'mid'}><th>Bhadra</th><td>{spanText(b, tz)} <small className="muted">({b.loka === 'earth' ? 'on earth, harmful' : `in ${b.loka === 'heaven' ? 'heaven' : 'the netherworld'}`})</small></td></tr>)}
              {d.panchaka.map((b, i) => <tr key={`p${i}`} className="mid"><th>Panchaka</th><td>{spanText(b, tz)}</td></tr>)}
              {p && <tr className={[3, 5, 7].includes(p.tara.number) ? 'bad' : 'good'}><th>Tara at sunrise</th><td>{p.tara.name} ({p.tara.number})</td></tr>}
              {p?.chandrashtama.map((b, i) => <tr key={`c${i}`} className="bad"><th>Chandrashtama</th><td>{spanText(b, tz)}</td></tr>)}
            </tbody>
          </table>
        </div>
        <div>
          <h4>Changes until the next sunrise</h4>
          <table className="kp-table cal-table">
            <tbody>
              {d.changes.length === 0 && <tr><td className="muted">None</td></tr>}
              {d.changes.map((c) => <tr key={`${c.limb}${c.atJd}`}><th>{t(c.at, tz)}</th><td>{LIMB_LABEL[c.limb]} {c.name}</td></tr>)}
            </tbody>
          </table>
        </div>
      </div>
      {d.horas.length > 0 && [true, false].map((light) => (
        <div key={String(light)}>
          <h4>{light ? 'Horas of the day' : 'Horas of the night'}</h4>
          <ol className="hora-list">
            {d.horas.filter((h) => h.day === light).map((h) => {
              const on = now >= Date.parse(h.start) && now < Date.parse(h.end);
              return (
                <li key={h.start} className={on ? 'is-now' : ''}>
                  <Orb id={h.lord as GrahaId} size={40} />
                  <b>{PLANET_BY_ID[h.lord as GrahaId].name}</b>
                  <span>{t(h.start, tz)}</span>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </section>
  );
}
