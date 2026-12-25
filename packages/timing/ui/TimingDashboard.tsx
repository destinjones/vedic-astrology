import { useContext, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import type { Ephemeris, NatalChart, Planet, Reason, Tone } from '../src/types';
import { SEVEN, SIGNS } from '../src/types';
import { buildTimeline, type CombinedPoint, type Timeline, type Window as TWindow } from '../src/timeline';
import { activeDashas, type DashaPeriod, HOUSE_TOPICS, reasonText } from '../src/dasha';
import { type RetrogradePeriod, retroStatusAt, RETRO_MEANING, RETRO_PLANETS } from '../src/retrograde';
import { type SadeSatiSpell, type SaturnPhase, SATURN_PHASE_TEXT, transitSnapshot } from '../src/transits';
import { BAV_TOTALS } from '../src/ashtakavarga';
import { addDays, ordinal, signName, signOf } from '../src/astro';
import type { TransitHit, TransitSearchResult } from '../src/search';
import { childrenOf, spanLabel } from '../src/subperiods';
import { windowsToIcs } from '../src/ics';
import type { PredictionMark } from '../src/predictions';
import { TransitSearch } from './TransitSearch';
import { PredictionLog } from './PredictionLog';
import { Dial } from './Dial';
import { PlanetMark, Portraits, type Portrait } from './portrait';
import { fmtDate, fmtMonth, fmtRange, GLYPH, LABELLED, PLANET_COLOR, scoreColor, seqColor, seqInk, signed, TONE_LABEL } from './scale';
import './timing.css';

// ---------------------------------------------------------------------------
// Selection model: anything clickable opens in the detail panel.
type Selection =
  | { kind: 'dasha'; period: DashaPeriod }
  | { kind: 'retro'; period: RetrogradePeriod }
  | { kind: 'sadesati'; spell: SadeSatiSpell }
  | { kind: 'saturn'; phase: SaturnPhase }
  | { kind: 'window'; window: TWindow }
  | null;

const RANGES = [
  { id: '1y', label: '1 yr', back: 0.25, fwd: 1 },
  { id: '3y', label: '3 yrs', back: 0.5, fwd: 3 },
  { id: '7y', label: '7 yrs', back: 1, fwd: 7 },
  { id: '20y', label: '20 yrs', back: 2, fwd: 20 },
  { id: 'life', label: 'Lifetime', back: -1, fwd: -1 },
] as const;

export interface TimingDashboardProps {
  chart: NatalChart;
  ephemeris: Ephemeris;
  /** Optional name for headings. */
  name?: string;
  /** Scored periods from the chart engine, so boundaries match the chart exactly. */
  dashas?: DashaPeriod[];
  /**
   * The "did it happen?" record for past windows. When given, a card lets the
   * user mark past windows and shows hit rates per rule; storage is the caller's.
   */
  predictions?: { marks: PredictionMark[]; onChange: (marks: PredictionMark[]) => void };
  /** Extra buttons shown with the upcoming windows (e.g. print, notifications). */
  windowActions?: ReactNode;
  /** Seed for calendar UIDs so two people's windows never collide. */
  calendarId?: string;
  /** The address of a planet's picture, to show in place of its symbol. */
  portrait?: Portrait;
}

export function TimingDashboard({ chart, ephemeris, name, dashas, predictions, windowActions, calendarId, portrait }: TimingDashboardProps) {
  const [rangeId, setRangeId] = useState<(typeof RANGES)[number]['id']>('3y');
  const [selection, setSelection] = useState<Selection>(null);
  const [inspect, setInspect] = useState<Date>(() => new Date());
  const [search, setSearch] = useState<TransitSearchResult | null>(null);
  const [picked, setPicked] = useState<TransitHit | null>(null);

  // Show a search result on the timeline: inspect that day, widening the range if it falls outside.
  const pick = (hit: TransitHit) => {
    setPicked(hit);
    setInspect(hit.date);
    const now = Date.now(), t = hit.date.getTime(), yr = 365.25 * 864e5;
    const order = RANGES.map((r) => r.id);
    const fits = RANGES.find((r) => r.back < 0 || (t >= now - r.back * yr && t <= now + r.fwd * yr));
    if (fits && order.indexOf(fits.id) > order.indexOf(rangeId)) setRangeId(fits.id);
  };

  const timeline = useMemo<Timeline>(() => {
    const r = RANGES.find((x) => x.id === rangeId)!;
    const now = new Date();
    const from = r.back < 0 ? chart.birth : addDays(now, -365.25 * r.back);
    const to = r.fwd < 0 ? addDays(chart.birth, 365.25 * 95) : addDays(now, 365.25 * r.fwd);
    const span = (to.getTime() - from.getTime()) / 864e5;
    return buildTimeline(ephemeris, chart, { from, to, stepDays: Math.max(3, Math.round(span / 420)), dashas });
  }, [chart, ephemeris, rangeId, dashas]);

  return (
    <Portraits.Provider value={portrait}>
      <div className="vt-root vt-stack">
        <NowHero timeline={timeline} name={name} onSelect={setSelection} />
        <div className="vt-grid">
          <div className="vt-stack">
            <section className="vt-card">
              <div className="vt-spread">
                <h2>Life weather</h2>
                <div className="vt-seg" role="group" aria-label="Time range">
                  {RANGES.map((r) => (
                    <button key={r.id} aria-pressed={rangeId === r.id} onClick={() => setRangeId(r.id)}>{r.label}</button>
                  ))}
                </div>
              </div>
              <p className="vt-sub">Combined favourability from your running dasha and planetary transits. Above the line is supportive, below is challenging. Click anywhere to inspect that date.</p>
              <WeatherChart timeline={timeline} inspect={inspect} onInspect={setInspect} onSelect={setSelection} selection={selection} search={search} picked={picked} onPick={pick} />
            </section>
            <section className="vt-card">
              <h2>Dasha map</h2>
              <p className="vt-sub">Vimshottari periods colored by how well each lord works for your chart. Click a mahadasha to open its antardashas, then down through pratyantar and sookshma to prana, the level of hours.</p>
              <DashaExplorer timeline={timeline} chart={chart} selection={selection} onSelect={setSelection} />
            </section>
            <section className="vt-card" id="vt-transit-search">
              <h2>Transit search</h2>
              <p className="vt-sub">Ask when a planet reaches a point in your chart, returns to its birth degree, changes sign or stations. Dates are computed exactly from the ephemeris.</p>
              <TransitSearch chart={chart} ephemeris={ephemeris} result={search} onResult={(r) => { setSearch(r); setPicked(null); }} onPick={pick} picked={picked} />
            </section>
          </div>
          <aside className="vt-stack">
            <DetailPanel selection={selection} chart={chart} onClose={() => setSelection(null)} />
            <WindowsCard timeline={timeline} selection={selection} onSelect={setSelection} name={name} calendarId={calendarId} actions={windowActions} />
          </aside>
        </div>
        <div className="vt-pair">
          <section className="vt-card">
            <h2>Transits on {fmtDate(inspect)}</h2>
            <p className="vt-sub">Gochara from your natal Moon in {signName(signOf(chart.planets.Moon.longitude))}, with vedha (obstruction), ashtakavarga bindus and contacts to natal points.</p>
            <TransitTable chart={chart} ephemeris={ephemeris} date={inspect} timeline={timeline} onDate={setInspect} />
          </section>
          <section className="vt-card">
            <h2>Ashtakavarga</h2>
            <p className="vt-sub">Bindus each planet receives in each sign. Higher numbers mean transits through that sign go better. The bottom row is the Sarvashtakavarga (28+ is strong).</p>
            <AshtakavargaGrid timeline={timeline} chart={chart} />
          </section>
        </div>
        <RetroCard timeline={timeline} selection={selection} onSelect={setSelection} />
        <SaturnCard timeline={timeline} chart={chart} selection={selection} onSelect={setSelection} />
        {predictions && <PredictionLog chart={chart} ephemeris={ephemeris} dashas={timeline.dashas} marks={predictions.marks} onChange={predictions.onChange} />}
      </div>
    </Portraits.Provider>
  );
}

// ---------------------------------------------------------------------------
function ToneBadge({ score, tone }: { score: number; tone: Tone }) {
  const t = TONE_LABEL[tone];
  return (
    <span className="vt-badge" title={`Score ${signed(score)} of ±100`}>
      <span className="sw" style={{ background: scoreColor(score) }} />
      <span aria-hidden>{t.icon}</span> {t.label} <span className="vt-score vt-muted">{signed(score)}</span>
    </span>
  );
}

const LEVELS = ['Mahadasha', 'Antardasha', 'Pratyantar', 'Sookshma', 'Prana'];

function NowHero({ timeline, name, onSelect }: { timeline: Timeline; name?: string; onSelect: (s: Selection) => void }) {
  const now = new Date();
  const pt = nearestPoint(timeline.series, now);
  const next = (tone: TWindow['tone']) => timeline.windows.find((w) => w.tone === tone && w.end > now);
  const soon = [next('favourable'), next('challenging')].filter((w): w is TWindow => !!w);
  return (
    <section className="vt-card vt-hero">
      {pt && <Dial score={pt.combined} label={TONE_LABEL[pt.tone].label} />}
      <div className="vt-hero-main">
        <div className="vt-spread">
          <h2>{name ? `${name}: right now` : 'Right now'}</h2>
          <span className="vt-muted">{fmtDate(now)}</span>
        </div>
        <div className="vt-chain">
          {timeline.current.map((d, i) => (
            <button key={i} type="button" onClick={() => onSelect({ kind: 'dasha', period: d })} title={`${LEVELS[i]}: ${fmtRange(d.start, d.end)}`}>
              <PlanetMark planet={d.lord} size={52 - i * 5} />
              <span><small>{LEVELS[i]}</small><b>{d.lord}</b><Points score={d.score} /></span>
            </button>
          ))}
        </div>
        {soon.length > 0 && (
          <div className="vt-soon">
            {soon.map((w) => (
              <button key={w.tone} type="button" className={`vt-item is-${w.tone}`} onClick={() => onSelect({ kind: 'window', window: w })}>
                <span className="d">{w.tone === 'favourable' ? '▲ Next favourable window' : '▼ Next stretch to go carefully'}</span>
                <span className="t">{fmtRange(w.start, w.end)}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/** A score with its direction. */
function Points({ score }: { score: number }) {
  return <span className={`vt-points ${score > 0 ? 'is-good' : score < 0 ? 'is-bad' : ''}`}>{score > 0 ? '▲' : score < 0 ? '▼' : '●'} {signed(score)}</span>;
}

function nearestPoint(series: CombinedPoint[], d: Date) {
  let best: CombinedPoint | undefined, bd = Infinity;
  for (const p of series) {
    const dd = Math.abs(p.date.getTime() - d.getTime());
    if (dd < bd) { bd = dd; best = p; }
  }
  return best;
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(800);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

// ---------------------------------------------------------------------------
function WeatherChart({ timeline, inspect, onInspect, onSelect, selection, search, picked, onPick }: {
  timeline: Timeline; inspect: Date; onInspect: (d: Date) => void; onSelect: (s: Selection) => void; selection: Selection;
  search?: TransitSearchResult | null; picked?: TransitHit | null; onPick?: (h: TransitHit) => void;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const portrait = useContext(Portraits);
  const [hover, setHover] = useState<{ x: number; pt: CombinedPoint } | null>(null);
  const [showParts, setShowParts] = useState(false);
  const { series, range } = timeline;
  const W = Math.max(240, width);
  // on a phone the words move off the left: those of the axis into the plot, those of the lanes above them
  const small = W < 520;
  const left = small ? 30 : 106, right = 8, top = 12, plotH = 216;
  const laneH = 20, laneGap = small ? 24 : 7;
  const retroPlanets = RETRO_PLANETS.filter((p) => timeline.retrogrades.some((r) => r.planet === p));
  const hasSearch = !!search?.hits.length;
  const lanes = [...(hasSearch ? ['Search'] : []), 'Dasha', 'SaturnPhase', ...retroPlanets] as const;
  const L0 = hasSearch ? 1 : 0;
  const lanesTop = top + plotH + (small ? 46 : 30);
  const height = lanesTop + lanes.length * (laneH + laneGap) + (small ? -8 : 22);
  const x0 = range.from.getTime(), x1 = range.to.getTime();
  const sx = (d: Date | number) => left + ((+d - x0) / (x1 - x0)) * (W - left - right);
  // the scale runs to ±100, but closes in when the whole range stays quieter than that
  const lim = Math.min(100, Math.max(50, Math.ceil(Math.max(...series.map((p) => Math.abs(p.combined))) / 25) * 25));
  const sy = (v: number) => top + plotH / 2 - (Math.max(-lim, Math.min(lim, v)) / lim) * (plotH / 2);
  const clampX = (d: Date | null, fallback: number) => Math.max(left, Math.min(W - right, d ? sx(d) : fallback));

  const areaPath = useMemo(() => {
    if (!series.length) return '';
    let d = `M${sx(series[0].date)},${sy(0)}`;
    for (const p of series) d += `L${sx(p.date)},${sy(p.combined)}`;
    return d + `L${sx(series[series.length - 1].date)},${sy(0)}Z`;
  }, [series, W]); // eslint-disable-line react-hooks/exhaustive-deps
  const line = (key: 'combined' | 'dasha' | 'relTransit') => series.map((p, i) => `${i ? 'L' : 'M'}${sx(p.date)},${sy(p[key])}`).join('');

  // Year ticks
  const ticks: Date[] = [];
  const spanYears = (x1 - x0) / (365.25 * 864e5);
  const perYear = (W - left - right) / spanYears;
  const every = [0.25, 0.5, 1, 2, 5, 10].find((n) => perYear * n >= (n < 1 ? 62 : 40)) ?? 20;
  const startY = new Date(x0).getUTCFullYear();
  for (let y = every > 1 ? Math.floor(startY / every) * every : startY; y <= new Date(x1).getUTCFullYear() + 1; y += Math.max(1, every)) {
    if (every < 1) for (let m = 0; m < 12; m += every * 12) ticks.push(new Date(Date.UTC(y, m, 1)));
    else ticks.push(new Date(Date.UTC(y, 0, 1)));
  }
  const visTicks = ticks.filter((t) => +t >= x0 && +t <= x1);

  const antars = timeline.dashas.flatMap((m) => (spanYears > 25 ? [m] : m.children ?? [m])).filter((p) => p.end.getTime() > x0 && p.start.getTime() < x1);
  const laneY = (i: number) => lanesTop + i * (laneH + laneGap);

  const onMove = (e: React.MouseEvent<SVGRectElement>) => {
    const rect = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
    const x = e.clientX - rect.left;
    const t = x0 + ((x - left) / (W - left - right)) * (x1 - x0);
    const pt = nearestPoint(series, new Date(t));
    if (pt) setHover({ x: sx(pt.date), pt });
  };

  const isSel = (obj: unknown) => selection && Object.values(selection).includes(obj);
  const satLabel = (k: SaturnPhase['kind']) => ({ 'sade-sati-rising': 'Sade Sati ↑', 'sade-sati-peak': 'Sade Sati peak', 'sade-sati-setting': 'Sade Sati ↓', kantaka: 'Kantaka', ashtama: 'Ashtama' }[k]);

  return (
    <div className="vt-chart" ref={ref}>
      <svg width={W} height={height} role="img" aria-label="Favourability over time with dasha, Saturn and retrograde lanes">
        <defs>
          {/* strongest where the line is furthest from neutral */}
          <linearGradient id="vt-glow-good" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={sy(lim * 0.8)} y2={sy(0)}><stop offset="0" stopColor="var(--good)" stopOpacity="0.9" /><stop offset="1" stopColor="var(--good)" stopOpacity="0.25" /></linearGradient>
          <linearGradient id="vt-glow-bad" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={sy(-lim * 0.8)} y2={sy(0)}><stop offset="0" stopColor="var(--bad)" stopOpacity="0.9" /><stop offset="1" stopColor="var(--bad)" stopOpacity="0.25" /></linearGradient>
          <clipPath id="vt-pos"><rect x={0} y={0} width={W} height={sy(0)} /></clipPath>
          <clipPath id="vt-neg"><rect x={0} y={sy(0)} width={W} height={plotH} /></clipPath>
          <pattern id="vt-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" fill="currentColor" opacity="0.18" /><line x1="0" y1="0" x2="0" y2="6" stroke="currentColor" strokeWidth="2" opacity="0.55" />
          </pattern>
        </defs>
        {/* grid */}
        <g className="vt-axis">
          {[lim, lim / 2, 0, -lim / 2, -lim].map((v) => (
            <g key={v}>
              <line x1={left} x2={W - right} y1={sy(v)} y2={sy(v)} stroke="var(--grid)" strokeWidth={v === 0 ? 1.5 : 1} />
              <text x={left - 8} y={sy(v) + 4} textAnchor="end">{!small && v === lim && 'Supportive '}{!small && v === -lim && 'Challenging '}{signed(Math.round(v))}</text>
            </g>
          ))}
          {small && <><text x={W - right - 5} y={top + 15} textAnchor="end">supportive</text><text x={W - right - 5} y={top + plotH - 7} textAnchor="end">challenging</text></>}
          {visTicks.map((t) => (
            <g key={+t}>
              <line x1={sx(t)} x2={sx(t)} y1={top} y2={top + plotH} stroke="var(--grid)" />
              <text x={sx(t)} y={top + plotH + 15} textAnchor="middle">{every < 1 ? fmtMonth(t) : t.getUTCFullYear()}</text>
            </g>
          ))}
        </g>
        {/* windows as subtle bands */}
        {timeline.windows.map((w, i) => (
          <rect key={i} x={sx(w.start)} width={Math.max(2, sx(w.end) - sx(w.start))} y={w.tone === 'favourable' ? top : sy(0)} height={plotH / 2}
            fill={w.tone === 'favourable' ? 'var(--good)' : 'var(--bad)'} opacity={isSel(w) ? 0.16 : 0.06} />
        ))}
        <path d={areaPath} fill="url(#vt-glow-good)" clipPath="url(#vt-pos)" />
        <path d={areaPath} fill="url(#vt-glow-bad)" clipPath="url(#vt-neg)" />
        <path d={line('combined')} fill="none" stroke="var(--good)" strokeWidth={2} strokeLinejoin="round" clipPath="url(#vt-pos)" />
        <path d={line('combined')} fill="none" stroke="var(--bad)" strokeWidth={2} strokeLinejoin="round" clipPath="url(#vt-neg)" />
        {showParts && (
          <>
            <path d={line('dasha')} fill="none" stroke="var(--accent)" strokeWidth={2} />
            <path d={line('relTransit')} fill="none" stroke="var(--gold)" strokeWidth={2} strokeDasharray="4 3" />
          </>
        )}
        {/* now + inspect markers */}
        <g className="vt-today" transform={`translate(${sx(new Date())} 0)`} pointerEvents="none">
          {(small ? [[top + 6, top + plotH], ...lanes.map((_, i) => [laneY(i), laneY(i) + laneH])] : [[top + 6, laneY(lanes.length - 1) + laneH]]).map(([a, b]) => <line key={a} y1={a} y2={b} />)}
          <rect x={-21} y={top - 12} width={42} height={18} rx={9} />
          <text y={top + 1} textAnchor="middle">today</text>
        </g>
        {+inspect >= x0 && +inspect <= x1 && (
          <line x1={sx(inspect)} x2={sx(inspect)} y1={top} y2={top + plotH} stroke="var(--accent)" strokeWidth={2} strokeDasharray="3 3" />
        )}

        {/* lanes */}
        {lanes.map((name, i) => {
          const face = portrait && i > L0;
          const y = laneY(i) - (small ? laneH + 2 : 0);
          return (
            <g key={name}>
              {face && <image href={portrait(i === L0 + 1 ? 'Saturn' : (name as Planet))} x={0} y={y + (laneH - 19) / 2} width={19} height={19} />}
              <text className="vt-lane-label" x={face ? 25 : small ? 0 : left - 8} y={y + laneH - 6} textAnchor={face || small ? 'start' : 'end'}>{name === 'Search' ? 'Search' : name === 'Dasha' ? (spanYears > 25 ? 'Mahadasha' : 'Antardasha') : name === 'SaturnPhase' ? 'Sade Sati' : `${portrait ? '' : `${GLYPH[name as Planet]} `}${name} ℞`}</text>
            </g>
          );
        })}
        {antars.map((p, i) => {
          const a = clampX(p.start, left), b = clampX(p.end, W - right);
          return (
            <g key={i} style={{ cursor: 'pointer' }} onClick={() => onSelect({ kind: 'dasha', period: p })}>
              <rect x={a + 1} width={Math.max(1, b - a - 2)} y={laneY(L0)} height={laneH} rx={5} fill={scoreColor(p.score, LABELLED)} stroke={isSel(p) ? 'var(--text-primary)' : 'none'} strokeWidth={2}>
                <title>{`${p.path.join(' – ')}: ${fmtRange(p.start, p.end)} (${signed(p.score)})`}</title>
              </rect>
              {b - a > 52 && <text x={a + 8} y={laneY(L0) + 14} className="vt-bar-label" pointerEvents="none">{b - a > 110 ? p.path.join(' – ') : p.path.map((q) => q.slice(0, 2)).join(' – ')}</text>}
            </g>
          );
        })}
        {timeline.saturn.phases.filter((p) => p.end.getTime() > x0 && p.start.getTime() < x1).map((p, i) => {
          const a = clampX(p.start, left), b = clampX(p.end, W - right);
          const sade = p.kind.startsWith('sade');
          const peak = p.kind === 'sade-sati-peak';
          return (
            <g key={i} style={{ cursor: 'pointer', color: 'var(--bad)' }} onClick={() => onSelect({ kind: 'saturn', phase: p })}>
              <rect x={a + 1} width={Math.max(1, b - a - 2)} y={laneY(L0 + 1)} height={laneH} rx={5} fill={peak ? 'var(--bad)' : sade ? scoreColor(-60, 0.5) : 'url(#vt-hatch)'} stroke={isSel(p) ? 'var(--text-primary)' : 'none'} strokeWidth={2}>
                <title>{`${satLabel(p.kind)}: ${fmtRange(p.start, p.end)}`}</title>
              </rect>
              {b - a > 78 && <text x={a + 8} y={laneY(L0 + 1) + 14} className={`vt-bar-label${peak ? ' is-peak' : ''}`} pointerEvents="none">{satLabel(p.kind)}</text>}
            </g>
          );
        })}
        {retroPlanets.map((planet, li) => timeline.retrogrades.filter((r) => r.planet === planet).map((r, i) => {
          const y = laneY(L0 + 2 + li);
          const pre = [clampX(r.preShadowStart, sx(r.stationRetrograde)), clampX(r.stationRetrograde, left)];
          const ret = [clampX(r.stationRetrograde, left), clampX(r.stationDirect, W - right)];
          const post = [clampX(r.stationDirect, W - right), clampX(r.postShadowEnd, W - right)];
          const color = PLANET_COLOR[planet];
          return (
            <g key={i} style={{ cursor: 'pointer' }} onClick={() => onSelect({ kind: 'retro', period: r })}>
              <rect x={pre[0]} width={Math.max(0, pre[1] - pre[0])} y={y + 6} height={laneH - 12} rx={3} fill={color} opacity={0.35} />
              <rect x={ret[0]} width={Math.max(2, ret[1] - ret[0])} y={y} height={laneH} rx={5} fill={color} stroke={isSel(r) ? 'var(--text-primary)' : 'none'} strokeWidth={2} />
              <rect x={post[0]} width={Math.max(0, post[1] - post[0])} y={y + 6} height={laneH - 12} rx={3} fill={color} opacity={0.35} />
              <title>{`${planet} retrograde ${fmtRange(r.stationRetrograde, r.stationDirect)} (shadow ${fmtRange(r.preShadowStart, r.postShadowEnd)})`}</title>
            </g>
          );
        }))}

        {/* transit search results: in-orb span plus a diamond on every exact pass */}
        {hasSearch && search!.hits.filter((h) => (h.end ?? h.date).getTime() >= x0 && (h.start ?? h.date).getTime() <= x1).map((h) => {
          const y = laneY(0), on = picked?.id === h.id;
          const a = h.start ? clampX(h.start, left) : null, b = h.end ? clampX(h.end, W - right) : null;
          return (
            <g key={h.id} style={{ cursor: 'pointer' }} onClick={() => onPick?.(h)}>
              <title>{`${h.title}: ${h.passes.map((p) => fmtDate(p.date)).join(', ')}`}</title>
              {a !== null && b !== null && <rect x={a} width={Math.max(2, b - a)} y={y + 5} height={laneH - 10} rx={3} fill="var(--accent)" opacity={0.3} />}
              {h.passes.filter((p) => +p.date >= x0 && +p.date <= x1).map((p, i) => {
                const cx = sx(p.date), cy = y + laneH / 2, r = on ? 7 : 5.5;
                return <path key={i} d={`M${cx},${cy - r}L${cx + r},${cy}L${cx},${cy + r}L${cx - r},${cy}Z`} fill={p.retrograde ? 'var(--surface-1)' : 'var(--accent)'} stroke={on ? 'var(--text-primary)' : 'var(--accent)'} strokeWidth={on ? 2 : 1.5} />;
              })}
            </g>
          );
        })}
        {picked && +picked.date >= x0 && +picked.date <= x1 && (
          <line x1={sx(picked.date)} x2={sx(picked.date)} y1={top} y2={laneY(0)} stroke="var(--accent)" strokeWidth={1} opacity={0.5} pointerEvents="none" />
        )}

        {/* hover layer over the plot */}
        <rect x={left} y={top} width={W - left - right} height={plotH} fill="transparent" onMouseMove={onMove} onMouseLeave={() => setHover(null)}
          onClick={() => hover && onInspect(hover.pt.date)} style={{ cursor: 'crosshair' }} />
        {hover && (
          <g pointerEvents="none">
            <line x1={hover.x} x2={hover.x} y1={top} y2={top + plotH} stroke="var(--text-secondary)" strokeWidth={1} />
            <circle cx={hover.x} cy={sy(hover.pt.combined)} r={5} fill={scoreColor(hover.pt.combined)} stroke="var(--text-primary)" strokeWidth={2} />
          </g>
        )}
      </svg>
      {hover && <WeatherTip hover={hover} timeline={timeline} width={W} />}
      <div className="vt-spread" style={{ marginTop: 6 }}>
        <div className="vt-legend">
          <span><i style={{ background: 'var(--good)' }} />Supportive</span>
          <span><i style={{ background: 'var(--bad)' }} />Challenging</span>
          {showParts && <><span><i style={{ background: 'var(--accent)', height: 2 }} />Dasha part</span><span><i style={{ background: 'var(--gold)', height: 2 }} />Transit part</span></>}
          <span><i style={{ background: 'var(--text-muted)', opacity: 0.4, height: 4 }} />Shadow phase</span>
          {hasSearch && <span><i style={{ background: 'var(--accent)', width: 9, height: 9, transform: 'rotate(45deg)' }} />Search hit (hollow = retrograde pass)</span>}
        </div>
        <label className="vt-check"><input type="checkbox" checked={showParts} onChange={(e) => setShowParts(e.target.checked)} /> Show dasha and transit parts</label>
      </div>
    </div>
  );
}

function WeatherTip({ hover, timeline, width }: { hover: { x: number; pt: CombinedPoint }; timeline: Timeline; width: number }) {
  const { pt } = hover;
  const retro = RETRO_PLANETS.map((p) => [p, retroStatusAt(timeline.retrogrades, p, pt.date)] as const).filter(([, s]) => s);
  const sat = timeline.saturn.phases.find((p) => p.start <= pt.date && pt.date < p.end);
  const top = Object.entries(pt.byPlanet).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 3);
  const leftPx = hover.x > width - 300 ? hover.x - 290 : hover.x + 14;
  return (
    <div className="vt-tip" style={{ left: leftPx, top: 8 }}>
      <div className="vt-spread"><b>{fmtDate(pt.date)}</b><span className="vt-score">{signed(pt.combined)}</span></div>
      <div style={{ margin: '4px 0' }}><ToneBadge score={pt.combined} tone={pt.tone} /></div>
      <div><span className="k">Dasha </span>{pt.dashaPath.join(' – ')} <span className="vt-score">({signed(pt.dasha)})</span></div>
      <div><span className="k">Transits </span><span className="vt-score">{signed(pt.relTransit)}</span> <span className="k">vs your usual</span></div>
      <div><span className="k">Strongest </span>{top.map(([p, v]) => `${p} ${signed(v)}`).join(', ')}</div>
      {sat && <div><span className="k">Saturn </span>{sat.kind.replace(/-/g, ' ')}</div>}
      {retro.length > 0 && <div><span className="k">℞ </span>{retro.map(([p, s]) => `${p} ${s}`).join(', ')}</div>}
      <div className="k" style={{ marginTop: 4 }}>Click to inspect this date</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
/** Date and UTC time, for periods shorter than a few days. */
const fmtFine = (d: Date) => `${fmtDate(d)} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
const fmtFineRange = (a: Date, b: Date) => `${fmtFine(a)} – ${fmtFine(b)} UTC`;

function DashaExplorer({ timeline, chart, selection, onSelect }: { timeline: Timeline; chart: NatalChart; selection: Selection; onSelect: (s: Selection) => void }) {
  const now = new Date();
  const [maha, setMaha] = useState<DashaPeriod | null>(() => timeline.current[0] ?? null);
  const [antar, setAntar] = useState<DashaPeriod | null>(() => timeline.current[1] ?? null);
  const [pratyantar, setPratyantar] = useState<DashaPeriod | null>(() => timeline.current[2] ?? null);
  const [sookshma, setSookshma] = useState<DashaPeriod | null>(null);
  useEffect(() => { setMaha(timeline.current[0] ?? null); setAntar(timeline.current[1] ?? null); setPratyantar(timeline.current[2] ?? null); setSookshma(null); }, [timeline]);
  // levels 4 and 5 are built on demand, for the period that is open
  const running = (list: DashaPeriod[]) => list.find((p) => p.start <= now && now < p.end) ?? null;
  const sookshmas = pratyantar ? childrenOf(chart, pratyantar) : [];
  const openSookshma = sookshma && sookshmas.includes(sookshma) ? sookshma : running(sookshmas);
  const pranas = openSookshma ? childrenOf(chart, openSookshma) : [];
  const life0 = chart.birth.getTime(), life1 = addDays(chart.birth, 365.25 * 100).getTime();
  const lifeMahas = timeline.dashas.filter((m) => m.end.getTime() > life0 && m.start.getTime() < life1);
  const sel = selection?.kind === 'dasha' ? selection.period : null;

  const Row = ({ periods, a, b, active, onPick, label, fine }: { periods: DashaPeriod[]; a: number; b: number; active: DashaPeriod | null; onPick: (p: DashaPeriod) => void; label: string; fine?: boolean }) => (
    <div style={{ marginBottom: 12 }}>
      <div className="vt-spread" style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}><span>{label}</span><span>{fine ? fmtFineRange(new Date(a), new Date(b)) : fmtRange(new Date(a), new Date(b))}</span></div>
      <div className="vt-dasha-row">
        {periods.map((p, i) => {
          const s = Math.max(a, p.start.getTime()), e = Math.min(b, p.end.getTime());
          const share = (e - s) / (b - a);
          return (
            <button key={i} className="vt-dasha-seg" aria-pressed={sel === p || active === p}
              style={{ flexGrow: share, flexBasis: 0, background: scoreColor(p.score, LABELLED), borderColor: scoreColor(p.score) }}
              title={`${p.path.join(' – ')}\n${fine ? fmtFineRange(p.start, p.end) : fmtRange(p.start, p.end)} (${spanLabel(p.start, p.end)})\n${TONE_LABEL[p.tone].label} (${signed(p.score)})`}
              onClick={() => { onPick(p); onSelect({ kind: 'dasha', period: p }); }}>
              {share > 0.035 && <PlanetMark planet={p.lord} size={22} />}{share > 0.09 && <span>{p.lord}</span>}
            </button>
          );
        })}
        {now.getTime() > a && now.getTime() < b && <span className="vt-now" style={{ left: `${((now.getTime() - a) / (b - a)) * 100}%` }} />}
      </div>
    </div>
  );

  return (
    <div>
      <Row label="Mahadashas across your life" periods={lifeMahas} a={life0} b={life1} active={maha} onPick={(p) => { setMaha(p); setAntar(p.children?.[0] ?? null); }} />
      {maha?.children && <Row label={`${maha.lord} mahadasha: antardashas`} periods={maha.children} a={maha.start.getTime()} b={maha.end.getTime()} active={antar} onPick={(p) => { setAntar(p); setPratyantar(p.children?.[0] ?? null); setSookshma(null); }} />}
      {antar?.children && <Row label={`${antar.path.join(' – ')}: pratyantardashas`} periods={antar.children} a={antar.start.getTime()} b={antar.end.getTime()} active={pratyantar} onPick={(p) => { setPratyantar(p); setSookshma(null); }} />}
      {pratyantar && sookshmas.length > 0 && <Row fine label={`${pratyantar.path.join(' – ')}: sookshmas`} periods={sookshmas} a={pratyantar.start.getTime()} b={pratyantar.end.getTime()} active={openSookshma} onPick={setSookshma} />}
      {openSookshma && pranas.length > 0 && <Row fine label={`${openSookshma.path.join(' – ')}: pranas`} periods={pranas} a={openSookshma.start.getTime()} b={openSookshma.end.getTime()} active={null} onPick={() => {}} />}
      <div className="vt-legend">
        <span><i style={{ background: scoreColor(60) }} />Strong, supportive lord</span>
        <span><i style={{ background: scoreColor(0) }} />Mixed</span>
        <span><i style={{ background: scoreColor(-60) }} />Testing lord</span>
        <span><i className="is-now" />Now</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
function TransitTable({ chart, ephemeris, date, timeline, onDate }: { chart: NatalChart; ephemeris: Ephemeris; date: Date; timeline: Timeline; onDate: (d: Date) => void }) {
  const snap = useMemo(() => transitSnapshot(chart, ephemeris.positions(date), date), [chart, ephemeris, date]);
  const chain = activeDashas(timeline.dashas, date);
  const iso = date.toISOString().slice(0, 10);
  const notes = (p: (typeof snap.planets)[number]) => [p.label, ...p.contacts.map((c) => `${c.kind === 'conjunction' ? 'on' : 'opposite'} your ${c.natal}, ${c.orb}°`)].filter(Boolean).join('; ');
  return (
    <div>
      <div className="vt-row" style={{ marginBottom: 10 }}>
        <input type="date" aria-label="Transit date" value={iso} onChange={(e) => e.target.value && onDate(new Date(`${e.target.value}T12:00:00Z`))} />
        <button className="vt-chip vt-chip-btn" onClick={() => onDate(new Date())}>Today</button>
        <ToneBadge score={snap.score} tone={snap.tone} />
        <span className="vt-muted" style={{ fontSize: 12 }}>Dasha: {chain.map((c) => c.lord).join(' – ')}</span>
      </div>
      <div className="vt-scroll" tabIndex={0} role="region" aria-label="Transits on the chosen day">
        <table className="vt-table">
          <thead><tr><th>Planet</th><th>Sign</th><th>From Moon</th><th>From lagna</th><th>Gochara</th><th>Bindus</th><th>Effect</th></tr></thead>
          <tbody>
            {snap.planets.map((p) => (
              <tr key={p.planet}>
                <td><span className="vt-who">
                  <PlanetMark planet={p.planet} size={28} />
                  <span><b>{p.planet}</b>{p.retrograde ? ' ℞' : ''}{notes(p) && <small className="vt-muted">{notes(p)}</small>}</span>
                </span></td>
                <td>{signName(p.sign)}</td>
                <td>{ordinal(p.houseFromMoon)}</td>
                <td title={HOUSE_TOPICS[p.houseFromLagna]}>{ordinal(p.houseFromLagna)}</td>
                <td><span className={`vt-points ${p.favourable ? (p.obstructedBy ? '' : 'is-good') : 'is-bad'}`}>{p.favourable ? '▲' : '▼'}</span> {p.favourable ? (p.obstructedBy ? `blocked by ${p.obstructedBy}` : 'favourable') : 'unfavourable'}</td>
                <td>{p.bindus ?? '—'}</td>
                <td><ScoreBar score={p.score} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ScoreBar({ score }: { score: number }) {
  const w = Math.abs(score) / 2;
  return (
    <div className="vt-row" style={{ gap: 6, flexWrap: 'nowrap' }}>
      <div className="vt-rbar" style={{ width: 70 }}>
        <i style={{ left: score >= 0 ? '50%' : `${50 - w}%`, width: `${w}%`, background: scoreColor(score >= 0 ? 60 : -60) }} />
        <i style={{ left: 'calc(50% - 1px)', width: 2, background: 'var(--text-muted)' }} />
      </div>
      <span className="vt-score" style={{ width: 30, textAlign: 'right' }}>{signed(score)}</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
function AshtakavargaGrid({ timeline, chart }: { timeline: Timeline; chart: NatalChart }) {
  const av = timeline.ashtakavarga;
  const moonS = signOf(chart.planets.Moon.longitude), ascS = signOf(chart.ascendant);
  const maxSav = Math.max(...av.sav), minSav = Math.min(...av.sav);
  return (
    <div className="vt-scroll" tabIndex={0} role="region" aria-label="Ashtakavarga by sign">
      <table className="vt-table vt-av">
        <thead>
          <tr><th />{SIGNS.map((s, i) => <th key={s} className={i === moonS || i === ascS ? 'hl' : ''} title={`${s}${i === ascS ? ' (lagna)' : ''}${i === moonS ? ' (Moon)' : ''}`}>{s.slice(0, 3)}{i === ascS && <small>Lagna</small>}{i === moonS && <small>Moon</small>}</th>)}<th>Total</th></tr>
        </thead>
        <tbody>
          {SEVEN.map((p) => (
            <tr key={p}>
              <th className="vt-who"><PlanetMark planet={p} size={22} />{p}</th>
              {av.bav[p].map((v, s) => (
                <td key={s} style={{ background: seqColor(v / 8), color: seqInk(v / 8) }} title={`${p} in ${SIGNS[s]}: ${v} bindus from ${av.prastara[p][s].join(', ') || 'none'}`}>{v}</td>
              ))}
              <td className="vt-muted">{BAV_TOTALS[p]}</td>
            </tr>
          ))}
          <tr>
            <th>SAV</th>
            {av.sav.map((v, s) => {
              const t = (v - minSav) / Math.max(1, maxSav - minSav);
              return <td key={s} style={{ background: seqColor(t), color: seqInk(t), fontWeight: 700 }} title={`${SIGNS[s]}: ${v}. ${av.signs[s].quality}`}>{v}</td>;
            })}
            <td className="vt-muted">337</td>
          </tr>
        </tbody>
      </table>
      <p className="vt-sub" style={{ marginTop: 8 }}>
        Strongest signs: {[...av.signs].sort((a, b) => b.sav - a.sav).slice(0, 3).map((s) => `${s.name} (${s.sav}, your ${ordinal(((s.sign - ascS + 12) % 12) + 1)} house)`).join(', ')}.
        {' '}Weakest: {[...av.signs].sort((a, b) => a.sav - b.sav).slice(0, 2).map((s) => `${s.name} (${s.sav})`).join(', ')}.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
function downloadText(text: string, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function WindowsCard({ timeline, selection, onSelect, name, calendarId, actions }: { timeline: Timeline; selection: Selection; onSelect: (s: Selection) => void; name?: string; calendarId?: string; actions?: ReactNode }) {
  const now = new Date();
  const [withHard, setWithHard] = useState(false);
  const exportIcs = () => {
    const slug = (name || 'chart').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'chart';
    const ics = windowsToIcs(timeline.windows, {
      name: `${name ? `${name}: ` : ''}astrology windows`, person: name, uidSeed: calendarId,
      tones: withHard ? ['favourable', 'challenging'] : ['favourable'],
    });
    downloadText(ics, `${slug}-windows.ics`, 'text/calendar;charset=utf-8');
  };
  const upcoming = timeline.windows.filter((w) => w.end > now);
  const good = upcoming.filter((w) => w.tone === 'favourable').slice(0, 4);
  const bad = upcoming.filter((w) => w.tone === 'challenging').slice(0, 4);
  const item = (w: TWindow, i: number) => (
    <button key={i} className={`vt-item is-${w.tone}`} aria-pressed={selection?.kind === 'window' && selection.window === w} onClick={() => onSelect({ kind: 'window', window: w })}>
      <div className="vt-spread"><span className="t">{fmtRange(w.start, w.end)}</span><Points score={Math.round(w.average)} /></div>
      <div className="d">{w.dashaPath.join(' – ')} dasha</div>
    </button>
  );
  return (
    <section className="vt-card">
      <h2>Upcoming windows</h2>
      <p className="vt-sub">Stretches that stand out in the selected range.</p>
      <h3>▲ Best times to push forward</h3>
      <div className="vt-list">{good.length ? good.map(item) : <span className="vt-muted">None stand out in this range. Try a longer range.</span>}</div>
      <h3>▼ Times to go carefully</h3>
      <div className="vt-list">{bad.length ? bad.map(item) : <span className="vt-muted">None stand out in this range.</span>}</div>
      <h3>Take them with you</h3>
      <div className="vt-row">
        <button className="vt-btn" onClick={exportIcs} disabled={!upcoming.some((w) => withHard || w.tone === 'favourable')} title="All-day events with a 9 am reminder, for Google, Apple or Outlook calendars">Add to calendar (.ics)</button>
        {actions}
      </div>
      <label className="vt-check" style={{ marginTop: 8 }}><input type="checkbox" checked={withHard} onChange={(e) => setWithHard(e.target.checked)} /> Include the times to go carefully</label>
      <p className="vt-sub" style={{ margin: '6px 0 0' }}>The file covers the upcoming windows in the selected range. Importing it again updates the same events.</p>
    </section>
  );
}

function RetroCard({ timeline, selection, onSelect }: { timeline: Timeline; selection: Selection; onSelect: (s: Selection) => void }) {
  const now = new Date();
  const list = timeline.retrogrades.filter((r) => (r.postShadowEnd ?? r.stationDirect ?? r.stationRetrograde) > now).slice(0, 8);
  return (
    <section className="vt-card">
      <h2>Retrogrades</h2>
      <p className="vt-sub">Each loop, where it lands in your chart, and the natal points it touches.</p>
      <div className="vt-cards">
        {list.map((r, i) => (
          <button key={i} className="vt-item" aria-pressed={selection?.kind === 'retro' && selection.period === r} onClick={() => onSelect({ kind: 'retro', period: r })}>
            <div className="vt-spread">
              <span className="t vt-who"><PlanetMark planet={r.planet} size={34} />{r.planet} ℞</span>
              <Points score={r.score} />
            </div>
            <div className="d">{fmtRange(r.stationRetrograde, r.stationDirect)}</div>
            <div className="d">Houses {r.natalHouses.map(ordinal).join(', ')}{r.contacts.length ? ` · touches ${r.contacts.map((c) => c.planet).join(', ')}` : ''}</div>
          </button>
        ))}
      </div>
    </section>
  );
}

function SaturnCard({ timeline, chart, selection, onSelect }: { timeline: Timeline; chart: NatalChart; selection: Selection; onSelect: (s: Selection) => void }) {
  const now = new Date();
  const active = timeline.saturn.phases.find((p) => p.start <= now && now < p.end);
  return (
    <section className="vt-card">
      <h2>Sade Sati and Saturn phases</h2>
      <p className="vt-sub">Saturn's 7½-year passage over your Moon in {signName(signOf(chart.planets.Moon.longitude))}, plus Kantaka (4th) and Ashtama (8th) Shani.</p>
      {active ? <p style={{ margin: '0 0 10px' }}><b>Now:</b> {SATURN_PHASE_TEXT[active.kind]} <span className="vt-muted">until {fmtDate(active.end)}</span></p> : <p style={{ margin: '0 0 10px' }}><b>Now:</b> no major Saturn phase is running.</p>}
      <div className="vt-cards">
        {timeline.saturn.sadeSati.map((s, i) => (
          <button key={i} className="vt-item" aria-pressed={selection?.kind === 'sadesati' && selection.spell === s} onClick={() => onSelect({ kind: 'sadesati', spell: s })}>
            <div className="vt-spread"><span className="t vt-who"><PlanetMark planet="Saturn" size={34} />Sade Sati {i + 1}</span><Points score={s.severity.score} /></div>
            <div className="d">{fmtRange(s.start, s.end)}{s.start <= now && now < s.end ? ' · running now' : ''}</div>
            <div className="d">Saturn bindus: {s.bindus.join(' / ')}</div>
          </button>
        ))}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
function Reasons({ reasons }: { reasons: Reason[] }) {
  const max = Math.max(10, ...reasons.map((r) => Math.abs(r.weight)));
  return (
    <ul className="vt-reasons">
      {reasons.slice(0, 12).map((r, i) => {
        const w = (Math.abs(r.weight) / max) * 50;
        return (
          <li key={i}>
            <div className="vt-rbar" title={`${signed(Math.round(r.weight))}`}>
              <i style={{ left: r.weight >= 0 ? '50%' : `${50 - w}%`, width: `${w}%`, background: scoreColor(r.weight >= 0 ? 60 : -60) }} />
            </div>
            <span>{r.weight >= 0 ? '▲' : '▼'} {reasonText(r)}</span>
          </li>
        );
      })}
    </ul>
  );
}

function DetailPanel({ selection, chart, onClose }: { selection: Selection; chart: NatalChart; onClose: () => void }) {
  if (!selection) {
    return (
      <section className="vt-card">
        <h2>Details</h2>
        <p className="vt-sub" style={{ margin: 0 }}>Click any dasha, window, retrograde or Saturn phase to see why it scores the way it does. Every rule comes from the classical texts: <a href="https://github.com/destinjones/vedic-astrology/blob/main/packages/timing/docs/SCORING.md" target="_blank" rel="noreferrer">how the scores work</a>.</p>
      </section>
    );
  }
  const head = (title: ReactNode, sub: string, score?: number, tone?: Tone) => (
    <>
      <div className="vt-spread is-top"><h2 className="vt-who">{title}</h2><button className="vt-chip vt-chip-btn" onClick={onClose} aria-label="Close details">✕</button></div>
      <p className="vt-sub" style={{ marginBottom: 8 }}>{sub}</p>
      {score !== undefined && tone && <div style={{ marginBottom: 10 }}><ToneBadge score={score} tone={tone} /></div>}
    </>
  );
  let body: ReactElement;
  if (selection.kind === 'dasha') {
    const p = selection.period;
    const lvl = ['Mahadasha', 'Antardasha', 'Pratyantardasha', 'Sookshma', 'Prana'][p.level - 1];
    body = (
      <>
        {head(<><PlanetMark planet={p.lord} size={40} /><span>{p.path.join(' – ')} {lvl}</span></>, fmtRange(p.start, p.end), p.score, p.tone)}
        <h3>Life areas activated by {p.lord}</h3>
        <div className="vt-chips">{p.themes.map((t) => <span key={t.house} className="vt-chip">{t.via === 'occupies' ? 'In' : 'Rules'} {ordinal(t.house)}: {t.topic}</span>)}</div>
        <h3>Why</h3>
        <Reasons reasons={p.reasons} />
      </>
    );
  } else if (selection.kind === 'retro') {
    const r = selection.period;
    body = (
      <>
        {head(<><PlanetMark planet={r.planet} size={40} />{r.planet} retrograde</>, r.summary, r.score, r.tone)}
        <table className="vt-table"><tbody>
          <tr><th>Pre-shadow</th><td>{fmtDate(r.preShadowStart)}</td></tr>
          <tr><th>Stations retrograde</th><td>{fmtDate(r.stationRetrograde)}</td></tr>
          <tr><th>Stations direct</th><td>{fmtDate(r.stationDirect)}</td></tr>
          <tr><th>Shadow clears</th><td>{fmtDate(r.postShadowEnd)}</td></tr>
        </tbody></table>
        <h3>Theme</h3><p style={{ margin: 0 }}>{RETRO_MEANING[r.planet]}.</p>
        <h3>In your chart</h3>
        <Reasons reasons={r.reasons} />
      </>
    );
  } else if (selection.kind === 'saturn') {
    const p = selection.phase;
    body = (<>{head(p.kind.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()), `${fmtRange(p.start, p.end)} · Saturn in ${signName(p.sign)}${p.reentry ? ' (retrograde re-entry)' : ''}`)}<p style={{ margin: 0 }}>{SATURN_PHASE_TEXT[p.kind]}</p></>);
  } else if (selection.kind === 'sadesati') {
    const s = selection.spell;
    body = (
      <>
        {head('Sade Sati', fmtRange(s.start, s.end), s.severity.score, s.severity.tone)}
        <div className="vt-list" style={{ marginBottom: 10 }}>
          {s.phases.map((p, i) => <div key={i} className="d" style={{ fontSize: 12.5 }}><b>{p.kind.replace('sade-sati-', '').replace(/^./, (c) => c.toUpperCase())}</b> in {signName(p.sign)}: {fmtRange(p.start, p.end)}{p.reentry ? ' (re-entry)' : ''}</div>)}
        </div>
        <Reasons reasons={s.severity.reasons} />
      </>
    );
  } else {
    const w = selection.window;
    body = (
      <>
        {head(w.tone === 'favourable' ? '▲ Favourable window' : '▼ Challenging window', fmtRange(w.start, w.end), w.average, w.tone === 'favourable' ? (w.average >= 45 ? 'excellent' : 'good') : w.average <= -45 ? 'difficult' : 'challenging')}
        <h3>Main drivers</h3>
        <ul className="vt-reasons">{w.drivers.map((d, i) => <li key={i} style={{ gridTemplateColumns: '1fr' }}>{d}</li>)}</ul>
        <p className="vt-sub" style={{ marginTop: 10 }}>{w.tone === 'favourable' ? 'Good for launches, applications, commitments and asking for what you want.' : 'Better for consolidation, health care, finishing old work and avoiding risky new commitments.'}</p>
      </>
    );
  }
  void chart;
  return <section className="vt-card">{body}</section>;
}

export default TimingDashboard;
