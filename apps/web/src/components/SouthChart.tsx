import { Fragment } from 'react';
import { houseOf, occupantsByHouse } from '../lib/astro';
import { SOUTH_CELL, southSpots, type Pt } from '../lib/chartLayout';
import { useI18n } from '../i18n';
import { AscMark, aspectTargets, focusPlanet, Frame, Gaze, houseLabel, PlanetMarks, Plate, SignMark, U, units, useChartNav, type ChartViewProps } from './chartShared';

const C = U / 4;
const middle = (sign: number): Pt => { const [c, r] = SOUTH_CELL[sign]; return [(c + 0.5) / 4, (r + 0.5) / 4]; };
const LINES = `M${C} 0 V${U} M${3 * C} 0 V${U} M0 ${C} H${U} M0 ${3 * C} H${U} M${2 * C} 0 V${C} M${2 * C} ${3 * C} V${U} M0 ${2 * C} H${C} M${3 * C} ${2 * C} H${U}`;

export function SouthChart(props: ChartViewProps) {
  const { varga, selection, hoverPlanet, onSelect, chart, overlay } = props;
  const occ = occupantsByHouse(varga);
  const focus = focusPlanet(selection, hoverPlanet);
  const targets = aspectTargets(varga, focus);
  const { t, v } = useI18n();
  // the cells are fixed by sign, so arrow keys work on house numbers through each house's sign cell
  const signs = Array.from({ length: 12 }, (_, i) => i + 1);
  const house = (sign: number) => houseOf(sign, varga.ascSign);
  const nav = useChartNav(Object.fromEntries(signs.map((s) => [house(s), units(middle(s))])), selection, onSelect);
  const names = { sign: (n: number) => v.signs[n - 1], planet: (id: keyof typeof v.planets) => v.planets[id].name, lagna: t('summary.lagna'), empty: '—', house: t('table.house') };
  const spots = (sign: number) => southSpots(sign, occ[house(sign)].length + (overlay?.houses[house(sign)]?.length ?? 0));
  const home = focus && varga.planets[focus].sign;
  const [ax, ay] = SOUTH_CELL[varga.ascSign].map((n) => n * C);

  return (
    <svg viewBox={`-6 -6 ${U + 12} ${U + 12}`} className="chart-svg" role="group"
      aria-label={`${t('chart.south')}, ${varga.id} ${v.vargas[varga.id]}. Arrow keys move between houses, Enter opens one, Tab reaches its planets.`}>
      <Plate />
      {[true, false].map((dark) => (
        <path key={String(dark)} className={`chart-lines${dark ? '' : ' is-light'}`} pointerEvents="none" aria-hidden d={`${LINES} M${ax} ${ay + 28} L${ax + 28} ${ay}`} />
      ))}
      <g pointerEvents="none" aria-hidden>
        <text x={U / 2} y={190} textAnchor="middle" className="chart-center-title">{varga.id} · {v.vargas[varga.id]}</text>
        <text x={U / 2} y={211} textAnchor="middle" className="chart-center-sub">{chart.input.name || t('chart.birthChart')}</text>
        <text x={U / 2} y={228} textAnchor="middle" className="chart-center-sub">{chart.input.date} · {chart.input.time}</text>
      </g>
      {home && <Gaze from={spots(home).at[occ[house(home)].indexOf(focus)]} to={signs.filter((s) => targets.includes(house(s))).map(middle)} />}
      {signs.map((sign) => {
        const h = house(sign);
        const [col, row] = SOUTH_CELL[sign];
        const [x, y] = [col * C, row * C];
        const selected = selection?.kind === 'house' && selection.num === h;
        return (
          <g key={sign} className="chart-house" onClick={() => onSelect({ kind: 'house', num: h })}
            {...nav.houseProps(h, houseLabel(h, varga, names, overlay && { label: overlay.label, ids: overlay.houses[h] ?? [] }))}>
            <rect x={x} y={y} width={C} height={C}
              className={`house-poly${selected ? ' is-selected' : ''}${targets.includes(h) ? ' is-aspected' : ''}${h === 1 ? ' is-lagna' : ''}`} />
          </g>
        );
      })}
      {signs.map((sign) => {
        const h = house(sign);
        const [col, row] = SOUTH_CELL[sign];
        return (
          <Fragment key={sign}>
            <SignMark at={[(col + 0.89) / 4, (row + 0.11) / 4]} sign={sign} number={false} />
            {h === 1 ? <AscMark {...props} x={ax + 53} y={ay + 15} focusable={nav.current === h} />
              : <text x={col * C + 8} y={row * C + 15} className="chart-housenum" aria-hidden>{h}</text>}
            <PlanetMarks {...props} ids={occ[h]} extra={overlay?.houses[h]} spots={spots(sign)} focusable={nav.current === h} />
          </Fragment>
        );
      })}
      <Frame />
    </svg>
  );
}
