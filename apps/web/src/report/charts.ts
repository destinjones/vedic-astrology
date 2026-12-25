import type { Chart, PlanetId, VargaChart } from '../types/chart';
import { PLANET_BY_ID, signInfo } from '../data/constants';
import { ART } from '../data/art';
import type { ReportDoc } from './doc';
import type { Img } from './assets';
import { dms } from './format';
import { C, CONTENT_W, F, heat, heatSteps, MARGIN, PAGE } from './theme';

type Pt = [number, number];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const PLANET_IDS: PlanetId[] = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'rahu', 'ketu'];
const DAY = 86_400_000;
const YEAR = 365.25 * DAY;

// ------------------------------------------------------------------ birth charts

const occupants = (v: VargaChart) => {
  const m: Record<number, PlanetId[]> = {};
  for (let h = 1; h <= 12; h++) m[h] = [];
  (Object.keys(v.planets) as PlanetId[]).forEach((id) => m[v.planets[id].house].push(id));
  return m;
};

/** The room one planet takes on a chart, as a share of the chart's side. */
const ITEM = { w: 0.088, h: 0.097, gap: 0.005 };

interface Layout { at: Pt[]; scale: number }

/** Rows of planets inside a diamond house, whose corners lie a quarter of the side from its middle. */
function inDiamond(n: number): Layout {
  for (let s = 1; ; s -= 0.04) {
    const w = ITEM.w * s;
    const h = ITEM.h * s;
    const rows = n <= 3 ? [n] : n === 4 ? [2, 2] : n <= 6 ? [Math.floor(n / 2), Math.ceil(n / 2)] : [Math.floor((n - 1) / 3), 0, Math.floor(n / 3)];
    if (rows.length === 3) rows[1] = n - rows[0] - rows[2];
    const fits = rows.every((k, r) => k * (w + ITEM.gap) <= 0.5 - 2 * (Math.abs(r - (rows.length - 1) / 2) + 0.5) * h);
    if (!fits && s > 0.4) continue;
    return { scale: s, at: rows.flatMap((k, r) => Array.from({ length: k }, (_, i): Pt => [(i - (k - 1) / 2) * (w + ITEM.gap), (r - (rows.length - 1) / 2) * h])) };
  }
}

/** Rows of planets inside a triangular house, measured along its outer edge and in from it. */
function inTriangle(n: number, upright: boolean): Layout {
  const edge = 0.016;
  const deepest = 0.25 - 0.062;
  for (let s = 1; ; s -= 0.04) {
    const along = (upright ? ITEM.h : ITEM.w) * s;
    const deep = (upright ? ITEM.w : ITEM.h) * s;
    const caps: number[] = [];
    for (let k = 1; edge + k * deep <= deepest; k++) caps.push(Math.max(0, Math.floor((0.5 - 2 * (edge + k * deep) + ITEM.gap) / (along + ITEM.gap))));
    if (caps.reduce((a, b) => a + b, 0) < n && s > 0.36) continue;
    const rows: number[] = [];
    let left = n;
    caps.forEach((cap, k) => {
      const later = caps.slice(k + 1).reduce((a, b) => a + b, 0);
      const take = Math.min(cap, left, Math.max(left - later, Math.ceil(left * 0.6)));
      if (take > 0) rows.push(take);
      left -= Math.max(0, take);
    });
    // settle toward the middle of the house as far as the widest row allows
    const slack = Math.min((deepest - edge - rows.length * deep) * 0.6, ...rows.map((k, r) => (0.5 - k * (along + ITEM.gap)) / 2 - (edge + (r + 1) * deep)));
    const shift = Math.max(0, slack);
    return { scale: s, at: rows.flatMap((k, r) => Array.from({ length: k }, (_, i): Pt => [(i - (k - 1) / 2) * (along + ITEM.gap), edge + shift + (r + 0.5) * deep])) };
  }
}

/** One planet: its picture, its short name, and small marks for retrograde and combust. */
function planetMark(doc: ReportDoc, chart: Chart, v: VargaChart, id: PlanetId, cx: number, cy: number, S: number, degrees: boolean) {
  const p = chart.planets.find((x) => x.id === id)!;
  const r = S * 0.0335;
  const fs = S * 0.0262;
  const oy = cy - S * 0.0155;
  doc.orb(id, cx, oy, r, { rim: C.goldLight });
  const text = degrees ? `${PLANET_BY_ID[id].abbr} ${Math.floor(p.degreeInSign)}°` : PLANET_BY_ID[id].abbr;
  doc.line(text, cx, oy + r + S * 0.006, { font: F.sansBold, size: fs, color: '#FFFFFF', align: 'center' });
  const badge = (t: string, side: number, color: string) => {
    const br = Math.max(2.5, S * 0.0125);
    const bx = cx + side * r * 0.86;
    const by = oy - r * 0.74;
    doc.fill(color).pdf.circle(bx, by, br, 'F');
    doc.line(t, bx, by - br * 0.72, { font: F.sansBold, size: br * 1.5, color: C.night, align: 'center' });
  };
  if (p.retrograde && id !== 'rahu' && id !== 'ketu') badge('R', 1, C.goldLight);
  if (v.id === 'D1' && p.combust) badge('C', -1, '#FFB08E');
}

/** The jewelled plate and gold frame both chart styles are set in. */
function setting(doc: ReportDoc, x: number, y: number, S: number) {
  doc.fill('#3A2A10');
  for (let i = 1; i <= 4; i++) { doc.opacity(0.05); doc.pdf.roundedRect(x - i * 0.7, y - i * 0.2, S + i * 1.4, S + i * 1.5, 2 + i, 2 + i, 'F'); }
  doc.opacity(1);
  if (doc.art.plate) doc.cover(doc.art.plate, x, y, S, S);
  else doc.fill(C.night).pdf.rect(x, y, S, S, 'F');
}

function frame(doc: ReportDoc, x: number, y: number, S: number) {
  const o = Math.max(1.3, S * 0.0065);
  doc.stroke(C.goldMid, o).pdf.rect(x, y, S, S, 'S');
  doc.stroke('#F3DCA2', o * 0.32).pdf.rect(x, y, S, S, 'S');
  for (const [a, b] of [[x, y], [x + S, y], [x, y + S], [x + S, y + S]]) {
    doc.diamond(a, b, o * 2.6, C.goldMid);
    doc.diamond(a, b, o * 1.3, '#F8E8BE');
  }
}

export interface ChartOpts { degrees?: boolean; title?: string; centre?: string[] }

/** North Indian diamond chart. Houses are fixed; the lagna is the top diamond. */
export function northChart(doc: ReportDoc, chart: Chart, v: VargaChart, x: number, y: number, S: number, o: ChartOpts = {}) {
  const { pdf } = doc;
  const at = (a: number, b: number): Pt => [x + a * S, y + b * S];
  setting(doc, x, y, S);
  // the house of the ascendant glows
  doc.fill(C.goldLight).opacity(0.16).polygon([at(0.5, 0), at(0.75, 0.25), at(0.5, 0.5), at(0.25, 0.25)], 'F');
  doc.opacity(1);
  const line = Math.max(0.55, S / 330);
  const lines = () => {
    pdf.line(x, y, x + S, y + S);
    pdf.line(x + S, y, x, y + S);
    doc.polygon([at(0.5, 0), at(1, 0.5), at(0.5, 1), at(0, 0.5)], 'S');
  };
  doc.stroke(C.goldMid, line * 1.7);
  lines();
  doc.stroke('#F3DCA2', line * 0.55);
  lines();
  frame(doc, x, y, S);

  // where each house sits: the diamonds by their middles, the triangles by the middle of their outer edge
  const houses: { mid: Pt; into?: Pt }[] = [
    { mid: [0.5, 0.25] }, { mid: [0.25, 0], into: [0, 1] }, { mid: [0, 0.25], into: [1, 0] },
    { mid: [0.25, 0.5] }, { mid: [0, 0.75], into: [1, 0] }, { mid: [0.25, 1], into: [0, -1] },
    { mid: [0.5, 0.75] }, { mid: [0.75, 1], into: [0, -1] }, { mid: [1, 0.75], into: [-1, 0] },
    { mid: [0.75, 0.5] }, { mid: [1, 0.25], into: [-1, 0] }, { mid: [0.75, 0], into: [0, 1] },
  ];
  const occ = occupants(v);
  houses.forEach(({ mid, into }, i) => {
    const sign = ((v.ascSign - 1 + i) % 12) + 1;
    // the sign's number and symbol, tucked into the corner nearest the middle of the chart
    const corner: Pt = into ? [mid[0] + into[0] * (0.25 - 0.047), mid[1] + into[1] * (0.25 - 0.047)]
      : [mid[0] + Math.sign(0.5 - mid[0]) * (0.25 - 0.062), mid[1] + Math.sign(0.5 - mid[1]) * (0.25 - 0.062)];
    const [sx, sy] = at(corner[0], corner[1]);
    const g = S * 0.026;
    doc.line(String(sign), sx - g * 0.18, sy - g * 0.44, { font: F.sansBold, size: g * 0.92, color: C.goldLight, align: 'right' });
    doc.glyph('signs', sign, sx + g * 0.62, sy, g, C.goldLight, C.night);

    const ids = occ[i + 1];
    if (!ids.length) return;
    const { at: spots, scale } = into ? inTriangle(ids.length, into[0] !== 0) : inDiamond(ids.length);
    ids.forEach((id, j) => {
      const [u, d] = spots[j];
      const spot: Pt = !into ? [mid[0] + u, mid[1] + d] : into[0] ? [mid[0] + into[0] * d, mid[1] + u] : [mid[0] + u, mid[1] + into[1] * d];
      const [px, py] = at(...spot);
      planetMark(doc, chart, v, id, px, py, S * scale, !!o.degrees);
    });
  });
  const [lx, ly] = at(0.5, 0.052);
  doc.line('ASC', lx, ly, { font: F.sansBold, size: S * 0.02, color: C.goldLight, charSpace: S * 0.002, align: 'center' });
  if (o.title) doc.line(o.title, x + S / 2, y + S + 8, { font: F.serifBold, size: Math.max(9.5, S / 18), color: C.ink, align: 'center' });
}

/** The twelve houses of the North Indian chart as corner points, and a good spot for a small picture in each. */
const HOUSE_SHAPE: { at: Pt[]; mid: Pt; no: Pt }[] = [
  { at: [[0.5, 0], [0.75, 0.25], [0.5, 0.5], [0.25, 0.25]], mid: [0.5, 0.25], no: [0.5, 0.08] },
  { at: [[0, 0], [0.5, 0], [0.25, 0.25]], mid: [0.25, 0.1], no: [0.08, 0.045] },
  { at: [[0, 0], [0.25, 0.25], [0, 0.5]], mid: [0.1, 0.25], no: [0.045, 0.1] },
  { at: [[0, 0.5], [0.25, 0.25], [0.5, 0.5], [0.25, 0.75]], mid: [0.25, 0.5], no: [0.07, 0.5] },
  { at: [[0, 0.5], [0.25, 0.75], [0, 1]], mid: [0.1, 0.75], no: [0.045, 0.9] },
  { at: [[0, 1], [0.25, 0.75], [0.5, 1]], mid: [0.25, 0.9], no: [0.08, 0.955] },
  { at: [[0.5, 1], [0.25, 0.75], [0.5, 0.5], [0.75, 0.75]], mid: [0.5, 0.75], no: [0.5, 0.92] },
  { at: [[0.5, 1], [0.75, 0.75], [1, 1]], mid: [0.75, 0.9], no: [0.92, 0.955] },
  { at: [[1, 1], [0.75, 0.75], [1, 0.5]], mid: [0.9, 0.75], no: [0.955, 0.9] },
  { at: [[1, 0.5], [0.75, 0.75], [0.5, 0.5], [0.75, 0.25]], mid: [0.75, 0.5], no: [0.93, 0.5] },
  { at: [[1, 0.5], [0.75, 0.25], [1, 0]], mid: [0.9, 0.25], no: [0.955, 0.1] },
  { at: [[0.5, 0], [1, 0], [0.75, 0.25]], mid: [0.75, 0.1], no: [0.92, 0.045] },
];

/** One planet on the birth chart, with a ray of light to each house it looks at. The numbers are houses. */
export function gazeChart(doc: ReportDoc, id: PlanetId, house: number, gaze: number[], x: number, y: number, S: number) {
  const at = ([a, b]: Pt): Pt => [x + a * S, y + b * S];
  setting(doc, x, y, S);
  doc.fill(C.goldLight).opacity(0.2);
  gaze.forEach((h) => doc.polygon(HOUSE_SHAPE[h - 1].at.map(at), 'F'));
  doc.opacity(1);
  const line = Math.max(0.5, S / 330);
  doc.stroke(C.goldMid, line * 1.3);
  HOUSE_SHAPE.forEach((h) => doc.polygon(h.at.map(at), 'S'));
  frame(doc, x, y, S);
  HOUSE_SHAPE.forEach((h, i) => {
    const [nx, ny] = at(h.no);
    const on = i + 1 === house || gaze.includes(i + 1);
    doc.line(String(i + 1), nx, ny - S * 0.018, { font: on ? F.sansBold : F.sans, size: S * (on ? 0.04 : 0.032), color: on ? '#FFFFFF' : '#A9A6C8', align: 'center' });
  });
  const from = at(HOUSE_SHAPE[house - 1].mid);
  for (const h of gaze) {
    const to = at(HOUSE_SHAPE[h - 1].mid);
    for (const [w, a] of [[7, 0.1], [4, 0.2], [1.5, 1]]) {
      doc.opacity(a).stroke('#FFDF9A', (w * S) / 200);
      doc.pdf.setLineCap('round');
      doc.pdf.line(...from, ...to);
    }
    doc.pdf.setLineCap('butt');
    doc.halo(...to, 2, S * 0.05, '#FFDF9A', 0.06);
    doc.fill('#FFF3D0').pdf.circle(...to, S * 0.013, 'F');
  }
  doc.halo(...from, S * 0.05, S * 0.1, '#FFC766', 0.05);
  doc.orb(id, ...from, S * 0.064, { rim: C.goldLight });
}

/** South Indian chart: signs are fixed, Pisces top-left, running clockwise. */
export function southChart(doc: ReportDoc, chart: Chart, v: VargaChart, x: number, y: number, S: number, o: ChartOpts = {}) {
  const { pdf } = doc;
  const c = S / 4;
  const cell: Record<number, Pt> = {
    12: [0, 0], 1: [1, 0], 2: [2, 0], 3: [3, 0], 4: [3, 1], 5: [3, 2],
    6: [3, 3], 7: [2, 3], 8: [1, 3], 9: [0, 3], 10: [0, 2], 11: [0, 1],
  };
  setting(doc, x, y, S);
  const [ax, ay] = cell[v.ascSign];
  doc.fill(C.goldLight).opacity(0.18).pdf.rect(x + ax * c, y + ay * c, c, c, 'F');
  doc.opacity(1);
  const lw = Math.max(0.55, S / 330);
  const lines = () => {
    for (const i of [1, 2, 3]) {
      if (i === 2) {
        pdf.line(x, y + 2 * c, x + c, y + 2 * c);
        pdf.line(x + 3 * c, y + 2 * c, x + S, y + 2 * c);
        pdf.line(x + 2 * c, y, x + 2 * c, y + c);
        pdf.line(x + 2 * c, y + 3 * c, x + 2 * c, y + S);
      } else {
        pdf.line(x, y + i * c, x + S, y + i * c);
        pdf.line(x + i * c, y, x + i * c, y + S);
      }
    }
    // lagna mark: a diagonal across the corner of its cell
    pdf.line(x + ax * c, y + (ay + 0.3) * c, x + (ax + 0.3) * c, y + ay * c);
  };
  doc.stroke(C.goldMid, lw * 1.7);
  lines();
  doc.stroke('#F3DCA2', lw * 0.55);
  lines();
  frame(doc, x, y, S);
  const occ = occupants(v);
  for (let sign = 1; sign <= 12; sign++) {
    const [cx, cy] = cell[sign];
    const g = S * 0.03;
    doc.glyph('signs', sign, x + (cx + 1) * c - g * 0.95, y + cy * c + g * 0.95, g, C.goldLight, C.night);
    const ids = occ[((sign - v.ascSign + 12) % 12) + 1];
    const n = ids.length;
    if (!n) continue;
    const [scale, per] = n <= 4 ? [1, 2] : n <= 6 ? [0.82, 3] : [0.62, 4];
    const rows = Math.ceil(n / per);
    ids.forEach((id, j) => {
      const row = Math.floor(j / per);
      const inRow = Math.min(per, n - row * per);
      const px = x + (cx + 0.5) * c + ((j % per) - (inRow - 1) / 2) * (ITEM.w * scale + 0.008) * S;
      const py = y + (cy + 0.57) * c + (row - (rows - 1) / 2) * ITEM.h * scale * S;
      planetMark(doc, chart, v, id, px, py, S * scale, !!o.degrees);
    });
  }
  const centre = o.centre ?? [];
  const fs = S * 0.034;
  centre.forEach((t, i) => {
    const size = i === 0 ? fs * 1.9 : fs;
    const fit = Math.min(size, (size * (S * 0.44)) / Math.max(1, doc.width(t, i === 0 ? F.serifBold : F.sans, size)));
    doc.line(t, x + S / 2, y + S / 2 + (i - (centre.length - 1) / 2) * fs * 1.75 - fit * 0.6, { font: i === 0 ? F.serifBold : F.sans, size: fit, color: i === 0 ? '#FFFFFF' : C.starlight, align: 'center' });
  });
  if (o.title) doc.line(o.title, x + S / 2, y + S + 8, { font: F.serifBold, size: Math.max(9.5, S / 18), color: C.ink, align: 'center' });
}

// ------------------------------------------------------------------ the wheel

/** Longitudes nudged apart until every planet has room on the track, each as near its true place as it can be. */
export function spread(lons: number[], apart: number): number[] {
  const at = lons.map((lon, i) => ({ i, lon, pos: lon })).sort((a, b) => a.lon - b.lon);
  const n = at.length;
  for (let pass = 0; pass < 200; pass++) {
    let moved = false;
    for (let k = 0; k < n && n > 1; k++) {
      const a = at[k];
      const b = at[(k + 1) % n];
      const gap = b.pos + (k === n - 1 ? 360 : 0) - a.pos;
      if (gap < apart - 0.01) { const push = (apart - gap) / 2; a.pos -= push; b.pos += push; moved = true; }
    }
    if (!moved) break;
  }
  return at.sort((a, b) => a.i - b.i).map((p) => p.pos);
}

/**
 * The gold wheel (already turned so the ascendant is at 9 o'clock) with every planet on its track.
 * `R` is the radius of the rim. A gold tick marks each planet's exact degree, even where neighbours had to make room.
 */
export function wheelWithPlanets(doc: ReportDoc, chart: Chart, wheel: Img, cx: number, cy: number, R: number) {
  const unit = R / 10;
  const r = ART.radii;
  const asc = chart.ascendant.longitude;
  const pos = (lon: number, rad: number): Pt => {
    const a = ((lon - asc + 180) * Math.PI) / 180;
    return [cx + rad * unit * Math.cos(a), cy - rad * unit * Math.sin(a)];
  };
  doc.round(wheel, cx, cy, R * 0.997, 0.9774);
  const track = (r.grahaTrackInner + r.grahaTrackOuter) / 2;
  const places = spread(chart.planets.map((p) => p.longitude), 14.2);
  chart.planets.forEach((p, i) => {
    const [px, py] = pos(places[i], track);
    const [ax, ay] = pos(p.longitude, r.rashiInner - 0.06);
    const [bx, by] = pos(p.longitude, r.rashiInner + 0.42);
    doc.stroke('#FFF0C4', Math.max(0.7, unit * 0.075)).pdf.line(ax, ay, bx, by);
    if (Math.abs(places[i] - p.longitude) > 1.5) doc.stroke('#FFF0C4', 0.4).pdf.line(px, py, ax, ay);
  });
  chart.planets.forEach((p, i) => doc.orb(p.id, ...pos(places[i], track), unit * 0.41, { rim: C.goldLight }));
  // the ascendant: a gold pointer on the rim
  const tip = pos(asc, 9.86);
  const w = unit * 0.34;
  doc.fill('#FFF3CF').stroke(C.gold, 0.6).polygon([tip, [tip[0] - unit * 0.86, tip[1] - w], [tip[0] - unit * 0.86, tip[1] + w]], 'FD');
}

/** Every planet with its place, in a grid, for a dark page. */
export function skyKey(doc: ReportDoc, chart: Chart, x: number, y: number, w: number, per = 3) {
  const gap = 10;
  const cw = (w - gap * (per - 1)) / per;
  const rh = 40;
  PLANET_IDS.forEach((id, i) => {
    const p = chart.planets.find((q) => q.id === id)!;
    const px = x + (i % per) * (cw + gap);
    const py = y + Math.floor(i / per) * rh;
    doc.orb(id, px + 14, py + 14, 13, { rim: C.goldLight });
    doc.line(PLANET_BY_ID[id].name, px + 34, py + 2, { font: F.serifBold, size: 13.5, color: '#FFFFFF' });
    doc.line(`${signInfo(p.sign).name} ${dms(p.degreeInSign)}${p.retrograde && id !== 'rahu' && id !== 'ketu' ? '  R' : ''}`, px + 34, py + 18, { font: F.sans, size: 7.8, color: C.starlight });
  });
  return Math.ceil(9 / per) * rh;
}

// ------------------------------------------------------------------ the Moon

/** The Moon as it looked: `elongation` is its distance from the Sun in degrees (0 new, 180 full). */
export function moonPhase(doc: ReportDoc, cx: number, cy: number, r: number, elongation: number, south = false) {
  const e = ((elongation % 360) + 360) % 360;
  doc.halo(cx, cy, r * 1.02, r * 1.5, '#C9D6FF', 0.02);
  doc.orb('moon', cx, cy, r, { rim: '#8E97C4' });
  const waxing = (e < 180) !== south;
  const k = Math.cos((e * Math.PI) / 180) * (e < 180 ? 1 : -1) * (south ? -1 : 1);
  const dark: Pt[] = [];
  const steps = 48;
  // down the dark limb, back up along the edge of the shadow
  for (let i = 0; i <= steps; i++) { const t = (i / steps) * Math.PI; dark.push([cx + (waxing ? -1 : 1) * r * Math.sin(t), cy - r * Math.cos(t)]); }
  for (let i = steps; i >= 0; i--) { const t = (i / steps) * Math.PI; dark.push([cx + k * r * Math.sin(t), cy - r * Math.cos(t)]); }
  doc.fill('#070A20').opacity(0.86).polygon(dark, 'F');
  doc.opacity(1);
  doc.stroke('#8E97C4', 0.5).pdf.circle(cx, cy, r, 'S');
}

// ------------------------------------------------------------------ timelines and scores

/** Seven steps from demanding to supportive, with a word at each end. */
export function heatLegend(doc: ReportDoc, cx: number, y: number, o: { left?: string; right?: string } = {}) {
  const steps = heatSteps();
  const s = 13;
  const x0 = cx - (steps.length * s) / 2;
  steps.forEach((c, i) => doc.fill(c).pdf.rect(x0 + i * s, y, s - 1.5, 6, 'F'));
  doc.line(o.left ?? 'Demanding', x0 - 7, y - 0.6, { font: F.sans, size: 7, color: C.muted, align: 'right' });
  doc.line(o.right ?? 'Supportive', x0 + steps.length * s + 6, y - 0.6, { font: F.sans, size: 7, color: C.muted });
}

/** A pin that says where today falls. */
function todayPin(doc: ReportDoc, x: number, top: number, bottom: number, label = 'TODAY') {
  doc.stroke(C.ink, 1.2).pdf.line(x, top, x, bottom);
  const w = doc.width(label, F.sansBold, 6) + label.length * 0.6 + 10;
  doc.fill(C.ink).pdf.roundedRect(x - w / 2, top - 11, w, 11, 5.5, 5.5, 'F');
  doc.line(label, x + 0.3, top - 8.6, { font: F.sansBold, size: 6, color: C.goldLight, charSpace: 0.6, align: 'center' });
}

export interface Period { from: number; to: number; lord: PlanetId; score: number }

/**
 * Planetary periods end to end: each lord's picture above its stretch of time, coloured by how
 * supportive it is, with years (and ages) below. Returns the height used.
 */
export function periodBand(doc: ReportDoc, spans: Period[], x: number, y: number, w: number, o: { today?: number; birth?: number; h?: number; dates?: (t: number) => string } = {}) {
  if (!spans.length) return 0;
  const h = o.h ?? 24;
  const t0 = Math.max(spans[0].from, o.birth ?? -Infinity);
  const t1 = spans[spans.length - 1].to;
  const X = (t: number) => x + ((Math.max(t0, t) - t0) / (t1 - t0)) * w;
  const by = y + 28;
  let edge = -Infinity;
  spans.forEach((s) => {
    const a = X(s.from);
    const b = X(s.to);
    const live = !!o.today && s.from <= o.today && o.today < s.to;
    doc.fill(heat(s.score)).pdf.roundedRect(a + 0.8, by, Math.max(1, b - a - 1.6), h, 3.5, 3.5, 'F');
    if (live) doc.stroke(C.ink, 1.3).pdf.roundedRect(a + 0.8, by, Math.max(1, b - a - 1.6), h, 3.5, 3.5, 'S');
    const mid = (a + b) / 2;
    const r = Math.min(10.5, (b - a) / 2 - 1.2);
    if (r >= 4) doc.orb(s.lord, mid, by - 14, r);
    const name = PLANET_BY_ID[s.lord].name;
    const fits = doc.width(name, F.sansBold, 6.8) < b - a - 4;
    const strong = Math.abs(s.score) >= 38;
    if (fits || b - a > 13) doc.line(fits ? name : PLANET_BY_ID[s.lord].abbr, mid, by + h / 2 - 3.6, { font: F.sansBold, size: 6.8, color: strong ? '#FFFFFF' : C.ink, align: 'center' });
    // the start of each stretch, where there is room for it
    const text = o.dates ? o.dates(Math.max(t0, s.from)) : String(new Date(Math.max(t0, s.from)).getUTCFullYear());
    if (a - edge > doc.width(text, F.sans, 6.8) + 6) {
      doc.line(text, a + 0.8, by + h + 5, { font: F.sans, size: 6.8, color: C.body });
      if (o.birth !== undefined) doc.line(`age ${Math.max(0, Math.floor((s.from - o.birth) / YEAR))}`, a + 0.8, by + h + 14, { font: F.sans, size: 6.2, color: C.muted });
      edge = a;
    }
  });
  if (o.today && o.today > t0 && o.today < t1) todayPin(doc, X(o.today), by - 28, by + h, 'YOU ARE HERE');
  return 28 + h + (o.birth !== undefined ? 24 : 16);
}

/** When one planet has the stage: its great period and its sub-periods on a line from birth to a hundred. Returns the height used. */
export function stageLine(doc: ReportDoc, id: PlanetId, spans: { from: number; to: number; great: boolean }[], birth: number, x: number, y: number, w: number, o: { today: number }) {
  const left = x + 34;
  const X = (t: number) => left + Math.max(0, Math.min(1, (t - birth) / (100 * YEAR))) * (w - 40);
  const cy = y + 21;
  doc.orb(id, x + 13, cy, 12.5);
  doc.fill(C.paperDeep).pdf.roundedRect(left, cy - 4, w - 40, 8, 4, 4, 'F');
  for (const great of [false, true]) {
    for (const s of spans.filter((p) => p.great === great && X(p.to) - X(p.from) > 0.4)) {
      const a = X(s.from);
      const b = Math.max(1.6, X(s.to) - a);
      const h = great ? 18 : 9;
      const r = Math.min(4, b / 2);
      doc.fill(great ? C.gold : C.goldLight).pdf.roundedRect(a, cy - h / 2, b, h, r, r, 'F');
    }
  }
  for (let age = 0; age <= 100; age += 10) doc.line(String(age), X(birth + age * YEAR), cy + 14, { font: F.sans, size: 7, color: C.muted, align: 'center' });
  const nx = X(o.today);
  doc.stroke(C.ink, 1.3).pdf.line(nx, cy - 13, nx, cy + 11);
  doc.diamond(nx, cy - 14, 3, C.ink);
  doc.line('now', nx + 5, cy - 19, { font: F.sansBold, size: 7, color: C.ink });
  return 46;
}

export interface SeriesPt { t: number; v: number }

/** Scores through time (-100 to 100): blue-green above the line, terracotta below. */
export function weatherChart(doc: ReportDoc, pts: SeriesPt[], x: number, y: number, w: number, h: number, o: { today?: number; bands?: { from: number; to: number; label: string }[]; /** Name the months rather than the years. */ months?: boolean } = {}) {
  const { pdf } = doc;
  if (pts.length < 2) return;
  const t0 = pts[0].t;
  const t1 = pts[pts.length - 1].t;
  const max = Math.max(40, ...pts.map((p) => Math.abs(p.v))) * 1.06;
  const X = (t: number) => x + ((t - t0) / (t1 - t0)) * w;
  const Y = (v: number) => y + h / 2 - (v / max) * (h / 2);
  doc.card(x - 8, y - 8, w + 16, h + 16);
  for (const b of o.bands ?? []) {
    const bx = X(Math.max(t0, b.from));
    const bw = X(Math.min(t1, b.to)) - bx;
    if (bw <= 2) continue;
    doc.fill('#F9F2E1').pdf.rect(bx, y - 7.5, bw, h + 15, 'F');
    if (bw > 40) doc.line(b.label, bx + 5, y - 3, { font: F.sans, size: 6.8, color: C.muted });
  }
  for (const v of [-max / 2, max / 2]) doc.stroke(C.rule, 0.4).pdf.line(x, Y(v), x + w, Y(v));
  const y0 = new Date(t0).getUTCFullYear();
  const y1 = new Date(t1).getUTCFullYear();
  if (o.months) {
    for (let d = new Date(t0); d.getTime() < t1 - 6e8; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) {
      const a = d.getTime();
      const b = Math.min(t1, Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
      if (a > t0) doc.stroke(C.rule, 0.4).pdf.line(X(a), y - 7.5, X(a), y + h + 7.5);
      doc.line(MONTHS[d.getUTCMonth()], (X(a) + X(b)) / 2, y + h + 13, { font: F.sansBold, size: 7.2, color: C.muted, align: 'center' });
    }
  } else for (let yr = y0; yr <= y1; yr++) {
    const a = Math.max(t0, Date.UTC(yr, 0, 1));
    const b = Math.min(t1, Date.UTC(yr + 1, 0, 1));
    if (yr > y0) doc.stroke(C.rule, 0.4).pdf.line(X(a), y - 7.5, X(a), y + h + 7.5);
    if (X(b) - X(a) > 30) doc.line(String(yr), (X(a) + X(b)) / 2, y + h + 13, { font: F.sansBold, size: 7.4, color: C.muted, align: 'center' });
  }
  // the curve, cut where it crosses the line, so each side can wear its own colour
  const runs: { up: boolean; at: Pt[] }[] = [];
  pts.forEach((p, i) => {
    const up = p.v >= 0;
    const last = runs[runs.length - 1];
    if (last && last.up === up) { last.at.push([X(p.t), Y(p.v)]); return; }
    const cut: Pt | null = last ? [X(pts[i - 1].t + ((p.t - pts[i - 1].t) * pts[i - 1].v) / (pts[i - 1].v - p.v)), Y(0)] : null;
    if (last && cut) last.at.push(cut);
    runs.push({ up, at: cut ? [cut, [X(p.t), Y(p.v)]] : [[X(p.t), Y(p.v)]] });
  });
  for (const r of runs) {
    if (r.at.length < 2) continue;
    doc.fill(r.up ? C.good : C.bad).opacity(0.24).polygon([[r.at[0][0], Y(0)], ...r.at, [r.at[r.at.length - 1][0], Y(0)]], 'F');
    doc.opacity(1);
    doc.stroke(r.up ? C.good : C.bad, 1.5);
    pdf.setLineJoin('round');
    for (let i = 1; i < r.at.length; i++) pdf.line(r.at[i - 1][0], r.at[i - 1][1], r.at[i][0], r.at[i][1]);
  }
  doc.stroke(C.faint, 0.6).pdf.line(x, Y(0), x + w, Y(0));
  // the two words go to the far side when today's pin stands where they would be
  const early = !!o.today && o.today > t0 && X(o.today) < x + 70;
  const words = { font: F.sans, size: 7, color: C.muted, align: early ? 'right' : undefined } as const;
  doc.line('Supportive', early ? x + w - 2 : x + 2, y + 1, words);
  doc.line('Demanding', early ? x + w - 2 : x + 2, y + h - 8, words);
  if (o.today && o.today > t0 && o.today < t1) todayPin(doc, X(o.today), y - 10, y + h + 7.5);
}

/** The same scores as a calendar: a row for each year, a square for each month. Returns the height used. */
export function monthGrid(doc: ReportDoc, pts: SeriesPt[], x: number, y: number, w: number, o: { today?: number } = {}) {
  const sums = new Map<string, [number, number]>();
  for (const p of pts) {
    const d = new Date(p.t);
    const k = `${d.getUTCFullYear()}-${d.getUTCMonth()}`;
    const s = sums.get(k) ?? [0, 0];
    sums.set(k, [s[0] + p.v, s[1] + 1]);
  }
  const years = [...new Set(pts.map((p) => new Date(p.t).getUTCFullYear()))];
  const left = 36;
  const cw = (w - left) / 12;
  const rh = 25;
  const now = o.today ? new Date(o.today) : null;
  MONTHS.forEach((m, i) => doc.line(m, x + left + (i + 0.5) * cw, y, { font: F.sans, size: 7, color: C.muted, align: 'center' }));
  years.forEach((yr, r) => {
    const top = y + 12 + r * rh;
    doc.line(String(yr), x, top + 6, { font: F.serifBold, size: 12.5, color: C.ink });
    for (let m = 0; m < 12; m++) {
      const s = sums.get(`${yr}-${m}`);
      const cx = x + left + m * cw;
      if (!s) { doc.stroke(C.rule, 0.5).pdf.roundedRect(cx + 1, top, cw - 2, rh - 3, 3, 3, 'S'); continue; }
      doc.fill(heat(s[0] / s[1])).pdf.roundedRect(cx + 1, top, cw - 2, rh - 3, 3, 3, 'F');
      if (now && now.getUTCFullYear() === yr && now.getUTCMonth() === m) doc.stroke(C.ink, 1.3).pdf.roundedRect(cx + 1, top, cw - 2, rh - 3, 3, 3, 'S');
    }
  });
  heatLegend(doc, x + w / 2, y + 12 + years.length * rh + 6);
  return 12 + years.length * rh + 22;
}

/** The head of a year: its name over the night sky, the planets running it, and its months as a strip of tones. */
export function yearHead(doc: ReportDoc, sky: Img, o: { title: string; kicker: string; lord: PlanetId; subs: PlanetId[]; months: { label: string; v: number | null }[] }) {
  const H = 196;
  const { pdf } = doc;
  doc.cover(sky, 0, 0, PAGE.w, H);
  doc.fill(C.goldMid).pdf.rect(-12, H, PAGE.w + 24, 2, 'F');
  // the planets running the year, the great period first
  const right = PAGE.w - MARGIN.right;
  const small = [...new Set(o.subs)].slice(0, 4);
  small.forEach((id, i) => doc.orb(id, right - 14 - i * 34, 92, 13, { rim: C.goldLight }));
  const x = right - 14 - small.length * 34 - 22;
  doc.halo(x, 88, 28, 52, '#FFC766', 0.014);
  doc.orb(o.lord, x, 88, 29, { rim: C.goldLight });
  doc.line(`${PLANET_BY_ID[o.lord].name} period`, x, 123, { font: F.serifItalic, size: 12, color: '#FFFFFF', align: 'center' });
  const size = Math.min(78, (78 * (x - 48 - MARGIN.left)) / doc.width(o.title, F.serifBold, 78));
  doc.line(o.kicker.toUpperCase(), MARGIN.left, 44, { font: F.sansBold, size: 7.4, color: C.goldLight, charSpace: 1.8 });
  doc.line(o.title, MARGIN.left - 2, 98 - size * 0.56, { font: F.serifBold, size, color: '#FFFFFF' });
  const cw = CONTENT_W / o.months.length;
  const top = 154;
  o.months.forEach(({ label, v }, i) => {
    const mx = MARGIN.left + i * cw;
    if (v === null) doc.stroke(C.nightLine, 0.7).pdf.roundedRect(mx + 1.2, top, cw - 2.4, 26, 3.5, 3.5, 'S');
    else doc.fill(heat(v)).pdf.roundedRect(mx + 1.2, top, cw - 2.4, 26, 3.5, 3.5, 'F');
    doc.line(label, mx + cw / 2, top + 8.4, { font: F.sansBold, size: 7.8, color: v === null ? C.starlight : Math.abs(v) >= 38 ? '#FFFFFF' : C.ink, align: 'center' });
  });
  if (o.months.some((m) => m.v !== null)) {
    const x0 = right - 138;
    const step = 11;
    doc.line('Demanding', x0 - 6, 30, { font: F.sans, size: 7, color: C.starlight, align: 'right' });
    heatSteps().forEach((c, i) => { doc.fill(c); pdf.rect(x0 + i * step, 31, step - 1.5, 5.4, 'F'); });
    doc.line('Supportive', x0 + 7 * step + 5, 30, { font: F.sans, size: 7, color: C.starlight });
  }
  doc.y = H + 26;
}

export interface YearLanes {
  from: number;
  to: number;
  /** The slow planets: which sign each is in, and how well it does there (as a score). */
  slow: { id: PlanetId; spans: { from: number; to: number; sign: number; score: number }[] }[];
  retro: { id: PlanetId; from: number; to: number }[];
  windows: { from: number; to: number; good: boolean }[];
}

/** One year from January to December: where the slow planets are, what turns back, and the strong stretches. Returns the height used. */
export function yearLanes(doc: ReportDoc, o: YearLanes, x: number, y: number, w: number) {
  const left = x + 72;
  const X = (t: number) => left + ((Math.min(o.to, Math.max(o.from, t)) - o.from) / (o.to - o.from)) * (x + w - left);
  const rows = o.slow.length * 29 + (o.retro.length ? 25 : 0) + (o.windows.length ? 25 : 0);
  const top = y + 13;
  const year = new Date(o.from).getUTCFullYear();
  MONTHS.forEach((m, i) => {
    const a = X(Date.UTC(year, i, 1));
    const b = X(Date.UTC(year, i + 1, 1));
    doc.line(m, (a + b) / 2, y, { font: F.sans, size: 7, color: C.muted, align: 'center' });
    doc.stroke(C.rule, 0.45).pdf.line(a, top - 2, a, top + rows);
  });
  doc.pdf.line(x + w, top - 2, x + w, top + rows);
  const name = (t: string, cy: number, id?: PlanetId) => {
    if (id) doc.orb(id, x + 9, cy, 8.5);
    doc.line(t, x + (id ? 23 : 0), cy - 5.4, { font: F.serifBold, size: 12, color: C.ink });
  };
  const day = (t: number) => { const d = new Date(t); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };
  let cy = top + 14;
  for (const l of o.slow) {
    name(PLANET_BY_ID[l.id].name, cy, l.id);
    for (const s of l.spans) {
      const a = X(s.from) + 0.8;
      const bw = X(s.to) - a - 0.8;
      if (bw < 1.5) continue;
      doc.fill(heat(s.score)).pdf.roundedRect(a, cy - 11, bw, 22, Math.min(4, bw / 2), Math.min(4, bw / 2), 'F');
      const sign = signInfo(s.sign).name;
      const tw = doc.width(sign, F.sansBold, 7.6);
      const mid = a + bw / 2;
      if (tw + 26 < bw) {
        doc.glyph('signs', s.sign, mid - tw / 2 - 4, cy, 11, C.ink, heat(s.score));
        doc.line(sign, mid - tw / 2 + 5, cy - 4.2, { font: F.sansBold, size: 7.6, color: C.ink });
      } else if (bw > 13) doc.glyph('signs', s.sign, mid, cy, 11, C.ink, heat(s.score));
    }
    cy += 29;
  }
  cy -= 2;
  if (o.retro.length) {
    name('Retrograde', cy);
    doc.stroke(C.rule, 0.6).pdf.line(left, cy, x + w, cy);
    for (const r of o.retro) {
      const a = X(r.from);
      const bw = Math.max(3, X(r.to) - a);
      doc.fill(C.goldLight).pdf.roundedRect(a, cy - 4, bw, 8, Math.min(4, bw / 2), Math.min(4, bw / 2), 'F');
      doc.orb(r.id, a + bw / 2, cy, 6.6);
    }
    cy += 25;
  }
  if (o.windows.length) {
    name('Windows', cy);
    doc.stroke(C.rule, 0.6).pdf.line(left, cy, x + w, cy);
    for (const s of o.windows) {
      const a = X(s.from) + 0.6;
      const bw = Math.max(3, X(s.to) - a - 0.6);
      doc.fill(s.good ? C.good : C.bad).pdf.roundedRect(a, cy - 7, bw, 14, Math.min(4, bw / 2), Math.min(4, bw / 2), 'F');
      const text = `${day(Math.max(o.from, s.from))} to ${day(Math.min(o.to - DAY, s.to))}`;
      if (doc.width(text, F.sansBold, 6.8) + 8 < bw) doc.line(text, a + bw / 2, cy - 3.8, { font: F.sansBold, size: 6.8, color: '#FFFFFF', align: 'center' });
    }
  }
  return 13 + rows + 4;
}

/** The planets the days are named after, Sunday first. */
const WEEK: PlanetId[] = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn'];

/** One month as a small calendar, each day in the colour of its score; `ringed` days carry an event. Returns the height used. */
export function monthCalendar(doc: ReportDoc, first: Date, score: (day: number) => number | null, x: number, y: number, w: number, o: { ringed?: number[]; today?: number } = {}) {
  const cw = w / 7;
  const rh = 13.8;
  const m = first.getUTCMonth();
  const lead = first.getUTCDay();
  const days = new Date(Date.UTC(first.getUTCFullYear(), m + 1, 0)).getUTCDate();
  WEEK.forEach((id, i) => doc.orb(id, x + (i + 0.5) * cw, y + 4, 3.8));
  const top = y + 12;
  for (let d = 1; d <= days; d++) {
    const k = lead + d - 1;
    const cx = x + (k % 7) * cw;
    const cy = top + Math.floor(k / 7) * rh;
    const v = score(d);
    doc.fill(v === null ? C.paperDeep : heat(v)).pdf.roundedRect(cx + 0.8, cy, cw - 1.6, rh - 1.6, 2.4, 2.4, 'F');
    if (o.ringed?.includes(d)) doc.stroke(C.ink, 1).pdf.roundedRect(cx + 0.8, cy, cw - 1.6, rh - 1.6, 2.4, 2.4, 'S');
    doc.line(String(d), cx + cw / 2, cy + 3, { font: o.today === d ? F.sansBold : F.sans, size: 6.6, color: v !== null && Math.abs(v) >= 38 ? '#FFFFFF' : C.ink, align: 'center' });
  }
  return 12 + Math.ceil((lead + days) / 7) * rh;
}

export interface Lane { planet: PlanetId; spans: { from: number; to: number; pale?: boolean }[] }

/** One lane per planet, with a bar for each stretch of time (retrogrades and their shadows). Returns the height used. */
export function lanes(doc: ReportDoc, rows: Lane[], x: number, y: number, w: number, from: number, to: number, o: { today?: number; color?: string; pale?: string } = {}) {
  const left = 74;
  const rh = 23;
  const X = (t: number) => x + left + ((Math.min(to, Math.max(from, t)) - from) / (to - from)) * (w - left);
  const bottom = y + rows.length * rh;
  const y0 = new Date(from).getUTCFullYear();
  const y1 = new Date(to).getUTCFullYear();
  for (let yr = y0; yr <= y1; yr++) {
    const a = X(Date.UTC(yr, 0, 1));
    const b = X(Date.UTC(yr + 1, 0, 1));
    if (yr > y0) doc.stroke(C.rule, 0.5).pdf.line(a, y, a, bottom + 3);
    if (b - a > 26) doc.line(String(yr), (a + b) / 2, bottom + 6, { font: F.sansBold, size: 7.4, color: C.muted, align: 'center' });
  }
  rows.forEach((r, i) => {
    const cy = y + (i + 0.5) * rh;
    doc.orb(r.planet, x + 9, cy, 8.5);
    doc.line(PLANET_BY_ID[r.planet].name, x + 23, cy - 5, { font: F.serifBold, size: 12, color: C.ink });
    doc.stroke(C.rule, 0.5).pdf.line(x + left, cy, x + w, cy);
    for (const pass of [true, false]) {
      for (const s of r.spans.filter((q) => !!q.pale === pass && q.to > from && q.from < to)) {
        const a = X(s.from);
        const bw = Math.max(2.4, X(s.to) - a);
        const h = pass ? 6 : 10;
        doc.fill(pass ? o.pale ?? C.goldPale : o.color ?? C.goldMid).pdf.roundedRect(a, cy - h / 2, bw, h, Math.min(h / 2, bw / 2), Math.min(h / 2, bw / 2), 'F');
      }
    }
  });
  if (o.today && o.today > from && o.today < to) todayPin(doc, X(o.today), y - 3, bottom + 3);
  return rows.length * rh + 20;
}

/** Sarvashtakavarga: how far each sign stands above or below the average of 28 bindus, house by house. */
export function savBars(doc: ReportDoc, sav: number[], ascSign: number, x: number, y: number, w: number, h: number) {
  const left = 0;
  const bw = (w - left) / 12;
  const up = Math.max(4, ...sav.map((v) => v - 28));
  const down = Math.max(4, ...sav.map((v) => 28 - v));
  const k = (h - 82) / (up + down);
  const mid = y + 24 + up * k;
  doc.card(x - 8, y - 8, w + 16, h + 12);
  for (let i = 0; i < 12; i++) {
    const sign = ((ascSign - 1 + i) % 12) + 1;
    const v = sav[sign - 1];
    const d = v - 28;
    const cx = x + left + (i + 0.5) * bw;
    const len = Math.max(1.5, Math.abs(d) * k);
    const top = d >= 0 ? mid - len : mid;
    doc.fill(d > 0 ? C.good : d < 0 ? C.bad : C.mixed).pdf.roundedRect(cx - 10, top, 20, len, Math.min(4, len / 2), Math.min(4, len / 2), 'F');
    // square the end that stands on the line
    if (len > 5) doc.pdf.rect(cx - 10, d >= 0 ? mid - 4 : mid, 20, 4, 'F');
    doc.line(String(v), cx, d >= 0 ? top - 11 : top + len + 3, { font: F.sansBold, size: 8, color: C.ink, align: 'center' });
    doc.glyph('signs', sign, cx, y + h - 22, 13, C.gold, C.card);
    doc.line(`House ${i + 1}`, cx, y + h - 11, { font: F.sans, size: 6.4, color: C.muted, align: 'center' });
  }
  doc.stroke(C.ink, 0.8);
  doc.pdf.setLineDashPattern([3, 2.4], 0);
  doc.pdf.line(x, mid, x + w, mid);
  doc.pdf.setLineDashPattern([], 0);
  doc.line('Average, 28', x, y - 2, { font: F.sans, size: 6.8, color: C.muted });
  doc.stroke(C.ink, 0.8);
  doc.pdf.setLineDashPattern([3, 2.4], 0);
  doc.pdf.line(x + 42, y + 1.6, x + 58, y + 1.6);
  doc.pdf.setLineDashPattern([], 0);
}

export interface Tone { id: PlanetId; score: number; note: string }

/** Each planet's overall tone (-3 to 3) as a bar to the right (supportive) or left (demanding). Returns the height used. */
export function toneBars(doc: ReportDoc, rows: Tone[], x: number, y: number, w: number) {
  const left = 92;
  const right = 148;
  const mid = x + left + (w - left - right) / 2;
  const half = (w - left - right) / 2 - 6;
  const rh = 25;
  doc.line('Demanding', mid - 6, y, { font: F.sans, size: 7, color: C.muted, align: 'right' });
  doc.line('Supportive', mid + 6, y, { font: F.sans, size: 7, color: C.muted });
  const top = y + 13;
  rows.forEach((r, i) => {
    const cy = top + (i + 0.5) * rh;
    doc.orb(r.id, x + 11, cy, 10);
    doc.line(PLANET_BY_ID[r.id].name, x + 28, cy - 6, { font: F.serifBold, size: 13.5, color: C.ink });
    doc.fill(C.paperDeep).pdf.roundedRect(mid - half, cy - 5, half * 2, 10, 5, 5, 'F');
    const len = Math.max(3, (Math.min(3, Math.abs(r.score)) / 3) * half);
    const pos = r.score >= 0;
    if (Math.abs(r.score) < 0.05) doc.fill(C.mixed).pdf.circle(mid, cy, 3.4, 'F');
    else {
      doc.fill(pos ? C.good : C.bad).pdf.roundedRect(pos ? mid : mid - len, cy - 5, len, 10, Math.min(4, len / 2), Math.min(4, len / 2), 'F');
      if (len > 6) doc.pdf.rect(pos ? mid : mid - 4, cy - 5, 4, 10, 'F');
    }
    doc.line(r.note, x + w - right + 10, cy - 4.6, { font: F.sans, size: 8.4, color: C.body });
  });
  doc.stroke(C.faint, 0.7).pdf.line(mid, top - 1, mid, top + rows.length * rh + 1);
  return 13 + rows.length * rh + 6;
}

/** The four elements as the alchemists drew them: fire and air point up, water and earth down; air and earth are crossed. */
export function elementSign(doc: ReportDoc, element: string, cx: number, cy: number, r: number, color: string) {
  const up = element === 'fire' || element === 'air' ? -1 : 1;
  doc.stroke(color, r * 0.13);
  doc.pdf.setLineJoin('round');
  doc.polygon([[cx, cy + up * r], [cx - r * 0.95, cy - up * r * 0.62], [cx + r * 0.95, cy - up * r * 0.62]], 'S');
  if (element === 'air' || element === 'earth') doc.pdf.line(cx - r * 0.95, cy + up * r * 0.2, cx + r * 0.95, cy + up * r * 0.2);
}
