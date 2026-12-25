import type { Chart, PlanetId } from '../types/chart';
import type { Selection } from '../types/ui';
import { NAK_SPAN, NAKSHATRAS, PLANET_BY_ID, SIGNS } from '../data/constants';
import { ART, grahaArt } from '../data/art';
import { houseOf } from '../lib/astro';
import { spread } from '../lib/chartLayout';
import { useI18n } from '../i18n';
import { GlyphPaths } from './Glyph';

export type WheelMode = 'art' | 'diagram';

interface Props {
  chart: Chart;
  selection: Selection | null;
  mode: WheelMode;
  onSelect: (s: Selection) => void;
  onHoverPlanet: (id: PlanetId | null) => void;
}

/** Longitude runs counter-clockwise; `turn` is the longitude at 3 o'clock (0° sidereal Aries on the diagram). */
const polarAt = (turn: number) => (deg: number, r: number): [number, number] => {
  const a = ((deg - turn) * Math.PI) / 180;
  return [200 + r * Math.cos(a), 200 - r * Math.sin(a)];
};

function arc(polar: ReturnType<typeof polarAt>, d0: number, d1: number, r0: number, r1: number) {
  const [x0, y0] = polar(d0, r1);
  const [x1, y1] = polar(d1, r1);
  const [x2, y2] = polar(d1, r0);
  const [x3, y3] = polar(d0, r0);
  const large = d1 - d0 > 180 ? 1 : 0;
  return `M${x0},${y0} A${r1},${r1} 0 ${large} 0 ${x1},${y1} L${x2},${y2} A${r0},${r0} 0 ${large} 1 ${x3},${y3} Z`;
}

/** Rings in SVG units. The golden wheel follows the painted plate's radii (rim = 10 units), with the planets around it. */
function rings(mode: WheelMode) {
  if (mode === 'diagram') return { rim: 190, signIn: 160, signOut: 190, nakIn: 118, nakOut: 160, planet: 95 };
  const rim = 157;
  const k = rim / ART.radii.rim;
  const r = ART.radii;
  return { rim, signIn: r.rashiInner * k, signOut: r.rashiOuter * k, nakIn: r.nakshatraInner * k, nakOut: r.nakshatraOuter * k, planet: 180 };
}

export function NakshatraWheel({ chart, selection, mode, onSelect, onHoverPlanet }: Props) {
  const { t, v } = useI18n();
  const R = rings(mode);
  const art = mode === 'art';

  // the golden wheel is turned so the ascendant sits at the left, on the horizon
  const turn = art ? chart.ascendant.longitude - 180 : 0;
  const polar = polarAt(turn);

  // on the wheel, neighbours make room for each other around the rim; on the diagram they step inward
  const around = spread(chart.planets.map((p) => p.longitude), 10.8);
  const radius: Record<string, number> = {};
  let prev = -99, lane = 0;
  for (const p of [...chart.planets].sort((a, b) => a.longitude - b.longitude)) {
    lane = p.longitude - prev < 10 ? Math.min(lane + 1, 3) : 0;
    radius[p.id] = R.planet - lane * 20;
    prev = p.longitude;
  }

  const plate = (20.4 / 20) * R.rim * 2;

  return (
    <svg viewBox="0 0 400 400" className={`wheel-svg wheel-${mode}`} role="img" aria-label={t('wheel.label')}>
      <defs>
        <radialGradient id="wheelGlow">
          <stop offset="0" stopColor="var(--accent)" stopOpacity="0.18" />
          <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
        </radialGradient>
      </defs>

      {art ? (
        <g transform={`rotate(${turn} 200 200)`}>
          <image className="wheel-plate" href={ART.wheelDisc} x={200 - plate / 2} y={200 - plate / 2} width={plate} height={plate} preserveAspectRatio="xMidYMid meet" />
        </g>
      ) : (
        <>
          <circle cx={200} cy={200} r={R.rim} className="wheel-ring" />
          <circle cx={200} cy={200} r={R.nakIn - 4} fill="url(#wheelGlow)" />
        </>
      )}

      {SIGNS.map((s, i) => {
        const [tx, ty] = polar(i * 30 + 15, (R.signIn + R.signOut) / 2);
        const house = houseOf(s.num, chart.ascendant.sign);
        const sel = selection?.kind === 'house' && selection.num === house;
        return (
          <g key={s.num} className="wheel-sign-g" onClick={() => onSelect({ kind: 'house', num: house })}>
            <path d={arc(polar, i * 30, i * 30 + 30, R.signIn, R.signOut)}
              className={art ? `wheel-hit${sel ? ' is-selected' : ''}` : `wheel-sign el-${s.element.toLowerCase()}${sel ? ' is-selected' : ''}`} />
            {!art && <g className="wheel-glyph" transform={`translate(${tx - 9} ${ty - 9}) scale(0.18)`}><GlyphPaths sign={s.num} /></g>}
            <title>{t('wheel.signHouse', { sign: v.signs[s.num - 1], house })}</title>
          </g>
        );
      })}

      {NAKSHATRAS.map((n, i) => {
        const d0 = i * NAK_SPAN;
        const [tx, ty] = polar(d0 + NAK_SPAN / 2, (R.signOut + R.nakIn) / 2);
        const sel = selection?.kind === 'nakshatra' && selection.num === n.num;
        const hasPlanet = chart.planets.some((p) => p.nakshatra === n.num) || chart.ascendant.nakshatra === n.num;
        return (
          <g key={n.num} className="wheel-nak-g" onClick={() => onSelect({ kind: 'nakshatra', num: n.num })}>
            <path d={arc(polar, d0, d0 + NAK_SPAN, art ? R.nakIn : R.nakIn, art ? R.nakOut : R.signIn)}
              className={art ? `wheel-hit${sel ? ' is-selected' : ''}${hasPlanet ? ' is-occupied' : ''}` : `wheel-nak${sel ? ' is-selected' : ''}${hasPlanet ? ' is-occupied' : ''}`} />
            {!art && <text x={tx} y={ty + 4} textAnchor="middle" className="wheel-naknum">{n.num}</text>}
            <title>{v.nakshatras[n.num - 1]}</title>
          </g>
        );
      })}

      {(() => {
        const lon = chart.ascendant.longitude;
        const [x, y] = polar(lon, R.rim + 2);
        const [x2, y2] = polar(lon, art ? R.signIn : R.planet + 14);
        const [lx, ly] = polar(lon, art ? R.rim - 4 : R.rim - 8);
        return (
          <g className="wheel-asc" onClick={() => onSelect({ kind: 'asc' })}>
            <line x1={x} y1={y} x2={x2} y2={y2} />
            <circle cx={lx} cy={ly} r={12} />
            <text x={lx} y={ly} dy={3.5} textAnchor="middle">{t('chart.asc')}</text>
            <title>{t('wheel.ascendant')}</title>
          </g>
        );
      })()}

      {chart.planets.map((p, i) => {
        const info = PLANET_BY_ID[p.id];
        const [x, y] = art ? polar(around[i], R.planet) : polar(p.longitude, radius[p.id]);
        const [lx, ly] = polar(p.longitude, art ? R.rim * 0.985 : R.nakIn - 2);
        const [mx, my] = polar(p.longitude, R.rim * 1.035);
        const sel = selection?.kind === 'planet' && selection.id === p.id;
        const r = sel ? 16.4 : 15;
        return (
          <g key={p.id} className={`wheel-planet${sel ? ' is-selected' : ''}`} style={{ '--i': i } as React.CSSProperties}
            onMouseEnter={() => onHoverPlanet(p.id)} onMouseLeave={() => onHoverPlanet(null)}
            onClick={() => onSelect({ kind: 'planet', id: p.id })}>
            {art ? (
              <>
                <path className="wheel-tie" d={`M${lx},${ly} L${mx},${my} L${x},${y}`} />
                <circle cx={x} cy={y} r={r + 1.2} />
                <image href={grahaArt(p.id).orb} x={x - r} y={y - r} width={2 * r} height={2 * r} />
                <text className="chart-abbr" x={x} y={y + r + 3} textAnchor="middle">{v.planets[p.id].short}</text>
              </>
            ) : (
              <>
                <line x1={x} y1={y} x2={lx} y2={ly} stroke={info.color} strokeOpacity={0.5} />
                <circle cx={x} cy={y} r={sel ? 13 : 11} style={{ fill: 'var(--surface)', stroke: info.color, strokeWidth: sel ? 2.5 : 1.5 }} />
                <g transform={`translate(${x - 7.5} ${y - 7.5}) scale(0.15)`} color={info.color}><GlyphPaths planet={p.id} /></g>
              </>
            )}
            <title>{`${v.planets[p.id].name}${p.retrograde && p.id !== 'rahu' && p.id !== 'ketu' ? t('chart.retrogradeSuffix') : ''}`}</title>
          </g>
        );
      })}

      {!art && (
        <>
          <circle cx={200} cy={200} r={30} className="wheel-core" />
          <text x={200} y={204} textAnchor="middle" className="wheel-core-text">ॐ</text>
        </>
      )}
    </svg>
  );
}
