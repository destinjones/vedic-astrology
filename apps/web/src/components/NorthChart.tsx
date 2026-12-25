import { Fragment } from 'react';
import { useI18n } from '../i18n';
import { addSigns, occupantsByHouse } from '../lib/astro';
import { northCorner, northMiddle, northShape, northSpots, type Pt } from '../lib/chartLayout';
import { AscMark, aspectTargets, focusPlanet, Frame, Gaze, houseLabel, PlanetMarks, Plate, SignMark, U, units, useChartNav, type ChartViewProps } from './chartShared';

const HOUSES = Array.from({ length: 12 }, (_, i) => i + 1);

/** Centre of each house, for moving between houses with the arrow keys. */
const CENTERS: Record<number, Pt> = Object.fromEntries(HOUSES.map((h) => [h, units(northMiddle(h))]));

export function NorthChart(props: ChartViewProps) {
  const { varga, selection, hoverPlanet, onSelect, overlay } = props;
  const { t, v } = useI18n();
  const occ = occupantsByHouse(varga);
  const focus = focusPlanet(selection, hoverPlanet);
  const targets = aspectTargets(varga, focus);
  const nav = useChartNav(CENTERS, selection, onSelect);
  const names = { sign: (n: number) => v.signs[n - 1], planet: (id: keyof typeof v.planets) => v.planets[id].name, lagna: t('summary.lagna'), empty: '—', house: t('table.house') };
  const spots = (house: number) => northSpots(house, occ[house].length + (overlay?.houses[house]?.length ?? 0));
  const home = focus && varga.planets[focus].house;

  return (
    <svg viewBox={`-6 -6 ${U + 12} ${U + 12}`} className="chart-svg" role="group"
      aria-label={`${t('chart.north')}, ${varga.id} ${v.vargas[varga.id]}. Arrow keys move between houses, Enter opens one, Tab reaches its planets.`}>
      <Plate />
      {[true, false].map((dark) => (
        <path key={String(dark)} className={`chart-lines${dark ? '' : ' is-light'}`} pointerEvents="none" aria-hidden d={`M0 0 L${U} ${U} M${U} 0 L0 ${U} M${U / 2} 0 L${U} ${U / 2} L${U / 2} ${U} L0 ${U / 2} Z`} />
      ))}
      {home && <Gaze from={spots(home).at[occ[home].indexOf(focus)]} to={targets.map(northMiddle)} />}
      {HOUSES.map((house) => {
        const selected = selection?.kind === 'house' && selection.num === house;
        return (
          <g key={house} className="chart-house" onClick={() => onSelect({ kind: 'house', num: house })}
            {...nav.houseProps(house, houseLabel(house, varga, names, overlay && { label: overlay.label, ids: overlay.houses[house] ?? [] }))}>
            <polygon
              points={northShape(house).map((p) => units(p).join(',')).join(' ')}
              className={`house-poly${selected ? ' is-selected' : ''}${targets.includes(house) ? ' is-aspected' : ''}${house === 1 ? ' is-lagna' : ''}`}
            />
          </g>
        );
      })}
      {HOUSES.map((house) => (
        <Fragment key={house}>
          <SignMark at={northCorner(house)} sign={addSigns(varga.ascSign, house - 1)} />
          {house === 1 && <AscMark {...props} x={U / 2} y={29} focusable={nav.current === house} />}
          <PlanetMarks {...props} ids={occ[house]} extra={overlay?.houses[house]} spots={spots(house)} focusable={nav.current === house} />
        </Fragment>
      ))}
      <Frame />
    </svg>
  );
}
