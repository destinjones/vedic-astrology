/**
 * A printable year: twelve months of life weather, the windows worth marking,
 * a calendar with every day in the colour of its score, and the sub-periods
 * that fall in the year. Short (three or four pages), so it is quick to make
 * and good to print and pin up.
 */
import { jsPDF } from 'jspdf';
import type { Engine, Chart as EngineChart } from '@vedic/engine';
import { activeDashas, buildTimeline, flattenDashas, SATURN_PHASE_TEXT, type DashaPeriod, type Timeline } from '@vedic/timing';
import { engineEphemeris, natalFromChart, scoredDashasFromChart } from '@vedic/timing/engine';
import type { BirthInput } from '../types/chart';
import { signInfo } from '../data/constants';
import { loadArt } from './assets';
import { heatLegend, monthCalendar, weatherChart, yearHead } from './charts';
import { ReportDoc } from './doc';
import { registerFonts } from './fonts';
import { scriptsIn } from './indic';
import { fromTiming, longDate, monthYear, shortDate } from './format';
import { C, CONTENT_W, F, MARGIN, PAGE } from './theme';
import { brandFooter, brandSub, type Brand } from './types';

const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const feel = (s: number) => (s >= 25 ? 'Strong' : s >= 10 ? 'Supportive' : s > -10 ? 'Mixed' : s > -25 ? 'Demanding' : 'Hard');
const feelColor = (s: number) => (s >= 10 ? C.good : s <= -10 ? C.bad : C.mixed);
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

export interface YearOptions {
  /** First month of the year shown; default this month */
  start?: Date;
}

export interface YearPdfOptions extends YearOptions {
  /** The astrologer's branding, printed at the top of the first page and the foot of every page. */
  brand?: Brand;
}

export interface YearData {
  start: Date;
  end: Date;
  timeline: Timeline;
  months: { start: Date; end: Date; avg: number; best: number; worst: number; dasha: DashaPeriod[]; events: string[]; /** Days of the month the events fall on, in the same order. */ days: number[] }[];
  periods: DashaPeriod[];
}

/** Everything the year PDF prints, computed separately so it can be tested without drawing. */
export function yearData(engine: Engine, ec: EngineChart, opts: YearOptions = {}): YearData {
  const now = opts.start ?? new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(start.getUTCFullYear() + 1, start.getUTCMonth(), 1));
  const natal = natalFromChart(ec);
  const dashas = scoredDashasFromChart(ec, natal);
  const eph = engineEphemeris(engine, { ayanamsa: ec.meta.ayanamsa, nodeType: ec.meta.nodeType });
  const timeline = buildTimeline(eph, natal, { dashas, from: start, to: end, stepDays: 2 });

  const months: YearData['months'] = [];
  for (let i = 0; i < 12; i++) {
    const a = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1));
    const b = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i + 1, 1));
    const pts = timeline.series.filter((p) => p.date >= a && p.date < b);
    const vals = pts.map((p) => p.combined);
    const avg = vals.length ? Math.round(vals.reduce((s, v) => s + v, 0) / vals.length) : 0;
    const found: { at: Date; text: string }[] = [];
    const when = (d: Date) => `${d.getUTCDate()} ${MON[d.getUTCMonth()].slice(0, 3)}`;
    for (const g of timeline.ingresses) {
      if (g.date >= a && g.date < b) found.push({ at: g.date, text: `${g.planet} enters ${signInfo(g.toSign + 1).name}${g.retrograde ? ' (retrograde)' : ''}, ${when(g.date)}` });
    }
    for (const r of timeline.retrogrades) {
      if (r.stationRetrograde >= a && r.stationRetrograde < b) found.push({ at: r.stationRetrograde, text: `${r.planet} turns retrograde, ${when(r.stationRetrograde)}` });
      if (r.stationDirect && r.stationDirect >= a && r.stationDirect < b) found.push({ at: r.stationDirect, text: `${r.planet} turns direct, ${when(r.stationDirect)}` });
    }
    for (const d of flattenDashas(dashas, 2)) {
      if (d.start >= a && d.start < b) found.push({ at: d.start, text: `${d.path.join('–')} antardasha begins, ${when(d.start)}` });
    }
    found.sort((p, q) => p.at.getTime() - q.at.getTime());
    months.push({
      start: a, end: b, avg,
      best: vals.length ? Math.max(...vals) : 0,
      worst: vals.length ? Math.min(...vals) : 0,
      dasha: activeDashas(dashas, new Date((a.getTime() + b.getTime()) / 2)),
      events: found.map((f) => f.text),
      days: found.map((f) => f.at.getUTCDate()),
    });
  }
  const periods = flattenDashas(dashas, 3).filter((p) => p.end > start && p.start < end);
  return { start, end, timeline, months, periods };
}

export async function generateYearPdf(engine: Engine, ec: EngineChart, input: BirthInput, opts: YearPdfOptions = {}): Promise<Blob> {
  const y = yearData(engine, ec, opts);
  const brand = opts.brand?.name?.trim() ? opts.brand : undefined;
  const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  const indic = await registerFonts(pdf, scriptsIn(input.name, input.place, brand?.name, brand?.practice, brand?.tagline, brand?.contact));
  const name = input.name?.trim() || longDate(input.date);
  const art = await loadArt(ec.ascendant.longitude);
  const doc = new ReportDoc(pdf, brand ? `${brand.name}  ·  for ${name}` : `${name}  ·  the year ahead`, indic, { footer: brand ? brandFooter(brand) : undefined, art });
  const last = new Date(y.end.getTime() - 86_400_000);
  const range = `${monthYear(y.start)} to ${monthYear(last)}`;
  const y0 = y.start.getUTCFullYear();
  const y1 = last.getUTCFullYear();

  doc.picturePage();
  doc.setRunning('The year ahead');
  const cur = y.months[0].dasha;
  yearHead(doc, art.sky, {
    title: y0 === y1 ? String(y0) : `${y0} to ${y1}`,
    kicker: input.name?.trim() ? `The year ahead for ${input.name.trim()}` : 'The year ahead',
    lord: cur.length ? fromTiming(cur[0].lord) : 'sun',
    subs: y.months.flatMap((m) => m.dasha.slice(1, 2)).map((d) => fromTiming(d.lord)),
    months: y.months.map((m) => ({ label: MON[m.start.getUTCMonth()].slice(0, 3), v: m.avg })),
  });
  if (brand) brandStrip(doc, brand);
  const moon = signInfo(Math.floor(ec.planets.moon.longitude / 30) + 1).name;
  const lagna = signInfo(Math.floor(ec.ascendant.longitude / 30) + 1).name;
  doc.facts([
    ['Born', `${longDate(input.date)}, ${input.time.slice(0, 5)}`],
    ['Place', input.place || '—'],
    ['Rising sign and Moon', `${lagna} rising, Moon in ${moon}`],
    ['Periods now', cur.map((d) => d.lord).join(', ') || '—'],
  ], 2, { size: 13 });
  doc.y += 4;
  doc.h3('The shape of the year', { keep: 240 });
  doc.para('Above the line is supportive, below it is demanding. About 60% of the score comes from the Vimshottari periods running and 40% from the moving planets, measured against your own long-run baseline.', { color: C.muted });

  const wy = doc.y + 20;
  const pts = y.timeline.series.map((p) => ({ t: p.date.getTime(), v: p.combined }));
  const bands = y.timeline.saturn.sadeSati.map((s) => ({ from: s.start.getTime(), to: s.end.getTime(), label: 'Sade Sati' }));
  const wh = 148;
  weatherChart(doc, pts, MARGIN.left + 8, wy, CONTENT_W - 16, wh, { today: Date.now(), bands, months: true });
  doc.y = wy + wh + 40;

  const { windows } = y.timeline;
  doc.h3('Windows worth marking', { keep: 90 });
  if (windows.length) {
    doc.table(
      [
        { header: 'When', width: 0.27, font: F.sansBold },
        { header: 'Feel', width: 0.17 },
        { header: 'Periods', width: 0.16 },
        { header: 'Main drivers', width: 0.4 },
      ],
      windows.map((w) => [
        `${shortDate(w.start)} to ${shortDate(w.end)}`,
        { text: w.tone === 'favourable' ? 'Supportive' : 'Demanding', dot: w.tone === 'favourable' ? C.good : C.bad },
        { text: '', orbs: w.dashaPath.map(fromTiming) },
        w.drivers.slice(1).join('; ') || w.drivers[0] || '',
      ]),
    );
  } else {
    doc.para('No stretch of three weeks or more stands out clearly this year: the months run close to your usual baseline.');
  }

  calendarPage(doc, y, range);

  doc.h2('Periods in the year', { kicker: 'Vimshottari pratyantardashas', keep: 160 });
  doc.para('The third-level periods that run during the year, with how well the planet that rules each one works for your chart. The finer sookshma and prana levels are in the app.', { color: C.muted });
  const now = Date.now();
  doc.table(
    [
      { header: 'From', width: 0.2 },
      { header: 'To', width: 0.2 },
      { header: 'Great, sub and third period', width: 0.38 },
      { header: 'How it reads', width: 0.22 },
    ],
    y.periods.map((p) => {
      const fill = p.start.getTime() <= now && now < p.end.getTime() ? C.goldPale : undefined;
      return [
        { text: shortDate(p.start), fill }, { text: shortDate(p.end), fill },
        { text: p.path.join(', '), orbs: p.path.map(fromTiming), font: F.sansBold, fill },
        { text: `${feel(p.score)} (${signed(p.score)})`, dot: feelColor(p.score), fill },
      ];
    }),
  );

  const sat = y.timeline.saturn.phases.filter((p) => p.end > y.start && p.start < y.end);
  if (sat.length) {
    doc.callout({
      icon: 'saturn', title: 'Saturn this year', edge: C.mixed, tint: C.mixedPale,
      body: sat.map((p) => `${shortDate(p.start)} to ${shortDate(p.end)}: ${SATURN_PHASE_TEXT[p.kind]}`),
    });
  }

  doc.callout({
    label: 'Please read',
    body: 'A traditional reading for reflection and planning, not a prediction you can rely on, and not medical, legal or financial advice. The scores weigh classical rules in this site’s own way. A birth time a few minutes off moves the dasha dates by days or weeks.',
    edge: C.mixed,
  });
  doc.para(`${brand ? `Prepared by ${brand.name}${brand.practice ? `, ${brand.practice}` : ''}. ` : ''}Made with Jyotisha Explorer, free and open source (AGPL-3.0). Positions from the Swiss Ephemeris.`, { size: 7.6, color: C.muted });
  doc.finish();
  pdf.setProperties({ title: `${name} · the year ahead (${range})`, creator: 'Jyotisha Explorer', subject: 'Vedic yearly timeline', ...(brand ? { author: brand.name } : {}) });
  return pdf.output('blob');
}

/** The page to pin up: twelve small calendars, every day in the colour of its score, with what happens that month under each. */
function calendarPage(doc: ReportDoc, y: YearData, range: string) {
  doc.newPage();
  doc.h2('Your year, day by day', { kicker: range });
  doc.para('Every day in the colour of its score. An outlined day has an event, listed under its month.', { color: C.muted, after: 4 });
  heatLegend(doc, PAGE.w / 2, doc.y + 4);
  const top = doc.y + 26;
  const gap = 18;
  const w = (CONTENT_W - gap * 2) / 3;
  const rh = (PAGE.h - MARGIN.bottom + 6 - top) / 4;
  y.months.forEach((m, i) => {
    const x = MARGIN.left + (i % 3) * (w + gap);
    const my = top + Math.floor(i / 3) * rh;
    doc.line(MON[m.start.getUTCMonth()], x, my, { font: F.serifBold, size: 15, color: C.ink });
    doc.line(`${feel(m.avg)} (${signed(m.avg)})`, x + w, my + 5, { font: F.sans, size: 7.4, color: C.muted, align: 'right' });
    const score = (day: number) => {
      const t = m.start.getTime() + (day - 0.5) * 864e5;
      let best: { d: number; v: number } | null = null;
      for (const p of y.timeline.series) { const d = Math.abs(p.date.getTime() - t); if (!best || d < best.d) best = { d, v: p.combined }; }
      return best?.v ?? null;
    };
    // as many events as the row has room for, and a ring only round the days that are explained
    const weeks = Math.ceil((m.start.getUTCDay() + (m.end.getTime() - m.start.getTime()) / 864e5) / 7);
    const lines = m.events.map((e) => doc.wrap(e, w, F.sans, 6.6)[0]).slice(0, Math.max(1, Math.floor((rh - 42 - weeks * 13.8) / 8.4)));
    const h = monthCalendar(doc, m.start, score, x, my + 21, w, { ringed: m.days.slice(0, lines.length) });
    lines.forEach((ln, k) => doc.line(ln, x, my + 23 + h + k * 8.4, { font: F.sans, size: 6.6, color: C.body }));
  });
  doc.y = PAGE.h - MARGIN.bottom;
}

/** The astrologer's logo, name, practice and contact across the top of the first page. */
function brandStrip(doc: ReportDoc, brand: Brand) {
  const { pdf } = doc;
  let x = MARGIN.left;
  const top = doc.y;
  let h = 30;
  if (brand.logo) {
    const props = pdf.getImageProperties(brand.logo);
    const k = Math.min(90 / props.width, 40 / props.height);
    pdf.addImage(brand.logo, props.fileType || 'PNG', x, top, props.width * k, props.height * k, 'brand-logo', 'FAST');
    x += props.width * k + 12;
    h = Math.max(h, props.height * k);
  }
  doc.line(brand.name, x, top + 2, { font: F.serifBold, size: 14, color: C.ink });
  const sub = brandSub(brand);
  if (sub) doc.line(sub, x, top + 19, { font: F.serifItalic, size: 9.5, color: C.muted });
  if (brand.contact) doc.line(brand.contact, x, top + (sub ? 33 : 20), { font: F.sans, size: 7.4, color: C.muted });
  if (sub && brand.contact) h = Math.max(h, 42);
  doc.y = top + h + 10;
  doc.stroke(C.rule, 0.5).pdf.line(MARGIN.left, doc.y, PAGE.w - MARGIN.right, doc.y);
  doc.y += 16;
}

export async function downloadYearPdf(engine: Engine, ec: EngineChart, input: BirthInput, opts: YearPdfOptions = {}) {
  const blob = await generateYearPdf(engine, ec, input, opts);
  const who = (input.name?.trim() || input.date).replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  const start = opts.start ?? new Date();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${who}-year-${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, '0')}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
