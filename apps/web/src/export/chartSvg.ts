/**
 * Standalone chart renderer: one function that turns a chart into a complete
 * SVG document (no CSS variables, no stylesheet). The same string is used for
 * SVG download, PNG export, share cards, the embed widget and the link-preview
 * images, so they all look alike. Its painted planets and plate are addresses
 * on this site; `selfContained` puts them inside a file that leaves it.
 *
 * It is laid out like the on-screen charts (NorthChart / SouthChart) by
 * lib/chartLayout: the chart square is 400 units, with the rest around it.
 */
import type { Chart, PlanetId, VargaChart } from '../types/chart';
import { ART, grahaArt } from '../data/art';
import { PLANET_BY_ID, signInfo, VARGAS } from '../data/constants';
import { symbolSteps, type Step } from '../data/symbols';
import { getVarga, occupantsByHouse } from '../lib/astro';
import { northCorner, northShape, northSpots, pinSpots, SOUTH_CELL, southSpots, type Spots } from '../lib/chartLayout';
import type { Annotation } from '../lib/annotations';
import { annotationHouse } from '../lib/annotations';

export type ChartStyleId = 'north' | 'south';
export type ExportTheme = 'dark' | 'light';

export interface ChartLabels {
  planet: (id: PlanetId) => string;
  sign: (n: number) => string;
  asc: string;
  varga: (v: VargaChart) => string;
}

export interface ChartSvgOptions {
  style: ChartStyleId;
  varga?: VargaChart;
  theme?: ExportTheme;
  /** Output width in px (height follows the layout). Default 800. */
  width?: number;
  /** Name, date, time and place above the chart. Default true. */
  header?: boolean;
  /** Notes pinned to houses and planets, numbered in the chart and listed below it. */
  annotations?: Annotation[];
  /** Planet degrees beside each planet (D1 only). Default true. */
  degrees?: boolean;
  /** A short line at the bottom, e.g. where the chart was made. */
  footer?: string;
  labels?: Partial<ChartLabels>;
}

export interface Palette {
  page: string; text: string; muted: string; faint: string; accent: string;
  /** The gold lines: their body and the light along them. */
  gold: string; goldLight: string;
  /** Behind small text that crosses a line. */
  halo: string;
  lagna: string;
}

export const PALETTES: Record<ExportTheme, Palette> = {
  dark: {
    page: '#100a30', text: '#ffffff', muted: '#d5cdec', faint: '#a99dce', accent: '#ffe5a8',
    gold: '#a87b33', goldLight: '#ffe5a8', halo: '#100b30', lagna: 'rgba(255,150,90,0.12)',
  },
  light: {
    page: '#fdf8ec', text: '#2b1c36', muted: '#5f4c66', faint: '#8b7a86', accent: '#7a4d10',
    gold: '#b0802c', goldLight: '#f4d998', halo: '#fffaf0', lagna: 'rgba(201,150,63,0.16)',
  },
};

const SERIF = "'Cormorant Garamond', Georgia, 'Times New Roman', serif";
const SANS = "Inter, 'Segoe UI', Roboto, Helvetica, Arial, 'Noto Sans Devanagari', 'Nirmala UI', sans-serif";

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export const DEFAULT_LABELS: ChartLabels = {
  planet: (id) => PLANET_BY_ID[id].abbr,
  sign: (n) => signInfo(n).short,
  asc: 'Asc',
  varga: (v) => `${v.id} · ${VARGAS.find((x) => x.id === v.id)?.name ?? ''}`.replace(/ · $/, ''),
};

const S = 400;
const f = (n: number) => +n.toFixed(2);

/** A sign's symbol, centred on a point. */
export function signSvg(sign: number, x: number, y: number, size: number, color: string): string {
  const draw = (steps: Step[]): string => steps.map((s) => (
    s[0] === 'm' ? `${draw(s[1])}<g transform="matrix(-1 0 0 1 100 0)">${draw(s[1])}</g>`
      : s[0] === 'f' ? `<path d="${s[1]}" fill="${color}" stroke="none"/>`
        : s[0] === 's' ? `<path d="${s[1]}" stroke-width="${typeof s[2] === 'number' ? s[2] : (s[2][0] + s[2][1]) / 2}"/>` : ''
  )).join('');
  return `<g transform="translate(${f(x - size / 2)} ${f(y - size / 2)}) scale(${f(size / 100)})" fill="none" stroke="${color}" stroke-linecap="round" stroke-linejoin="round">${draw(symbolSteps('signs', sign))}</g>`;
}

const outlined = (P: Palette) => `paint-order="stroke" stroke="${P.halo}" stroke-width="2.4" stroke-linejoin="round"`;

/** The planets of a house: a portrait of each in a gold ring, its short name and its degree. */
function planetMarks(chart: Chart, v: VargaChart, ids: PlanetId[], spots: Spots, L: ChartLabels, P: Palette, degrees: boolean): string {
  const isD1 = v.id === 'D1';
  const s = spots.scale;
  const r = 13.2 * s;
  const flag = (x: number, text: string, fill: string) =>
    `<circle cx="${f(x)}" cy="${f(-6.6 * s - r * 0.74)}" r="5.2" fill="${fill}" stroke="${P.halo}"/><text x="${f(x)}" y="${f(-6.6 * s - r * 0.74 + 2.7)}" text-anchor="middle" font-size="7.6" font-weight="600" fill="#1b1206">${text}</text>`;
  return ids.map((id, i) => {
    const [x, y] = spots.at[i].map((n) => n * S);
    const p = chart.planets.find((q) => q.id === id)!;
    const deg = isD1 && degrees ? `<tspan dx="1.6" font-size="${f(Math.max(7.6, 9.2 * s))}" font-weight="400" fill="${P.muted}">${Math.floor(p.degreeInSign)}°</tspan>` : '';
    return `<g transform="translate(${f(x)} ${f(y)})">`
      + `<circle cy="${f(-6.6 * s)}" r="${f(r + 1.1)}" fill="#0c0a26" stroke="#d6a04a" stroke-width="1.5"/>`
      + `<image href="${grahaArt(id).orb}" x="${f(-r)}" y="${f(-6.6 * s - r)}" width="${f(2 * r)}" height="${f(2 * r)}"/>`
      + `<text y="${f(17.2 * s)}" text-anchor="middle" font-size="${f(Math.max(10, 11.8 * s))}" font-weight="600" fill="${P.text}" ${outlined(P)}>${esc(L.planet(id))}${deg}</text>`
      + (p.retrograde && id !== 'rahu' && id !== 'ketu' ? flag(r * 0.9, 'R', '#ffe9b4') : '')
      + (isD1 && p.combust ? flag(-r * 0.9, 'c', '#ffb692') : '')
      + '</g>';
  }).join('');
}

const pinMark = (x: number, y: number, n: number) =>
  `<g><circle cx="${f(x)}" cy="${f(y)}" r="8" fill="#ffe2a0" stroke="#8a5a1c"/><text x="${f(x)}" y="${f(y + 3.6)}" text-anchor="middle" font-size="10" font-weight="600" fill="#1b1206">${n}</text></g>`;

/** The bed of the chart: the painted plate at night, a drawn lotus on paper. */
function plate(theme: ExportTheme, P: Palette): string {
  if (theme === 'dark') return `<rect width="${S}" height="${S}" fill="#120d35"/><image href="${ART.plate}" width="${S}" height="${S}" preserveAspectRatio="xMidYMid slice"/>`;
  const petals = [[188, 24], [136, 16], [84, 12]].map(([r, n]) => Array.from({ length: n }, (_, i) =>
    `<path d="M0 0C${f(r * 0.26)} ${f(-r * 0.5)} ${f(r * 0.17)} ${f(-r * 0.84)} 0 ${-r}C${f(-r * 0.17)} ${f(-r * 0.84)} ${f(-r * 0.26)} ${f(-r * 0.5)} 0 0Z" transform="rotate(${f((i * 360) / n)})"/>`).join('')).join('');
  return `<rect width="${S}" height="${S}" fill="#fffaf0"/><g transform="translate(200 200)" fill="none" stroke="${P.gold}" stroke-opacity="0.13" stroke-width="0.8">${petals}<circle r="192"/></g>`;
}

/** The 400×400 chart square as an SVG fragment (no outer <svg>), laid out as it is on screen. */
export function chartBody(chart: Chart, o: ChartSvgOptions): string {
  const theme = o.theme ?? 'dark';
  const P = PALETTES[theme];
  const L = { ...DEFAULT_LABELS, ...o.labels };
  const v = o.varga ?? getVarga(chart, 'D1');
  const occ = occupantsByHouse(v);
  const degrees = o.degrees !== false;
  const lines = (d: string) => `<path d="${d}" fill="none" stroke="${P.gold}" stroke-width="2.4"/><path d="${d}" fill="none" stroke="${P.goldLight}" stroke-width="0.8"/>`;
  const asc = (x: number, y: number, anchor: string) =>
    `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="11.5" font-weight="600" fill="${P.accent}" ${outlined(P)}>${esc(L.asc)}${v.id === 'D1' && degrees ? ` ${Math.floor(chart.ascendant.degreeInSign)}°` : ''}</text>`;
  const parts = [plate(theme, P)];

  if (o.style === 'north') {
    parts.push(`<polygon points="${northShape(1).map(([x, y]) => `${x * S},${y * S}`).join(' ')}" fill="${P.lagna}"/>`, lines(`M0 0L${S} ${S}M${S} 0L0 ${S}M200 0L${S} 200L200 ${S}L0 200Z`));
    for (let house = 1; house <= 12; house++) {
      const sign = ((v.ascSign + house - 2) % 12) + 1;
      const [x, y] = northCorner(house).map((n) => n * S);
      parts.push(`<text x="${f(x - 1.5)}" y="${f(y + 4)}" text-anchor="end" font-size="11.5" font-weight="600" fill="${P.accent}">${sign}</text>`, signSvg(sign, x + 8, y, 13, P.accent));
      if (house === 1) parts.push(asc(200, 29, 'middle'));
      parts.push(planetMarks(chart, v, occ[house], northSpots(house, occ[house].length), L, P, degrees));
    }
  } else {
    const [ax, ay] = SOUTH_CELL[v.ascSign].map((n) => n * 100);
    parts.push(`<rect x="${ax}" y="${ay}" width="100" height="100" fill="${P.lagna}"/>`,
      lines(`M100 0V400M300 0V400M0 100H400M0 300H400M200 0V100M200 300V400M0 200H100M300 200H400M${ax} ${ay + 28}L${ax + 28} ${ay}`));
    for (let sign = 1; sign <= 12; sign++) {
      const house = ((sign - v.ascSign + 12) % 12) + 1;
      const [x, y] = SOUTH_CELL[sign].map((n) => n * 100);
      parts.push(signSvg(sign, x + 89, y + 11, 13, P.accent), `<text x="${x + 80}" y="${y + 15}" text-anchor="end" font-size="10" fill="${P.muted}">${esc(L.sign(sign))}</text>`);
      parts.push(house === 1 ? asc(x + 24, y + 15, 'start') : `<text x="${x + 8}" y="${y + 15}" font-size="10.5" fill="${P.faint}">${house}</text>`);
      parts.push(planetMarks(chart, v, occ[house], southSpots(sign, occ[house].length), L, P, degrees));
    }
    const mid = (y: number, size: number, text: string, extra: string) => `<text x="200" y="${y}" text-anchor="middle" font-size="${size}" ${extra}>${esc(text)}</text>`;
    parts.push(mid(190, 22, L.varga(v), `font-family="${SERIF}" font-weight="600" fill="${P.accent}"`),
      mid(211, 11.5, chart.input.name?.trim() || 'Birth chart', `fill="${P.muted}"`),
      mid(228, 11.5, `${chart.input.date} · ${chart.input.time.slice(0, 5)}`, `fill="${P.muted}"`));
  }

  // the gold frame, with a stud on each corner
  parts.push(`<rect width="${S}" height="${S}" fill="none" stroke="#bf8a3a" stroke-width="3.4"/><rect width="${S}" height="${S}" fill="none" stroke="#ffe9b4" stroke-width="0.9"/>`);
  for (const [x, y] of [[0, 0], [S, 0], [0, S], [S, S]]) parts.push(`<g transform="translate(${x} ${y}) rotate(45)"><rect x="-4.6" y="-4.6" width="9.2" height="9.2" fill="#d6a04a" stroke="#6d4a17" stroke-width="0.8"/><rect x="-2" y="-2" width="4" height="4" fill="#fff3d2"/></g>`);

  // note pins: one numbered dot per note, grouped in the house it is about
  const byHouse = new Map<number, number[]>();
  (o.annotations ?? []).forEach((n, i) => {
    const h = annotationHouse(n, chart, v);
    if (h) byHouse.set(h, [...(byHouse.get(h) ?? []), i + 1]);
  });
  for (const [h, nums] of byHouse) pinSpots(o.style, h, v.ascSign, nums.length).forEach(([x, y], k) => parts.push(pinMark(x * S, y * S, nums[k])));
  return parts.join('');
}

/** Wraps text to lines of at most `max` characters. */
export function wrap(text: string, max: number): string[] {
  const out: string[] = [];
  for (const para of text.split(/\n+/)) {
    let line = '';
    for (const w of para.split(/\s+/).filter(Boolean)) {
      if (line && (line + ' ' + w).length > max) { out.push(line); line = w; } else line = line ? `${line} ${w}` : w;
    }
    if (line) out.push(line);
  }
  return out;
}

export interface ChartSvgResult { svg: string; width: number; height: number }

/** A complete SVG document for the chart. */
export function chartSvg(chart: Chart, o: ChartSvgOptions): ChartSvgResult {
  const P = PALETTES[o.theme ?? 'dark'];
  const L = { ...DEFAULT_LABELS, ...o.labels };
  const v = o.varga ?? getVarga(chart, 'D1');
  const pad = 26;
  const header = o.header !== false;
  const notes = o.annotations ?? [];
  const W = S + pad * 2;
  let y = pad;
  const parts: string[] = [];

  if (header) {
    const who = chart.input.name?.trim() || 'Birth chart';
    const size = Math.min(31, 310 / (0.46 * who.length));
    parts.push(`<text x="${pad}" y="${y + 21}" font-family="${SERIF}" font-size="${f(size)}" font-weight="600" fill="${P.text}">${esc(who)}</text>`);
    parts.push(`<text x="${W - pad}" y="${y + 21}" text-anchor="end" font-size="12.5" font-weight="600" fill="${P.accent}">${esc(L.varga(v))}</text>`);
    parts.push(`<text x="${pad}" y="${y + 41}" font-size="11.5" fill="${P.muted}">${esc(`${chart.input.date} · ${chart.input.time.slice(0, 5)} · ${chart.input.place}`)}</text>`);
    y += 58;
  }
  parts.push(`<g transform="translate(${pad},${y})">${chartBody(chart, { ...o, varga: v })}</g>`);
  y += S;

  if (notes.length) {
    y += 28;
    parts.push(`<text x="${pad}" y="${y}" font-family="${SERIF}" font-size="20" font-weight="600" fill="${P.accent}">Notes</text>`);
    y += 8;
    notes.forEach((n, i) => {
      const lines = wrap(`${n.title ? n.title + ': ' : ''}${n.text}`, 62);
      y += 19;
      parts.push(pinMark(pad + 8, y - 4, i + 1));
      lines.forEach((ln, k) => {
        parts.push(`<text x="${pad + 24}" y="${y + k * 15}" font-size="12" fill="${P.text}">${esc(ln)}</text>`);
      });
      y += (lines.length - 1) * 15;
    });
  }

  if (o.footer) {
    y += 27;
    parts.push(`<text x="${W / 2}" y="${y}" text-anchor="middle" font-size="10" fill="${P.faint}">${esc(o.footer)}</text>`);
  }
  y += pad - (o.footer ? 10 : 0);

  const width = o.width ?? 800;
  const height = Math.round((y / W) * width);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${W} ${y}" font-family="${SANS}">`
    + `<title>${esc(`${chart.input.name?.trim() || 'Birth chart'}: ${L.varga(v)}`)}</title>`
    + `<rect width="${W}" height="${y}" fill="${P.page}"/>${o.theme === 'light' ? '' : `<image href="${ART.nebula}" width="${W}" height="${y}" preserveAspectRatio="xMidYMid slice"/>`}${parts.join('')}</svg>`;
  return { svg, width, height };
}
