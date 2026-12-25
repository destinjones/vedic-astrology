/**
 * Summary cards for chats (WhatsApp, Telegram, Signal) and link previews:
 * the chart beside the handful of facts people actually ask about.
 */
import type { Chart, DashaPeriod } from '../types/chart';
import { ART, grahaArt, nakshatraArt, rashiArt } from '../data/art';
import { NAKSHATRAS, PLANET_BY_ID, signInfo } from '../data/constants';
import { chartBody, esc, PALETTES, wrap, type ChartStyleId, type ExportTheme } from './chartSvg';
import type { Knowledge } from '../lib/readings';

export type CardFormat = 'og' | 'square' | 'story';

export const CARD_SIZE: Record<CardFormat, { width: number; height: number; label: string }> = {
  og: { width: 1200, height: 630, label: 'Link preview · 1200×630' },
  square: { width: 1080, height: 1080, label: 'Chat card · 1080×1080' },
  story: { width: 1080, height: 1920, label: 'Status / story · 1080×1920' },
};

export interface Fact {
  label: string;
  value: string;
  /** The medallion or portrait that stands for it. */
  picture?: string;
}

const running = (list: DashaPeriod[] | undefined, at: number) => list?.find((p) => Date.parse(p.start) <= at && at < Date.parse(p.end));

/** The facts on a card, in the order people read them. */
export function chartFacts(chart: Chart, knowledge?: Knowledge | null, at: number | null = Date.now()): Fact[] {
  const moon = chart.planets.find((p) => p.id === 'moon')!;
  const sun = chart.planets.find((p) => p.id === 'sun')!;
  const asc = signInfo(chart.ascendant.sign);
  const facts: Fact[] = [
    { label: 'Lagna', value: `${asc.name} (${asc.sanskrit}) ${Math.floor(chart.ascendant.degreeInSign)}°`, picture: rashiArt(chart.ascendant.sign, true) },
    { label: 'Moon sign', value: `${signInfo(moon.sign).name} (${signInfo(moon.sign).sanskrit})`, picture: rashiArt(moon.sign, true) },
    { label: 'Nakshatra', value: `${NAKSHATRAS[moon.nakshatra - 1].name}, pada ${moon.pada}`, picture: nakshatraArt(moon.nakshatra, true) },
    { label: 'Sun sign', value: `${signInfo(sun.sign).name} (sidereal)`, picture: rashiArt(sun.sign, true) },
  ];
  const md = at === null ? undefined : running(chart.dasha, at);
  if (md) {
    const ad = running(md.sub, at);
    facts.push({ label: 'Dasha now', value: `${PLANET_BY_ID[md.lord].name}${ad ? ` – ${PLANET_BY_ID[ad.lord].name}` : ''} (to ${new Date(ad?.end ?? md.end).getFullYear()})`, picture: grahaArt(md.lord).orb });
  }
  const yogas = [...new Set(knowledge?.report.yogas.filter((y) => y.strength !== 'weak').map((y) => y.name))].slice(0, 3);
  if (yogas.length) facts.push({ label: 'Yogas', value: yogas.join(', ') });
  return facts;
}

export interface CardOptions {
  format: CardFormat;
  style: ChartStyleId;
  theme?: ExportTheme;
  /** Hide the name on the card (the date, time and place still show). */
  hideName?: boolean;
  /** Printed at the foot, e.g. the site address. */
  site?: string;
  /** Leave out the dasha running today (for historical charts). */
  noDashaNow?: boolean;
}

const SERIF = "'Cormorant Garamond', Georgia, serif";

/** Where each part of a card goes, by format. */
const LAYOUT: Record<CardFormat, { chart: [number, number, number]; title: { x: number; y: number; size: number; room: number; small: number; anchor: 'start' | 'middle' }; facts: { x: number; y: number; cols: number; col: number; row: number; pic: number; size: number; lines: number }; foot: { x: number; y: number; size: number } }> = {
  og: { chart: [52, 45, 540], title: { x: 648, y: 100, size: 58, room: 500, small: 21, anchor: 'start' }, facts: { x: 648, y: 222, cols: 1, col: 500, row: 59, pic: 46, size: 25, lines: 1 }, foot: { x: 648, y: 594, size: 15 } },
  square: { chart: [262, 212, 556], title: { x: 540, y: 102, size: 66, room: 900, small: 23, anchor: 'middle' }, facts: { x: 74, y: 810, cols: 2, col: 480, row: 74, pic: 58, size: 28, lines: 1 }, foot: { x: 540, y: 1048, size: 17 } },
  story: { chart: [90, 372, 900], title: { x: 540, y: 206, size: 92, room: 900, small: 32, anchor: 'middle' }, facts: { x: 90, y: 1352, cols: 2, col: 465, row: 134, pic: 92, size: 37, lines: 2 }, foot: { x: 540, y: 1812, size: 25 } },
};

/** A complete SVG document for the card, at its pixel size. */
export function shareCardSvg(chart: Chart, knowledge: Knowledge | null | undefined, o: CardOptions): string {
  const { width: W, height: H } = CARD_SIZE[o.format];
  const { title, facts: F, foot, chart: [cx, cy, cs] } = LAYOUT[o.format];
  const theme = o.theme ?? 'dark';
  const P = PALETTES[theme];
  const name = (!o.hideName && chart.input.name?.trim()) || 'Vedic birth chart';
  const when = `${chart.input.date} · ${chart.input.time.slice(0, 5)}`;
  const place = chart.input.place;
  const facts = chartFacts(chart, knowledge, o.noDashaNow ? null : Date.now());
  const frame = (inset: number, stroke: string, width: number, opacity = 1) => `<rect x="${inset}" y="${inset}" width="${W - 2 * inset}" height="${H - 2 * inset}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-opacity="${opacity}"/>`;
  const wheel = Math.max(W, H) * 1.05;
  const parts: string[] = [
    `<rect width="${W}" height="${H}" fill="${P.page}"/>`,
    theme === 'dark' ? `<image href="${ART.nebula}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice"/><rect width="${W}" height="${H}" fill="#0c0626" opacity="0.42"/>` : '',
    // the gold zodiac behind everything, faint, turned to this chart's ascendant
    `<image href="${ART.wheelDisc}" x="${W - wheel * 0.62}" y="${H - wheel * 0.6}" width="${wheel}" height="${wheel}" opacity="${theme === 'dark' ? 0.17 : 0.13}" transform="rotate(${(chart.ascendant.longitude - 180).toFixed(1)} ${W - wheel * 0.12} ${H - wheel * 0.1})"/>`,
    frame(14, '#bf8a3a', 3), frame(14, '#ffe9b4', 0.8), frame(21, '#d9a650', 1, 0.45),
  ];

  // the name shrinks to fit its line (Cormorant averages about 0.46 em per character)
  const size = Math.min(title.size, title.room / (0.46 * Math.max(1, name.length)));
  const line = (y: number, text: string) => `<text x="${title.x}" y="${y}" text-anchor="${title.anchor}" font-size="${title.small}" fill="${P.muted}">${esc(text)}</text>`;
  parts.push(`<text x="${title.x}" y="${title.y}" text-anchor="${title.anchor}" font-family="${SERIF}" font-size="${size.toFixed(0)}" font-weight="600" fill="${P.text}">${esc(name)}</text>`,
    line(title.y + title.small * 1.75, when), line(title.y + title.small * 3.15, place.length > 44 ? `${place.slice(0, 43)}…` : place));

  parts.push(`<g transform="translate(${cx},${cy}) scale(${cs / 400})">${chartBody(chart, { style: o.style, theme, degrees: true })}</g>`);

  facts.forEach((fact, i) => {
    const x = F.x + (i % F.cols) * F.col;
    const y = F.y + Math.floor(i / F.cols) * F.row;
    const tx = x + F.pic + F.size * 0.65;
    const max = Math.floor((F.col - F.pic - F.size * 0.65) / (F.size * 0.46));
    const all = wrap(fact.value, max);
    const lines = all.slice(0, F.lines);
    if (all.length > lines.length) lines[lines.length - 1] += '…';
    const top = lines.length > 1 ? 0.2 : 0.34;
    parts.push(fact.picture
      ? `<image href="${fact.picture}" x="${x}" y="${y}" width="${F.pic}" height="${F.pic}"/>${fact.label === 'Dasha now' ? `<circle cx="${x + F.pic / 2}" cy="${y + F.pic / 2}" r="${F.pic / 2}" fill="none" stroke="#d6a04a" stroke-width="${F.pic * 0.055}"/>` : ''}`
      : `<circle cx="${x + F.pic / 2}" cy="${y + F.pic / 2}" r="${F.pic / 2 - 1}" fill="#1a1147" stroke="#d6a04a" stroke-width="${F.pic * 0.055}"/><path transform="translate(${x + F.pic / 2} ${y + F.pic / 2}) scale(${F.pic / 100})" d="M0-34L8-10L34 0L8 10L0 34L-8 10L-34 0L-8-10Z" fill="#ffe2a0"/>`,
      `<text x="${tx}" y="${(y + F.pic * top).toFixed(0)}" font-size="${(F.size * 0.56).toFixed(0)}" letter-spacing="1.4" fill="${P.accent}">${esc(fact.label.toUpperCase())}</text>`,
      ...lines.map((text, k) => `<text x="${tx}" y="${(y + F.pic * top + F.size * (0.98 + k)).toFixed(0)}" font-family="${SERIF}" font-size="${F.size}" font-weight="600" fill="${P.text}">${esc(text)}</text>`));
  });

  parts.push(`<text x="${foot.x}" y="${foot.y}" text-anchor="${title.anchor}" font-size="${foot.size}" fill="${P.faint}">${esc(`Jyotisha Explorer${o.site ? ` · ${o.site}` : ''}`)}</text>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Inter, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif">${parts.join('')}</svg>`;
}

/** A few lines of plain text to go with the card in a chat. */
export function shareText(chart: Chart, knowledge?: Knowledge | null, hideName = false): string {
  const name = (!hideName && chart.input.name?.trim()) || 'My';
  const facts = chartFacts(chart, knowledge);
  return [`${name === 'My' ? 'My' : `${name}'s`} Vedic birth chart`, ...facts.map((f) => `${f.label}: ${f.value}`)].join('\n');
}
