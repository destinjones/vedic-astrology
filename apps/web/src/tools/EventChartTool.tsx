import { useMemo, useState } from 'react';
import { castEventChart, type Chart as EngineChart, type Engine, type EventChartReading, type GrahaId } from '@vedic/engine';
import { EVENT_SIGNIFICATIONS, LIFE_EVENT_KINDS, type LifeEventKind } from '@vedic/timing';
import { loadProfiles, type Profile } from '../lib/profiles';
import { loadEvents, newEventId, saveEvents } from '../lib/lifeEvents';
import type { PlanetId } from '../types/chart';
import type { ChartStyle, Selection } from '../types/ui';
import { fromEngine } from '../engine/adapter';
import { getVarga } from '../lib/astro';
import { Medal, Orb } from '../components/Orb';
import { NorthChart } from '../components/NorthChart';
import { SouthChart } from '../components/SouthChart';
import { PlaceField, Planet, ToolLayout, loadPlace, localParts, ordinal, pname, savePlace, signDeg, type Place } from './shared';

const GRAHAS: GrahaId[] = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'rahu', 'ketu'];
const KIND_WORD = { conjunction: 'on', opposition: 'opposite', square: 'square to', trine: 'trine to' } as const;
/**
 * Event chart: the sky at the moment something happened, on its own and,
 * if a saved chart is picked, against that birth chart.
 */
export function EventChartTool({ engine }: { engine: Engine }) {
  const profiles = useMemo(loadProfiles, []);
  const [place, setPlace] = useState<Place>(loadPlace);
  const init = localParts(new Date(), place.timezone);
  const [label, setLabel] = useState('');
  const [date, setDate] = useState(init.date);
  const [time, setTime] = useState(init.time);
  const [who, setWho] = useState<string>(profiles[0]?.id ?? '');
  const [res, setRes] = useState<Result | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const cast = () => {
    try {
      setErr(null);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}/.test(time)) throw new Error('Enter the date and time of the event.');
      const profile = profiles.find((p) => p.id === who);
      let natal: EngineChart | undefined;
      if (profile) {
        const i = profile.input;
        natal = engine.computeChart(
          { date: i.date, time: i.time, name: i.name, place: { name: i.place, latitude: i.latitude, longitude: i.longitude, timezone: i.timezone || undefined }, utcOffsetMinutes: i.utcOffsetMinutes },
          { ayanamsa: i.ayanamsa, dashaLevels: 3 },
        );
      }
      const reading = castEventChart(engine, { date, time, name: label || undefined, place: { name: place.name, latitude: place.latitude, longitude: place.longitude, timezone: place.timezone } }, natal);
      setRes({ reading, profile, label: label.trim(), place });
      requestAnimationFrame(() => document.getElementById('event-result')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <ToolLayout
      title="The moment"
      form={(
        <form className="birth-form" onSubmit={(e) => { e.preventDefault(); cast(); }}>
          <label className="field span-2">
            <span>What happened <small className="muted">(optional)</small></span>
            <input value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Wedding ceremony, signed the lease, the accident" />
          </label>
          <label className="field"><span>Date</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label>
          <label className="field"><span>Time</span><input type="time" value={time} onChange={(e) => setTime(e.target.value)} required /></label>
          <div className="span-2"><PlaceField label="Where it happened" value={place} onChange={(p) => { setPlace(p); savePlace(p); }} /></div>
          <label className="field span-2">
            <span>Read it against a birth chart</span>
            <select value={who} onChange={(e) => setWho(e.target.value)}>
              <option value="">No, just the event</option>
              {profiles.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
            {!profiles.length && <small className="muted">Save a chart in the chart explorer to compare against it here.</small>}
          </label>
          {err && <p className="form-error span-2" role="alert">{err}</p>}
          <button className="btn-primary span-2">Cast the event chart</button>
        </form>
      )}
      helpTitle="What an event chart shows"
      help={(
        <>
          <p>A chart for the moment something happened. On its own it shows the lagna and Moon of the moment, the classical way to read the quality of an event. Against a birth chart it shows which of the person's houses each planet was moving through, exact contacts with their natal planets and lagna, and the dasha periods they were running, down to the sookshma.</p>
          <p>It is not a Prashna (no question is asked) and not a birth chart (an event has no life of dashas to run). An exact time matters: the lagna moves a degree every four minutes.</p>
        </>
      )}
      beside={res?.reading.natal && res.profile && <EventDashas {...res} />}
      answer={res && <EventChartCard key={res.reading.chart.meta.utc} {...res} />}
    >
      {res && <EventTables {...res} />}
    </ToolLayout>
  );
}

interface Result { reading: EventChartReading; profile?: Profile; label: string; place: Place }

/** The moment's chart, drawn like a birth chart. */
function EventChartCard({ reading, label, place }: Result) {
  const [style, setStyle] = useState<ChartStyle>('north');
  const [selection, setSelection] = useState<Selection | null>(null);
  const [hover, setHover] = useState<PlanetId | null>(null);
  const { input } = reading.chart.meta;
  const chart = useMemo(() => fromEngine({
    name: label, date: input.date, time: input.time, place: place.name, latitude: place.latitude, longitude: place.longitude, timezone: place.timezone, ayanamsa: 'lahiri',
  }, reading.chart), [reading, label, input, place]);
  const Picture = style === 'north' ? NorthChart : SouthChart;
  return (
    <section className="card" id="event-result">
      <div className="card-head">
        <h3>{label || 'The sky at that moment'}</h3>
        <div className="seg" role="radiogroup" aria-label="Chart style">
          {(['north', 'south'] as const).map((s) => (
            <button key={s} type="button" role="radio" aria-checked={style === s} className={style === s ? 'is-active' : ''} onClick={() => setStyle(s)}>{s === 'north' ? 'North' : 'South'}</button>
          ))}
        </div>
      </div>
      <p className="muted kp-note">{input.date} {input.time.slice(0, 5)} · {place.name}</p>
      <p>{reading.summary}</p>
      <div className="chart-stage">
        <Picture chart={chart} varga={getVarga(chart, 'D1')} selection={selection} hoverPlanet={hover} onSelect={setSelection} onHoverPlanet={setHover} />
      </div>
    </section>
  );
}

/** The periods the person was running, and a way to keep the event. */
function EventDashas({ reading, profile, label, place }: Result) {
  const { chart, natal } = reading;
  const [kind, setKind] = useState<LifeEventKind>('other');
  const [saved, setSaved] = useState(false);
  if (!natal || !profile) return null;
  const save = () => {
    const list = loadEvents(profile.input);
    saveEvents(profile.input, [...list, { id: newEventId(), kind, date: chart.meta.input.date, precision: 'day', title: label || undefined, note: `Event chart: ${chart.meta.input.time.slice(0, 5)} at ${place.name}` }]);
    setSaved(true);
  };
  return (
    <section className="card">
      <div className="card-head"><h3>{profile.label} at that moment</h3><span className="muted">age {natal.age.toFixed(1)}</span></div>
      <ul className="event-dashas">
        {natal.dasha.map((d, i) => (
          <li key={i}><Orb id={d.lord} size={46} /><b>{pname(d.lord)}</b><small>{['Maha', 'Antar', 'Pratyantar', 'Sookshma'][i]} dasha</small><small className="muted">{d.start.slice(0, 10)} to {d.end.slice(0, 10)}</small></li>
        ))}
      </ul>
      <h4>Keep it</h4>
      <p className="muted">Add this to {profile.label}'s life events, so the event checker and birth time finder can use it.</p>
      <div className="kp-num-row">
        <select value={kind} onChange={(e) => { setKind(e.target.value as LifeEventKind); setSaved(false); }} aria-label="Kind of event">
          {LIFE_EVENT_KINDS.map((k) => <option key={k} value={k}>{EVENT_SIGNIFICATIONS[k].label}</option>)}
        </select>
        <button type="button" className="btn-ghost" onClick={save} disabled={saved}>{saved ? 'Saved ✓' : 'Save as a life event'}</button>
      </div>
    </section>
  );
}

function EventTables({ reading, profile }: Result) {
  const { chart, natal } = reading;
  return (
    <>
      <section className="card">
        <div className="card-head"><h3>Planets of the moment</h3></div>
        <div className="table-wrap">
          <table className="kp-table">
            <thead><tr><th>Planet</th><th>Position</th><th>Nakshatra</th><th>House</th>{natal && <th>{profile?.label}'s house</th>}</tr></thead>
            <tbody>
              <tr><td><b>Lagna</b></td><td>{signDeg(chart.ascendant.longitude)}</td><td>{chart.ascendant.nakshatraName} {chart.ascendant.pada}</td><td>1</td>{natal && <td>{ordinal(natal.lagnaHouse)}</td>}</tr>
              {GRAHAS.map((g) => {
                const p = chart.planets[g];
                return (
                  <tr key={g}>
                    <td><Planet id={g} retrograde={p.retrograde} /></td>
                    <td>{signDeg(p.longitude)}</td>
                    <td><span className="kp-planet"><Medal star={p.nakshatra} size={28} />{p.nakshatraName} {p.pada}</span></td>
                    <td>{p.house}</td>
                    {natal && <td>{ordinal(natal.houses[g])}</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {natal && profile && (
        <section className="card">
          <div className="card-head"><h3>Contacts with {profile.label}'s chart</h3><span className="muted">planets of the moment, close to a natal point</span></div>
          {natal.contacts.length ? (
            <ul className="factor-list is-grid">
              {natal.contacts.slice(0, 14).map((c, i) => (
                <li key={i} className={`factor f-${c.kind === 'trine' ? 'positive' : c.kind === 'conjunction' ? 'neutral' : 'negative'}`}>
                  <b>{pname(c.planet)} {KIND_WORD[c.kind]} natal {c.natal === 'asc' ? 'lagna' : pname(c.natal)}</b>
                  <span>{c.orb.toFixed(2)}° from exact</span>
                </li>
              ))}
            </ul>
          ) : <p className="muted">No planet of the moment is within a few degrees of a natal point.</p>}
        </section>
      )}
    </>
  );
}
