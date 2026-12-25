/**
 * Session prep for astrologers: the client snapshot, talking points by life
 * area and the question finder, all from @vedic/consult. Rule-based and
 * offline; nothing is sent anywhere.
 */
import { useMemo, useState } from 'react';
import {
  LIFE_AREAS,
  QUESTION_TOPICS,
  answerQuestion,
  areaTalkingPoints,
  clientSnapshot,
  consultContext,
  matchQuestion,
  talkingPoints,
  talkingPointsText,
  type AreaId,
  type ClientSnapshot,
  type ConsultContext,
  type Point,
  type TimingWindow,
} from '@vedic/consult';
import type { ChartInterpretation } from '@vedic/interpretations';
import type { Chart } from '../types/chart';
import { CardScene, Medal, NamedOrb } from '../components/Orb';
import { grahaArt, nakshatraArt, rashiArt } from '../data/art';
import { PLANETS } from '../data/constants';
import { esc, printHtml, printPage } from '../lib/printPage';
import './consult.css';

type View = 'snapshot' | 'points' | 'ask';

const month = (d: Date | string) => new Date(d).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
const day = (d: Date | string) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const ord = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;

export default function SessionPrep({ chart, report }: { chart: Chart; report: ChartInterpretation }) {
  const { engine, chart: ec } = chart.engineContext!;
  const [view, setView] = useState<View>('snapshot');
  // one "now" per chart so the three views agree
  const ctx = useMemo(() => consultContext(engine, ec, report, new Date()), [engine, ec, report]);
  const name = chart.input.name || 'Client';
  return (
    <section className="card prep-card" id="session-prep" aria-labelledby="prep-h">
      <CardScene name="moonrise" wide />
      <div className="card-head">
        <h3 id="prep-h">Session prep</h3>
        <div className="seg" role="tablist" aria-label="Session prep view">
          {([['snapshot', 'Client snapshot'], ['points', 'Talking points'], ['ask', 'Question finder']] as const).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={view === id} className={view === id ? 'is-active' : ''} onClick={() => setView(id)}>{label}</button>
          ))}
        </div>
      </div>
      {view === 'snapshot' && <SnapshotView ctx={ctx} name={name} chart={chart} />}
      {view === 'points' && <PointsView ctx={ctx} name={name} />}
      {view === 'ask' && <AskView ctx={ctx} />}
      <p className="muted prep-foot">Built from the chart's rules (dasha, gochara, ashtakavarga, yogas and doshas) with the sources shown. No AI service is used and nothing leaves this browser.</p>
    </section>
  );
}

// ---------------------------------------------------------------- snapshot

/** The lords of the running period, e.g. "Jupiter–Mercury". */
const running = (s: ClientSnapshot) => (s.dasha.maha ? `${s.dasha.maha.lord}${s.dasha.antar ? `–${s.dasha.antar.lord}` : ''}` : '—');

function SnapshotView({ ctx, name, chart }: { ctx: ConsultContext; name: string; chart: Chart }) {
  const s = useMemo(() => clientSnapshot(ctx, name), [ctx, name]);
  const moon = chart.planets.find((p) => p.id === 'moon')!;
  return (
    <div className="prep-snap">
      <div className="prep-actions">
        <span className="muted">Prepared {day(s.at)}</span>
        <button className="btn-ghost sm" onClick={() => void printHtml(snapshotHtml(s, chart))}>Print one page</button>
      </div>
      <ul className="prep-big3">
        <li><Medal sign={chart.ascendant.sign} size={54} /><span><small>Lagna</small><b>{s.bigThree.lagna}</b></span></li>
        <li><Medal sign={moon.sign} size={54} /><span><small>Moon</small><b>{s.bigThree.moon}</b></span></li>
        <li><Medal star={moon.nakshatra} size={54} /><span><small>Birth star</small><b>{s.bigThree.nakshatra}</b></span></li>
        <li>{s.dasha.maha && <NamedOrb name={s.dasha.maha.lord} size={54} />}<span><small>Running</small><b>{running(s)}</b></span></li>
      </ul>
      {s.flags.length > 0 && (
        <ul className="prep-flags" aria-label="Flags">
          {s.flags.map((f) => (
            <li key={f.id} className={`is-${f.level}`}><b>{f.label}</b> {f.text}{f.source && <cite> {f.source}</cite>}</li>
          ))}
        </ul>
      )}
      <div className="prep-two">
        <div>
          <h4>Top strengths</h4>
          <ol className="prep-list is-good">{s.strengths.map((x) => <li key={x.title}><b>{x.title}.</b> {x.text}{x.source && <cite> {x.source}</cite>}</li>)}</ol>
        </div>
        <div>
          <h4>Top challenges</h4>
          {s.challenges.length
            ? <ol className="prep-list is-hard">{s.challenges.map((x) => <li key={x.title}><b>{x.title}.</b> {x.text}{x.source && <cite> {x.source}</cite>}</li>)}</ol>
            : <p className="muted">No dosha or difficult placement stands out.</p>}
        </div>
      </div>
      <h4>The current dasha</h4>
      <p>{s.dasha.maha && <>{s.dasha.maha.lord} mahadasha to {month(s.dasha.maha.end)}{s.dasha.antar && <>, {s.dasha.antar.lord} antardasha to {month(s.dasha.antar.end)}</>}{s.dasha.pratyantar && <>, {s.dasha.pratyantar.lord} pratyantar to {day(s.dasha.pratyantar.end)}</>}. </>}{s.dasha.theme}</p>
      {s.dasha.reasons.length > 0 && <ul className="prep-why">{s.dasha.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
      <h4>Transits now</h4>
      <ul className="prep-transits">
        {s.transits.map((t) => <li key={t.planet} className={`is-${t.tone}`}><NamedOrb name={t.planet} size={32} /><span>{t.text}{t.until && <span className="muted"> Changes sign {day(t.until)}.</span>}</span></li>)}
      </ul>
    </div>
  );
}

/** The snapshot as a page to print. */
function snapshotHtml(s: ClientSnapshot, chart: Chart): string {
  const orb = (name: string) => { const p = PLANETS.find((x) => x.name === name); return p ? `<img src="${grahaArt(p.id).orb}" alt="">` : ''; };
  const li = (items: { title: string; text: string; source?: string }[]) => items.map((x) => `<li><b>${esc(x.title)}.</b> ${esc(x.text)}${x.source ? ` <i>${esc(x.source)}</i>` : ''}</li>`).join('');
  const moon = chart.planets.find((p) => p.id === 'moon')!;
  const fact = (img: string, label: string, value: string) => `<div>${img}<p><span>${label}</span><b>${esc(value)}</b></p></div>`;
  return printPage({
    title: `${s.name}: client snapshot`, heading: esc(s.name), sub: `Client snapshot, prepared ${esc(day(s.at))}`,
    style: `
      body { font-size: 11px; line-height: 1.5; } h2 { margin: 14px 0 6px; font-size: 19px; } .top { min-height: 40mm; padding-bottom: 15mm; }
      .facts { position: relative; display: grid; grid-template-columns: repeat(4, 1fr); gap: 3mm; margin: -15mm 0 0; }
      .facts > div { display: flex; align-items: center; gap: 9px; padding: 10px; border: 1px solid #dcc391; border-radius: 12px; background: #fffdf7; }
      .facts img { width: 40px; height: 40px; } .facts p { margin: 0; min-width: 0; } .facts span { display: block; font-size: 8px; text-transform: uppercase; letter-spacing: .1em; color: #8c6420; } .facts b { font-size: 11.5px; line-height: 1.3; }
      .two { display: grid; grid-template-columns: 1fr 1fr; gap: 9mm; }
      .flags { list-style: none; padding: 0; display: grid; gap: 4px; } .flags li { margin: 0; padding: 5px 10px; border-left: 3px solid #a99; border-radius: 0 6px 6px 0; background: #f7efe0; } .flags .high { border-color: #c2502f; } .flags .watch { border-color: #c9963f; }
      .sky-now { list-style: none; padding: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 6px 9mm; } .sky-now li { display: flex; align-items: center; gap: 9px; margin: 0; } .sky-now img { flex: none; width: 28px; height: 28px; }`,
    body: `
      <div class="facts">${fact(`<img src="${rashiArt(chart.ascendant.sign)}" alt="">`, 'Lagna', s.bigThree.lagna)}${fact(`<img src="${rashiArt(moon.sign)}" alt="">`, 'Moon', s.bigThree.moon)}${fact(`<img src="${nakshatraArt(moon.nakshatra)}" alt="">`, 'Birth star', s.bigThree.nakshatra)}${fact(s.dasha.maha ? orb(s.dasha.maha.lord) : '', 'Running', running(s))}</div>
      ${s.flags.length ? `<h2>Flags</h2><ul class="flags">${s.flags.map((f) => `<li class="${f.level}"><b>${esc(f.label)}:</b> ${esc(f.text)}</li>`).join('')}</ul>` : ''}
      <div class="two"><div><h2>Top strengths</h2><ol>${li(s.strengths)}</ol></div><div><h2>Top challenges</h2><ol>${li(s.challenges)}</ol></div></div>
      <h2>Current dasha</h2><p>${esc(s.dasha.maha ? `${s.dasha.maha.lord} mahadasha to ${month(s.dasha.maha.end)}${s.dasha.antar ? `, ${s.dasha.antar.lord} antardasha to ${month(s.dasha.antar.end)}` : ''}. ` : '')}${esc(s.dasha.theme)}</p>
      <h2>Transits now</h2><ul class="sky-now">${s.transits.map((t) => `<li>${orb(t.planet)}<span>${esc(t.text)}${t.until ? ` Changes sign ${esc(day(t.until))}.` : ''}</span></li>`).join('')}</ul>`,
  });
}

// ---------------------------------------------------------------- talking points

function Points({ items }: { items: Point[] }) {
  return <ul className="prep-points">{items.map((p) => <li key={p.text} className={`is-${p.tone}`}>{p.text}{p.source && <cite> {p.source}</cite>}</li>)}</ul>;
}

function PointsView({ ctx, name }: { ctx: ConsultContext; name: string }) {
  const [area, setArea] = useState<AreaId>('career');
  const [copied, setCopied] = useState(false);
  const a = useMemo(() => areaTalkingPoints(ctx, area), [ctx, area]);
  const copyAll = async () => {
    try {
      await navigator.clipboard.writeText(talkingPointsText(name, talkingPoints(ctx)));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard blocked: nothing to do */ }
  };
  return (
    <div className="prep-tp">
      <div className="prep-actions">
        <div className="prep-chips" role="radiogroup" aria-label="Life area">
          {LIFE_AREAS.map((x) => <button key={x.id} role="radio" aria-checked={area === x.id} className={`chip ${area === x.id ? 'is-on' : ''}`} onClick={() => setArea(x.id)}>{x.label}</button>)}
        </div>
        <button className="btn-ghost sm" onClick={copyAll}>{copied ? 'Copied' : 'Copy all areas as text'}</button>
      </div>
      <p className="prep-headline">{a.headline}</p>
      {a.caution && <p className="prep-caution">{a.caution}</p>}
      <h4>What the chart promises</h4>
      <Points items={a.promise} />
      <h4>Right now</h4>
      <Points items={a.now} />
      <h4>{a.watch ? 'Periods to watch' : 'Best windows ahead'}</h4>
      <Points items={a.next} />
    </div>
  );
}

// ---------------------------------------------------------------- question finder

function WindowRow({ w }: { w: TimingWindow }) {
  return (
    <li className={`prep-window is-${w.strength}`}>
      <div><b>{month(w.start)} – {month(w.end)}</b> <span className="chip">{w.strength}</span> <span className="muted">{w.path.join('–')}{w.doubleTransit ? ' · double transit' : ''}</span></div>
      <ul className="prep-why">{w.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
    </li>
  );
}

function AskView({ ctx }: { ctx: ConsultContext }) {
  const [q, setQ] = useState('');
  const [asked, setAsked] = useState('');
  const [topicId, setTopicId] = useState<string | undefined>();
  const [years, setYears] = useState(10);
  const answer = useMemo(() => (asked || topicId ? answerQuestion(ctx, asked, { topicId, years }) : null), [ctx, asked, topicId, years]);
  const ask = (text: string) => { setQ(text); setAsked(text); setTopicId(matchQuestion(text).length ? undefined : topicId); };
  const unmatched = asked && !answer;
  return (
    <div className="prep-ask">
      <form className="prep-form" onSubmit={(e) => { e.preventDefault(); ask(q.trim()); }}>
        <label className="sr-only" htmlFor="prep-q">The client's question</label>
        <input id="prep-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type the client's question, e.g. When will I get married?" maxLength={200} />
        <select aria-label="Years ahead" value={years} onChange={(e) => setYears(Number(e.target.value))}>
          {[3, 5, 10, 15, 20].map((y) => <option key={y} value={y}>next {y} years</option>)}
        </select>
        <button className="btn-ghost" type="submit">Find</button>
      </form>
      <div className="prep-chips" aria-label="Example questions">
        {QUESTION_TOPICS.slice(0, 8).map((t) => <button key={t.id} type="button" className="chip" onClick={() => { setTopicId(undefined); ask(t.example); }}>{t.example}</button>)}
      </div>
      {unmatched && (
        <div className="prep-caution">
          <p>No topic matched those words. Pick the closest:</p>
          <div className="prep-chips">{QUESTION_TOPICS.map((t) => <button key={t.id} type="button" className="chip" onClick={() => setTopicId(t.id)}>{t.label}</button>)}</div>
        </div>
      )}
      {answer && (
        <div className="prep-answer">
          <p className="prep-headline">
            {answer.topic.label}
            {answer.matched.length > 0 && <span className="muted"> (matched “{answer.matched.join('”, “')}”)</span>}
          </p>
          {answer.alsoMatched.length > 0 && (
            <p className="muted">Also about: {answer.alsoMatched.map((t) => <button key={t.id} type="button" className="link-btn" onClick={() => setTopicId(t.id)}>{t.label}</button>)}</p>
          )}
          <p className="muted">{answer.rule[0].toUpperCase() + answer.rule.slice(1)}.</p>
          <div className="prep-houses">
            {answer.houses.map((h) => (
              <div key={h.house}>
                <b>{ord(h.house)} house</b> <span className="muted">{h.signName}</span>
                <small>{h.topic}</small>
                <small>Lord {h.lord} in the {ord(h.lordHouse)}{h.occupants.length ? ` · holds ${h.occupants.join(', ')}` : ''} · {h.sav} SAV</small>
              </div>
            ))}
          </div>
          {answer.karakas.length > 0 && <p><b>Karakas:</b> {answer.karakas.map((k) => k.text).join('; ')}.</p>}
          <h4>Natal promise</h4>
          <Points items={answer.promise} />
          <h4>Now</h4>
          <p>{answer.now}</p>
          <h4>{answer.watch ? 'Periods to watch' : 'Timing windows'} in the next {years} years</h4>
          {answer.windows.length
            ? <ol className="prep-windows">{answer.windows.map((w) => <WindowRow key={w.start.toISOString() + w.path.join()} w={w} />)}</ol>
            : <p className="muted">No antardasha in this range has lords linked to the topic. Try a longer range.</p>}
          <p className="muted prep-small">A window is strong when both dasha lords are linked to the topic and Jupiter and Saturn together touch the main house or its lord (double transit). Supporting means one of those holds. Confirm with the divisional chart and the client's history before you give a date.</p>
        </div>
      )}
    </div>
  );
}
