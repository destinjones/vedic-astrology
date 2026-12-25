import { useState, type KeyboardEvent } from 'react';
import type { Chart, PlanetId, VargaChart } from '../types/chart';
import type { Selection } from '../types/ui';
import { ART, grahaArt } from '../data/art';
import { PLANET_BY_ID } from '../data/constants';
import { addSigns, aspectedHouses } from '../lib/astro';
import type { Pt, Spots } from '../lib/chartLayout';
import { useI18n } from '../i18n';
import { GlyphPaths } from './Glyph';

export interface ChartViewProps {
  chart: Chart;
  varga: VargaChart;
  selection: Selection | null;
  hoverPlanet: PlanetId | null;
  onSelect: (s: Selection) => void;
  onHoverPlanet: (id: PlanetId | null) => void;
  /** Another person's planets drawn in this chart's houses (synastry). */
  overlay?: ChartOverlay;
}

export interface ChartOverlay {
  chart: Chart;
  /** Overlay planets grouped by the host chart's house. */
  houses: Record<number, PlanetId[]>;
  /** Shown in tooltips, e.g. "Ravi". */
  label: string;
  selected?: PlanetId | null;
  onSelect: (id: PlanetId) => void;
}

/** Houses to light up because the hovered or selected planet looks at them. */
export const aspectTargets = (varga: VargaChart, focus: PlanetId | null): number[] => (focus ? aspectedHouses(focus, varga.planets[focus].house) : []);

export function focusPlanet(selection: Selection | null, hover: PlanetId | null): PlanetId | null {
  return hover ?? (selection?.kind === 'planet' ? selection.id : null);
}


/* ------------------------------------------------------------------ keyboard
 * A chart takes one Tab stop. Arrow keys move between houses by where they sit on screen, so
 * "right" goes to the house drawn to the right in either style. Page Down and Page Up step through
 * the houses in number order, Home and End go to the 1st and 12th. Enter or Space opens a house.
 * Tab from a house steps through the planets in it, then out of the chart. The planets are drawn
 * after the houses, not inside them, because a button may not hold other buttons.
 */
const activate = (e: KeyboardEvent, run: () => void) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  e.preventDefault();
  run();
};

const DIRS: Record<string, [number, number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };

/** The house a move from `from` lands on: the nearest centre in that direction, favouring straight lines. */
export function houseInDirection(centers: Record<number, [number, number]>, from: number, key: string): number | null {
  const d = DIRS[key];
  if (!d) return null;
  const [fx, fy] = centers[from];
  let best: number | null = null;
  let bestScore = Infinity;
  for (const [hs, [x, y]] of Object.entries(centers)) {
    const h = Number(hs);
    if (h === from) continue;
    const dx = x - fx;
    const dy = y - fy;
    const along = dx * d[0] + dy * d[1];
    if (along <= 1) continue;
    const across = Math.abs(dx * d[1] - dy * d[0]);
    // within a 60° cone either side; sideways drift costs more than distance
    if (across > along * 1.75) continue;
    const score = along + across * 1.2;
    if (score < bestScore) { bestScore = score; best = h; }
  }
  return best;
}

export interface ChartNav {
  /** The house that holds the chart's Tab stop. */
  current: number;
  houseProps: (house: number, label: string) => {
    tabIndex: number;
    role: 'button';
    'aria-label': string;
    'aria-pressed': boolean;
    'data-house': number;
    onFocus: () => void;
    onKeyDown: (e: KeyboardEvent<SVGGElement>) => void;
  };
}

export function useChartNav(centers: Record<number, [number, number]>, selection: Selection | null, onSelect: (s: Selection) => void): ChartNav {
  const [current, setCurrent] = useState(1);
  return {
    current,
    houseProps: (house, label) => ({
      tabIndex: house === current ? 0 : -1,
      role: 'button',
      'aria-label': label,
      'aria-pressed': selection?.kind === 'house' && selection.num === house,
      'data-house': house,
      onFocus: () => setCurrent(house),
      onKeyDown: (e) => {
        const go = (h: number | null) => {
          if (h == null) return;
          e.preventDefault();
          setCurrent(h);
          (e.currentTarget.ownerSVGElement ?? e.currentTarget.parentElement)?.querySelector<SVGGElement>(`[data-house="${h}"]`)?.focus();
        };
        if (e.key in DIRS) return go(houseInDirection(centers, house, e.key));
        if (e.key === 'Home') return go(1);
        if (e.key === 'End') return go(12);
        if (e.key === 'PageDown') return go((house % 12) + 1);
        if (e.key === 'PageUp') return go(((house + 10) % 12) + 1);
        activate(e, () => onSelect({ kind: 'house', num: house }));
      },
    }),
  };
}

/** What a screen reader hears for a house: number, sign, lagna, occupants. */
export function houseLabel(house: number, varga: VargaChart, names: { sign: (n: number) => string; planet: (id: PlanetId) => string; lagna: string; empty: string; house: string }, overlay?: { label: string; ids: PlanetId[] }) {
  const sign = addSigns(varga.ascSign, house - 1);
  const occ = (Object.keys(varga.planets) as PlanetId[]).filter((id) => varga.planets[id].house === house).map(names.planet);
  const parts = [`${names.house} ${house}`, names.sign(sign)];
  if (house === 1) parts.push(names.lagna);
  parts.push(occ.length ? occ.join(', ') : names.empty);
  if (overlay?.ids.length) parts.push(`${overlay.label}: ${overlay.ids.map(names.planet).join(', ')}`);
  return parts.join(', ');
}

/** A chart is drawn 400 units wide. */
export const U = 400;
export const units = ([x, y]: Pt): Pt => [x * U, y * U];

/** The jewelled plate both chart styles are set in. */
export const Plate = () => (
  <g aria-hidden>
    <rect width={U} height={U} fill="var(--chart-bg-b)" />
    <image className="chart-plate" href={ART.plate} width={U} height={U} preserveAspectRatio="xMidYMid slice" />
  </g>
);

/** The gold frame, with a stud on each corner. */
export const Frame = () => (
  <g className="chart-frame" pointerEvents="none" aria-hidden>
    <rect width={U} height={U} fill="none" />
    <rect className="is-light" width={U} height={U} fill="none" />
    {[[0, 0], [U, 0], [0, U], [U, U]].map(([x, y]) => (
      <g key={`${x}${y}`} transform={`translate(${x} ${y}) rotate(45)`}>
        <rect x={-4.6} y={-4.6} width={9.2} height={9.2} />
        <rect className="is-light" x={-2} y={-2} width={4} height={4} />
      </g>
    ))}
  </g>
);

/** Rays from a planet to the houses it looks at. */
export function Gaze({ from, to }: { from: Pt; to: Pt[] }) {
  const [x, y] = units(from);
  return (
    <g className="chart-gaze" pointerEvents="none" aria-hidden key={`${x},${y}`}>
      {to.map(units).map(([a, b]) => (
        <g key={`${a},${b}`}>
          <line x1={x} y1={y} x2={a} y2={b} pathLength={1} className="is-wide" />
          <line x1={x} y1={y} x2={a} y2={b} pathLength={1} />
          <circle cx={a} cy={b} r={3.6} />
        </g>
      ))}
    </g>
  );
}

/** A house's sign: its number and its symbol. */
export function SignMark({ at, sign, number = true }: { at: Pt; sign: number; number?: boolean }) {
  const [x, y] = units(at);
  return (
    <g className="chart-sign" aria-hidden>
      {number && <text x={x - 1.5} y={y + 4} textAnchor="end" className="chart-signnum">{sign}</text>}
      <g transform={`translate(${number ? x + 1.5 : x - 6.5} ${y - 6.5}) scale(0.13)`}><GlyphPaths sign={sign} /></g>
    </g>
  );
}

/** The ascendant, with its degree. */
export function AscMark({ x, y, focusable, chart, varga, selection, onSelect }: { x: number; y: number; focusable: boolean } & Pick<ChartViewProps, 'chart' | 'varga' | 'selection' | 'onSelect'>) {
  const { t, v } = useI18n();
  const deg = varga.id === 'D1' ? ` ${Math.floor(chart.ascendant.degreeInSign)}°` : '';
  return (
    <text x={x} y={y} textAnchor="middle" className={`chart-asc${selection?.kind === 'asc' ? ' is-selected' : ''}`}
      tabIndex={focusable ? 0 : -1} role="button" aria-pressed={selection?.kind === 'asc'}
      aria-label={`${t('chart.asc')}${deg}, ${t('table.ascendant')}, ${v.signs[varga.ascSign - 1]}`}
      onKeyDown={(e) => activate(e, () => onSelect({ kind: 'asc' }))}
      onClick={() => onSelect({ kind: 'asc' })}>
      {t('chart.asc')}{deg}
    </text>
  );
}

interface PlanetMarksProps extends ChartViewProps {
  ids: PlanetId[];
  /** Overlay planets for this house. They come after the chart's own. */
  extra?: PlanetId[];
  /** A place for each planet. */
  spots: Spots;
  /** True for the house holding the chart's Tab stop: its planets are reachable with Tab. */
  focusable?: boolean;
}

const isNode = (id: PlanetId) => id === 'rahu' || id === 'ketu';

/** The planets of a house: a small portrait of each, its short name and its degree. */
export function PlanetMarks({ ids, extra = [], spots, chart, varga, selection, onSelect, onHoverPlanet, overlay, focusable = false }: PlanetMarksProps) {
  const { t, v } = useI18n();
  const isD1 = varga.id === 'D1';
  const tab = focusable ? 0 : -1;
  const s = spots.scale;
  const r = 13.2 * s;
  const own = ids.map((id) => ({ id, over: false }));
  const guests = overlay ? extra.map((id) => ({ id, over: true })) : [];
  return (
    <>
      {[...own, ...guests].map(({ id, over }, i) => {
        const [x, y] = units(spots.at[i]);
        const pos = (over ? overlay!.chart : chart).planets.find((p) => p.id === id)!;
        const retro = pos.retrograde && !isNode(id);
        const combust = !over && pos.combust;
        const selected = over ? overlay!.selected === id : selection?.kind === 'planet' && selection.id === id;
        const open = () => (over ? overlay!.onSelect(id) : onSelect({ kind: 'planet', id }));
        const name = over ? `${overlay!.label}'s ${PLANET_BY_ID[id].name}` : v.planets[id].name;
        const deg = isD1 || over ? `${Math.floor(pos.degreeInSign)}°` : '';
        const full = `${name}${retro ? t('chart.retrogradeSuffix') : ''}${combust ? t('chart.combustSuffix') : ''}`;
        // the letters beside the portrait are part of the name too, for people who speak to their computer
        const seen = [v.planets[id].short, deg, retro && t('chart.retroFlag'), combust && t('chart.combustFlag')].filter(Boolean).join(' ');
        const label = [full, seen, !over && v.signs[varga.planets[id].sign - 1]].filter(Boolean).join(', ');
        return (
          <g key={`${over}${id}`} transform={`translate(${x} ${y})`}
            className={`chart-planet${over ? ' is-overlay' : ''}${selected ? ' is-selected' : ''}`}
            tabIndex={tab} role="button" aria-pressed={selected} aria-label={label}
            onKeyDown={(e) => activate(e, open)}
            onFocus={over ? undefined : () => onHoverPlanet(id)}
            onBlur={over ? undefined : () => onHoverPlanet(null)}
            onMouseEnter={over ? undefined : () => onHoverPlanet(id)}
            onMouseLeave={over ? undefined : () => onHoverPlanet(null)}
            onClick={open}>
            <title>{`${full} `}</title>
            <rect x={-17.6 * s} y={-19.4 * s} width={35.2 * s} height={38.8 * s} fill="transparent" />
            <g className="chart-orb" transform={`translate(0 ${-6.6 * s})`}>
              <g>
                <circle r={r + 1.1} />
                <image href={grahaArt(id).orb} x={-r} y={-r} width={2 * r} height={2 * r} />
              </g>
            </g>
            <text y={17.2 * s} textAnchor="middle" className="chart-abbr" style={{ fontSize: `calc(${Math.max(10, 11.8 * s)}px * var(--chart-text))` }}>
              {v.planets[id].short}
              {deg && <tspan className="chart-deg" style={{ fontSize: `calc(${Math.max(7.6, 9.2 * s)}px * var(--chart-text))` }} dx={-0.8}> {deg}</tspan>}
            </text>
            {retro && <Flag x={r * 0.9} y={-6.6 * s - r * 0.74} text={t('chart.retroFlag')} />}
            {combust && <Flag x={-r * 0.9} y={-6.6 * s - r * 0.74} text={t('chart.combustFlag')} hot />}
          </g>
        );
      })}
    </>
  );
}

/** A small round mark on a planet's shoulder. */
const Flag = ({ x, y, text, hot }: { x: number; y: number; text: string; hot?: boolean }) => (
  <g className={`chart-flag${hot ? ' is-hot' : ''}`} transform={`translate(${x} ${y})`}>
    <circle r={5.2} />
    <text y={2.7} textAnchor="middle"> {text}</text>
  </g>
);
