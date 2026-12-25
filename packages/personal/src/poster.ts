/**
 * A natal chart as generative art: one poster per chart, drawn only from its
 * own degrees. The same chart always gives the same poster; a birth four
 * minutes later gives a visibly different one.
 *
 *   - palette from the element of the rising sign
 *   - twelve petals turned to the exact degree of the ascendant
 *   - one rose curve per planet: lobes from its sign, depth from its degree
 *     in the sign, rotation from its longitude
 *   - a constellation joining the planets in zodiac order
 *   - 27 nakshatra ticks with the birth star lit
 *   - a star field seeded by the whole chart
 *
 * Given a set of pictures (`art`), the zodiac is a painted gold wheel turned to
 * the ascendant with the planets set on it at their true degrees, and the
 * curves become the mandala at its heart.
 */
import type { Chart, GrahaId } from '@vedic/engine';
import { dm, hashString, mulberry32, NAKSHATRA_NAMES, norm360, PLANET_NAMES, SIGN_NAMES } from './util';

export interface PosterOptions {
  width?: number;
  height?: number;
  /** Large title; usually the person's name. */
  title?: string;
  /** Print date, time and place under the title. Off by default so a shared poster does not give away birth data. */
  showBirthData?: boolean;
  /** Print each planet's degree in the footer. */
  showDegrees?: boolean;
  art?: PosterArt;
}

/** Pictures for a painted poster, as addresses or data URLs. */
export interface PosterArt {
  /** The night behind everything. */
  sky: string;
  /** The zodiac seen from above: 0° Aries at 3 o'clock, signs counter-clockwise, its rim 20/20.4 of the picture's width. */
  wheel: string;
  planet: (id: GrahaId) => string;
  sign: (num: number) => string;
}

const ELEMENT_PALETTE: Record<string, { bg: [string, string]; ink: string; accent: string; glow: string }> = {
  fire: { bg: ['#2a0a12', '#5b1a10'], ink: '#f7e3c0', accent: '#ffb547', glow: '#ff6a3d' },
  earth: { bg: ['#0f1a10', '#2e3a1a'], ink: '#efe6cf', accent: '#d8b35a', glow: '#8fbf5a' },
  air: { bg: ['#0b1030', '#26346e'], ink: '#e8ecff', accent: '#9fd3ff', glow: '#c3a6ff' },
  water: { bg: ['#03161d', '#0c3a4a'], ink: '#dff6f4', accent: '#7ee0d2', glow: '#5aa7ff' },
};
const ELEMENT_OF = ['fire', 'earth', 'air', 'water'];
const PLANET_HUE: Record<GrahaId, string> = {
  sun: '#ffb547', moon: '#e9eef7', mars: '#ff5a4f', mercury: '#5fd38a', jupiter: '#ffd866',
  venus: '#ff9fd1', saturn: '#7f9cff', rahu: '#a98bff', ketu: '#ffa07a',
};
const GLYPH: Record<GrahaId, string> = { sun: '☉', moon: '☽', mars: '♂', mercury: '☿', jupiter: '♃', venus: '♀', saturn: '♄', rahu: '☊', ketu: '☋' };
const ORDER: GrahaId[] = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'rahu', 'ketu'];
// U+FE0E asks for the text form, so the glyphs do not turn into coloured emoji
const SIGN_GLYPH = ['♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓'].map((g) => g + '\uFE0E');

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const f = (n: number) => +n.toFixed(2);

/** Seed from the chart's own degrees. */
export function posterSeed(chart: Chart): number {
  return hashString([chart.ascendant.longitude, ...ORDER.map((p) => chart.planets[p].longitude)].map((x) => x.toFixed(3)).join('|'));
}

/** One rose curve per planet: lobes from its sign, depth from its degree in the sign, turn from its longitude. */
function roses(chart: Chart, cx: number, cy: number, size: (i: number) => number, width: number, opacity: [number, number]): string {
  const curves = ORDER.map((p, i) => {
    const pl = chart.planets[p];
    const k = 2 + ((pl.sign + i) % 6); // lobes
    const depth = 0.25 + (pl.degreeInSign / 30) * 0.55;
    const phase = (pl.longitude * Math.PI) / 180;
    const pts = Array.from({ length: 361 }, (_, n) => {
      const t = (n / 360) * Math.PI * 2;
      const r = size(i) * (1 - depth + depth * Math.abs(Math.cos((k * t) / 2)));
      return `${f(cx + r * Math.cos(t + phase))} ${f(cy - r * Math.sin(t + phase))}`;
    });
    return `<path d="M${pts.join(' L')}Z" stroke="${PLANET_HUE[p]}" opacity="${opacity[p === 'moon' || p === 'sun' ? 0 : 1]}"/>`;
  });
  return `<g fill="none" stroke-width="${f(width)}" style="mix-blend-mode:screen">${curves.join('')}</g>`;
}

/** Longitudes nudged apart until each planet has room on the wheel, each as near its true place as it can be. */
function spread(lons: number[], apart: number): number[] {
  const at = lons.map((lon, i) => ({ i, pos: lon })).sort((a, b) => a.pos - b.pos);
  for (let pass = 0; pass < 200; pass++) {
    let moved = false;
    at.forEach((a, k) => {
      const b = at[(k + 1) % at.length];
      const gap = b.pos + (k === at.length - 1 ? 360 : 0) - a.pos;
      if (gap < apart - 0.01) { a.pos -= (apart - gap) / 2; b.pos += (apart - gap) / 2; moved = true; }
    });
    if (!moved) break;
  }
  return at.sort((a, b) => a.i - b.i).map((p) => p.pos);
}

/** The painted poster, in a 1200 x 1600 box. */
function paintedPoster(chart: Chart, opts: PosterOptions, art: PosterArt): string {
  const [cx, cy, R] = [600, 612, 508];
  const unit = R / 10; // the wheel's own units, where its rim is 10
  const asc = chart.ascendant;
  const moon = chart.planets.moon;
  const pt = (lon: number, r: number): [number, number] => {
    const a = ((180 + lon - asc.longitude) * Math.PI) / 180;
    return [cx + r * unit * Math.cos(a), cy - r * unit * Math.sin(a)];
  };
  const text = (x: number, y: number, size: number, fill: string, body: string, extra = '') => `<text x="${f(x)}" y="${f(y)}" text-anchor="middle" font-size="${f(size)}" fill="${fill}" ${extra}>${esc(body)}</text>`;
  const serif = `font-family="'Cormorant Garamond', Georgia, serif" font-weight="600"`;
  const parts: string[] = [
    `<defs><radialGradient id="poster-shade" cx="0.5" cy="0.38" r="0.75"><stop offset="0.45" stop-color="#0a0524" stop-opacity="0.15"/><stop offset="1" stop-color="#0a0524" stop-opacity="0.86"/></radialGradient>`
    + `<radialGradient id="poster-heart"><stop offset="0" stop-color="#3a1f78"/><stop offset="0.7" stop-color="#150b40"/><stop offset="1" stop-color="#0a0626"/></radialGradient>`
    + `<filter id="poster-glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="30"/></filter></defs>`,
    `<rect width="1200" height="1600" fill="#0d0728"/><image href="${art.sky}" width="1200" height="1600" preserveAspectRatio="xMidYMid slice"/><rect width="1200" height="1600" fill="url(#poster-shade)"/>`,
    `<circle cx="${cx}" cy="${cy}" r="${R - 6}" fill="#f0b45c" opacity="0.5" filter="url(#poster-glow)"/>`,
    `<image href="${art.wheel}" x="${f(cx - R * 1.02)}" y="${f(cy - R * 1.02)}" width="${f(R * 2.04)}" height="${f(R * 2.04)}" transform="rotate(${f(asc.longitude - 180)} ${cx} ${cy})"/>`,
    // the heart of the wheel: this chart's own mandala
    `<circle cx="${cx}" cy="${cy}" r="${f(3.17 * unit)}" fill="url(#poster-heart)" stroke="#ffe0a0" stroke-width="2"/>`,
    roses(chart, cx, cy, (i) => unit * (1.35 + 0.205 * i), 1.5, [0.95, 0.72]),
  ];

  // the planets at their degrees, joined into a constellation
  const lons = spread(ORDER.map((p) => chart.planets[p].longitude), 14.6);
  const at = lons.map((lon) => pt(lon, 3.68));
  const ring = ORDER.map((_, i) => i).sort((a, b) => norm360(lons[a] - asc.longitude) - norm360(lons[b] - asc.longitude));
  parts.push(`<polygon points="${ring.map((i) => pt(lons[i], 3.17).map(f).join(',')).join(' ')}" fill="none" stroke="#ffe7b8" stroke-width="1.6" stroke-opacity="0.75"/>`);
  ORDER.forEach((p, i) => {
    const [x, y] = at[i];
    const [[ax, ay], [bx, by]] = [pt(chart.planets[p].longitude, 4.12), pt(chart.planets[p].longitude, 6.75)];
    parts.push(`<line x1="${f(ax)}" y1="${f(ay)}" x2="${f(bx)}" y2="${f(by)}" stroke="#fff0cc" stroke-width="2" stroke-opacity="0.85"/><circle cx="${f(bx)}" cy="${f(by)}" r="4.5" fill="#fff6e0"/>`
      + `<circle cx="${f(x)}" cy="${f(y)}" r="25.5" fill="#0c0a26" stroke="#ffe0a0" stroke-width="3"/><image href="${art.planet(p)}" x="${f(x - 24)}" y="${f(y - 24)}" width="48" height="48"/>`);
  });
  // the ascendant, at the left of the rim
  parts.push(`<path d="M${f(cx - R * 1.07)} ${cy - 17}L${f(cx - R * 0.985)} ${cy}L${f(cx - R * 1.07)} ${cy + 17}Z" fill="#ffe7b0" stroke="#7a521a" stroke-width="1.5"/>`);

  const title = (opts.title ?? '').trim() || `Born under ${NAKSHATRA_NAMES[moon.nakshatra - 1]}`;
  parts.push(text(600, 1262, Math.min(104, 1020 / (0.45 * title.length)), '#fff6e2', title, serif),
    `<path d="M380 1296H572M628 1296H820" stroke="#d9a650" stroke-width="1.6"/><path d="M600 1286L610 1296L600 1306L590 1296Z" fill="#ffe0a0"/>`,
    text(600, 1344, 24, '#ffdf9c', `${SIGN_NAMES[asc.sign - 1]} rising · ${SIGN_NAMES[moon.sign - 1]} Moon · ${NAKSHATRA_NAMES[moon.nakshatra - 1]}`.toUpperCase(), 'letter-spacing="4"'));
  if (opts.showBirthData) {
    const i = chart.meta.input;
    parts.push(text(600, 1380, 20, '#d9cfee', `${i.date} · ${i.time} · ${i.place.name ?? ''}`));
  }
  if (opts.showDegrees !== false) {
    ORDER.forEach((p, i) => {
      const x = 600 + (i - 4) * 118;
      const pl = chart.planets[p];
      parts.push(`<circle cx="${x - 13}" cy="1441" r="23.5" fill="#0c0a26" stroke="#d6a04a" stroke-width="2"/><image href="${art.planet(p)}" x="${x - 35}" y="1419" width="44" height="44"/><image href="${art.sign(pl.sign)}" x="${x + 6}" y="1432" width="34" height="34"/>`,
        text(x, 1494, 18, '#ffffff', PLANET_NAMES[p], 'font-weight="600"'), text(x, 1516, 16, '#d9cfee', dm(pl.longitude)));
    });
  }
  parts.push(text(600, 1562, 14, '#b7a8dc', "Drawn from this chart's own degrees · Jyotisha Explorer", 'letter-spacing="1"'));
  const frame = (inset: number, stroke: string, width: number) => `<rect x="${inset}" y="${inset}" width="${1200 - 2 * inset}" height="${1600 - 2 * inset}" fill="none" stroke="${stroke}" stroke-width="${width}"/>`;
  parts.push(frame(20, '#c08d3c', 4), frame(20, '#ffe9b4', 1), frame(30, '#a87b33', 1));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${opts.width ?? 1200}" height="${opts.height ?? 1600}" viewBox="0 0 1200 1600" font-family="Inter, system-ui, sans-serif">${parts.join('\n')}</svg>`;
}

export function posterSvg(chart: Chart, opts: PosterOptions = {}): string {
  if (opts.art) return paintedPoster(chart, opts, opts.art);
  const W = opts.width ?? 1200;
  const H = opts.height ?? 1600;
  const cx = W / 2;
  const cy = H * 0.41;
  const R = Math.min(W, H) * 0.36;
  const rnd = mulberry32(posterSeed(chart));
  const asc = chart.ascendant;
  const pal = ELEMENT_PALETTE[ELEMENT_OF[(asc.sign - 1) % 4]];
  // the ascendant points left and the signs run counter-clockwise from it, as on a horoscope wheel
  const rot = (lon: number) => ((180 + norm360(lon - asc.longitude)) * Math.PI) / 180;
  const pt = (lon: number, r: number): [number, number] => [cx + r * Math.cos(rot(lon)), cy - r * Math.sin(rot(lon))];
  const parts: string[] = [];

  parts.push(`<defs>
<linearGradient id="bg" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="${pal.bg[0]}"/><stop offset="1" stop-color="${pal.bg[1]}"/></linearGradient>
<radialGradient id="halo" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="${pal.glow}" stop-opacity="0.35"/><stop offset="1" stop-color="${pal.glow}" stop-opacity="0"/></radialGradient>
<filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${f(R * 0.01)}"/></filter>
</defs>`);
  parts.push(`<rect width="${W}" height="${H}" fill="url(#bg)"/>`);

  // star field
  const stars: string[] = [];
  for (let i = 0; i < 260; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const r = rnd() ** 3 * 2.2 + 0.3;
    stars.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" opacity="${f(0.25 + rnd() * 0.6)}"/>`);
  }
  parts.push(`<g fill="${pal.ink}">${stars.join('')}</g>`);
  parts.push(`<circle cx="${cx}" cy="${cy}" r="${f(R * 1.35)}" fill="url(#halo)"/>`);

  // twelve petals, turned to the ascendant degree
  const petals: string[] = [];
  for (let s = 0; s < 12; s++) {
    const a0 = asc.longitude - (asc.longitude % 30) + s * 30;
    const [x1, y1] = pt(a0, R * 0.18);
    const [x2, y2] = pt(a0 + 15, R * 0.98);
    const [x3, y3] = pt(a0 + 30, R * 0.18);
    const [c1x, c1y] = pt(a0 + 2, R * 0.75);
    const [c2x, c2y] = pt(a0 + 28, R * 0.75);
    petals.push(`<path d="M${f(x1)} ${f(y1)} Q${f(c1x)} ${f(c1y)} ${f(x2)} ${f(y2)} Q${f(c2x)} ${f(c2y)} ${f(x3)} ${f(y3)}" opacity="${s === 0 ? 0.55 : 0.18}"/>`);
  }
  parts.push(`<g fill="none" stroke="${pal.accent}" stroke-width="${f(R * 0.004)}">${petals.join('')}</g>`);

  // rings and nakshatra ticks
  const moonNak = chart.planets.moon.nakshatra;
  const ticks: string[] = [];
  for (let k = 0; k < 27; k++) {
    const lon = (k * 360) / 27;
    const lit = k + 1 === moonNak;
    const [a, b] = [pt(lon, R * 1.04), pt(lon, R * (lit ? 1.16 : 1.09))];
    ticks.push(`<line x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" stroke="${lit ? pal.glow : pal.ink}" stroke-width="${lit ? f(R * 0.012) : f(R * 0.003)}" opacity="${lit ? 1 : 0.5}"/>`);
  }
  for (let s = 0; s < 12; s++) {
    const [x, y] = pt(s * 30 + 15, R * 1.22);
    ticks.push(`<text x="${f(x)}" y="${f(y)}" font-size="${f(R * 0.07)}" text-anchor="middle" dominant-baseline="central" fill="${pal.ink}" opacity="${s + 1 === asc.sign ? 0.95 : 0.4}">${SIGN_GLYPH[s]}</text>`);
  }
  parts.push(`<g fill="none" stroke="${pal.ink}" stroke-opacity="0.35" stroke-width="${f(R * 0.003)}"><circle cx="${cx}" cy="${cy}" r="${f(R * 1.04)}"/><circle cx="${cx}" cy="${cy}" r="${f(R * 0.18)}"/></g>`);
  parts.push(`<g font-family="serif">${ticks.join('')}</g>`);

  parts.push(roses(chart, cx, cy, (i) => R * (0.42 + 0.06 * i), R * 0.0045, [0.75, 0.42]));

  // constellation in zodiac order
  const byLon = [...ORDER].sort((a, b) => norm360(chart.planets[a].longitude - asc.longitude) - norm360(chart.planets[b].longitude - asc.longitude));
  const cpts = byLon.map((p) => pt(chart.planets[p].longitude, R * (0.86 + 0.08 * ((ORDER.indexOf(p) % 3) - 1))));
  parts.push(`<polygon points="${cpts.map(([x, y]) => `${f(x)},${f(y)}`).join(' ')}" fill="${pal.accent}" fill-opacity="0.05" stroke="${pal.accent}" stroke-opacity="0.6" stroke-width="${f(R * 0.004)}"/>`);
  const dots = byLon.map((p, i) => {
    const [x, y] = cpts[i];
    const r = R * (p === 'sun' || p === 'moon' ? 0.03 : 0.022);
    return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 2.2)}" fill="${PLANET_HUE[p]}" opacity="0.35" filter="url(#soft)"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${PLANET_HUE[p]}"/><text x="${f(x)}" y="${f(y - r * 2.4)}" font-size="${f(R * 0.05)}" text-anchor="middle" fill="${pal.ink}" opacity="0.85">${GLYPH[p]}</text>`;
  });
  parts.push(`<g font-family="serif">${dots.join('')}</g>`);
  // ascendant marker
  const [ax, ay] = pt(asc.longitude, R * 1.04);
  const [bx, by] = pt(asc.longitude, R * 0.18);
  parts.push(`<line x1="${f(ax)}" y1="${f(ay)}" x2="${f(bx)}" y2="${f(by)}" stroke="${pal.glow}" stroke-width="${f(R * 0.006)}" opacity="0.8"/>`);

  // type
  const ty = cy + R * 1.5;
  const title = esc((opts.title ?? '').trim() || `Born under ${NAKSHATRA_NAMES[chart.planets.moon.nakshatra - 1]}`);
  parts.push(`<text x="${cx}" y="${f(ty)}" text-anchor="middle" font-family="'Cormorant Garamond', Georgia, serif" font-size="${f(W * 0.07)}" fill="${pal.ink}" letter-spacing="2">${title}</text>`);
  const moonSign = SIGN_NAMES[chart.planets.moon.sign - 1];
  const sub = `${SIGN_NAMES[asc.sign - 1]} rising · ${moonSign} Moon · ${NAKSHATRA_NAMES[moonNak - 1]}`;
  parts.push(`<text x="${cx}" y="${f(ty + W * 0.055)}" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="${f(W * 0.022)}" fill="${pal.accent}" letter-spacing="4">${esc(sub.toUpperCase())}</text>`);
  let line = ty + W * 0.1;
  if (opts.showBirthData) {
    const i = chart.meta.input;
    parts.push(`<text x="${cx}" y="${f(line)}" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="${f(W * 0.018)}" fill="${pal.ink}" opacity="0.7">${esc(`${i.date} · ${i.time} · ${i.place.name ?? ''}`)}</text>`);
    line += W * 0.035;
  }
  if (opts.showDegrees !== false) {
    const deg = ORDER.map((p) => `${GLYPH[p]} ${dm(chart.planets[p].longitude)} ${SIGN_GLYPH[chart.planets[p].sign - 1]}`).join('   ');
    parts.push(`<text x="${cx}" y="${f(line)}" text-anchor="middle" font-family="serif" font-size="${f(W * 0.017)}" fill="${pal.ink}" opacity="0.55">${esc(deg)}</text>`);
  }
  parts.push(`<text x="${cx}" y="${f(H - W * 0.03)}" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="${f(W * 0.013)}" fill="${pal.ink}" opacity="0.4" letter-spacing="3">DRAWN FROM THIS CHART'S OWN DEGREES · JYOTISHA EXPLORER</text>`);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${parts.join('\n')}</svg>`;
}
