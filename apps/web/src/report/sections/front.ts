import { NAKSHATRAS, signInfo } from '../../data/constants';
import { wheelWithPlanets } from '../charts';
import type { ReportDoc, TocEntry } from '../doc';
import { longDate } from '../format';
import { C, CONTENT_W, F, MARGIN, PAGE } from '../theme';
import { brandSub, type ReportContext } from '../types';

/** The gold double line around the cover and the back cover. */
export function coverFrame(doc: ReportDoc) {
  const { pdf } = doc;
  doc.stroke(C.goldLight, 0.9).pdf.rect(20, 20, PAGE.w - 40, PAGE.h - 40, 'S');
  doc.stroke(C.goldMid, 0.4);
  pdf.rect(25, 25, PAGE.w - 50, PAGE.h - 50, 'S');
  for (const [cx, cy] of [[20, 20], [PAGE.w - 20, 20], [20, PAGE.h - 20], [PAGE.w - 20, PAGE.h - 20]]) {
    doc.fill(C.night).pdf.circle(cx, cy, 9, 'F');
    doc.glyph('nakshatras', 17, cx, cy, 17, C.goldLight, C.night);
  }
}

/**
 * The person's own sky on the gold wheel, their name, and the three signs that matter most. `kind` is the line above the name;
 * `b` is how far the night runs past the page when the cover is part of a printer's sheet.
 */
export async function coverArt(doc: ReportDoc, ctx: ReportContext, o: { kind: string; top: string; foot: string; b?: number }) {
  const { chart, art } = ctx;
  const { b = 0 } = o;
  const { pdf } = doc;
  const cx = PAGE.w / 2;
  doc.cover(art.sky, -b, -b, PAGE.w + 2 * b, PAGE.h + 2 * b);
  coverFrame(doc);

  const brand = ctx.brand;
  let top = 62;
  if (brand) {
    let by = 42;
    if (brand.logo) {
      const props = pdf.getImageProperties(brand.logo);
      const k = Math.min(120 / props.width, 50 / props.height);
      const lw = props.width * k;
      const lh = props.height * k;
      pdf.addImage(brand.logo, props.fileType || 'PNG', cx - lw / 2, by, lw, lh, 'brand-logo', 'FAST');
      by += lh + 9;
    }
    doc.line(brand.name.toUpperCase(), cx, by, { font: F.sansBold, size: 8.4, color: '#FFFFFF', charSpace: 2.2, align: 'center' });
    if (brandSub(brand)) doc.line(brandSub(brand), cx, by + 14, { font: F.serifItalic, size: 12, color: C.goldLight, align: 'center' });
    top = by + (brandSub(brand) ? 38 : 24);
  } else doc.line(o.top.toUpperCase(), cx, 42, { font: F.sansBold, size: 7.4, color: C.goldLight, charSpace: 2.4, align: 'center' });

  const named = !!chart.input.name?.trim();
  const title = named ? chart.input.name!.trim() : longDate(chart.input.date);
  const size = doc.wrap(title, PAGE.w - 110, F.serifBold, 54).length > 1 ? 42 : 54;
  const lines = doc.wrap(title, PAGE.w - 110, F.serifBold, size).slice(0, 2);
  // the words are set up from the foot of the page, and the wheel takes the room above them
  const words = PAGE.h - 268 - lines.length * size * 1.02;
  const R = Math.min(238, (words - 14 - top) / 2);
  const cy = top + (words - 14 - top) / 2;
  doc.halo(cx, cy, R * 0.98, R * 1.24, '#FFC766', 0.016);
  wheelWithPlanets(doc, chart, art.wheel, cx, cy, R);

  let y = words;
  doc.line(o.kind, cx, y, { font: F.serifItalic, size: 19, color: C.goldLight, align: 'center' });
  y += 25;
  lines.forEach((ln, i) => doc.line(ln, cx, y + i * size * 1.02, { font: F.serifBold, size, color: '#FFFFFF', align: 'center' }));
  y += lines.length * size * 1.02 + 11;
  doc.ornament(cx, y, 92, C.goldLight);
  y += 13;
  doc.line(`${named ? `${longDate(chart.input.date)}  ·  ` : ''}${chart.input.time}  ·  ${chart.input.place}`, cx, y, { font: F.sans, size: 9.4, color: '#FFFFFF', align: 'center', charSpace: 0.2 });

  // three medallions: lagna, moon sign, janma nakshatra
  const moon = chart.planets.find((p) => p.id === 'moon')!;
  const meds = await Promise.all([art.rashi(chart.ascendant.sign), art.rashi(moon.sign), art.nakshatra(moon.nakshatra)]);
  const labels: [string, string][] = [
    ['Rising sign', `${signInfo(chart.ascendant.sign).name}`],
    ['Moon sign', `${signInfo(moon.sign).name}`],
    ['Birth star', `${NAKSHATRAS[moon.nakshatra - 1].name}`],
  ];
  const r = 37;
  const my = PAGE.h - 163;
  meds.forEach((m, i) => {
    const mx = cx + (i - 1) * 150;
    doc.halo(mx, my, r, r * 1.35, '#FFC766', 0.012);
    doc.medal(m, mx, my, r);
    doc.line(labels[i][0].toUpperCase(), mx, my + r + 9, { font: F.sansBold, size: 6.8, color: C.goldLight, charSpace: 1.5, align: 'center' });
    doc.line(labels[i][1], mx, my + r + 20, { font: F.serifBold, size: 15, color: '#FFFFFF', align: 'center' });
  });

  if (brand?.contact) doc.line(brand.contact, cx, PAGE.h - 58, { font: F.sans, size: 7.6, color: C.starlight, align: 'center', charSpace: 0.3 });
  doc.line(o.foot, cx, PAGE.h - 45, { font: F.sans, size: 7, color: '#B9B6CC', align: 'center', charSpace: 0.4 });
}

export async function cover(doc: ReportDoc, ctx: ReportContext) {
  const { brand } = ctx;
  const named = !!ctx.chart.input.name?.trim();
  doc.coverPage();
  await coverArt(doc, ctx, {
    top: 'Jyotisha  ·  A Vedic birth chart report',
    kind: named ? 'The birth chart of' : 'The birth chart for',
    foot: `${brand ? `${ctx.consultation ? 'A consultation summary prepared' : 'Prepared'} by ${brand.name}` : 'Sidereal zodiac'}  ·  ${ctx.engineChart.meta.ayanamsaName} ayanamsa  ·  ${longDate(ctx.now)}`,
  });
}

/** Page 2 is reserved for the contents and filled in at the end, when page numbers are known. */
export function reserveContents(doc: ReportDoc) {
  doc.newPage();
  doc.setRunning('Contents');
  return doc.page;
}

/** Chapters with their pictures in two columns a page, over as many pages as were kept for them. Every line is a link. */
export function drawContents(doc: ReportDoc, ...pages: number[]) {
  const cx = PAGE.w / 2;
  const header = 96;
  doc.pdf.setPage(pages[0]);
  const y0 = MARGIN.top + 8;
  doc.line('CONTENTS', cx, y0, { font: F.sansBold, size: 7.5, color: C.gold, charSpace: 2.4, align: 'center' });
  doc.line('What is inside', cx, y0 + 15, { font: F.serifBold, size: 36, color: C.ink, align: 'center' });
  doc.ornament(cx, y0 + 64, 60, C.goldMid);

  const groups: { head?: TocEntry; subs: TocEntry[] }[] = [];
  for (const e of doc.toc) {
    if (e.level === 1) groups.push({ head: e, subs: [] });
    else (groups.length ? groups[groups.length - 1] : (groups.push({ subs: [] }), groups[0])).subs.push(e);
  }
  const gap = 30;
  const w = (CONTENT_W - gap) / 2;
  const thumb = { w: 64, h: 46 };
  const room = PAGE.h - MARGIN.bottom - MARGIN.top;
  // the columns in reading order; the first two start below the title
  const starts = pages.flatMap((_, p) => [p, p]).map((p) => (p === 0 ? header : 6));
  const plan = (sub: number, min: number) => {
    const hs = groups.map((g) => (g.head ? min : 0) + g.subs.length * sub + 13);
    // fill the columns in order so that the tallest is as short as it can be
    let lo = 0;
    let hi = hs.reduce((a, b) => a + b, header);
    const cut = (limit: number) => {
      const cols: number[][] = starts.map(() => []);
      let c = 0;
      let used = starts[0];
      for (const [i, h] of hs.entries()) {
        while (used + h > limit && (cols[c].length || used + h > limit)) { if (++c >= starts.length) return null; used = starts[c]; }
        cols[c].push(i);
        used += h;
      }
      return cols;
    };
    for (let k = 0; k < 24; k++) { const mid = (lo + hi) / 2; if (cut(mid)) hi = mid; else lo = mid; }
    return { cols: cut(hi)!, tall: hi, sub, min };
  };
  const p = [plan(15.5, 58), plan(14, 56), plan(12.6, 52), plan(11.4, 46), plan(10, 40)].find((q) => q.tall <= room) ?? plan(9, 36);
  const fs = Math.min(9.2, p.sub * 0.66);
  p.cols.forEach((col, c) => {
    doc.pdf.setPage(pages[Math.floor(c / 2)]);
    const x = MARGIN.left + (c % 2) * (w + gap);
    const link = (lx: number, top: number, h: number, to: number) => doc.pdf.link(lx, top, x + w - lx, h, { pageNumber: to });
    let top = MARGIN.top + starts[c];
    for (const g of col.map((i) => groups[i])) {
      const tx = x + thumb.w + 12;
      if (g.head) {
        const { head } = g;
        const h = Math.min(thumb.h, p.min - 8);
        const tw = (thumb.w * h) / thumb.h;
        if (head.art) doc.cover(head.art, x, top, tw, h, 5);
        else doc.fill(C.night).pdf.roundedRect(x, top, tw, h, 5, 5, 'F');
        doc.stroke(C.goldMid, 0.7).pdf.roundedRect(x, top, tw, h, 5, 5, 'S');
        const pageW = doc.width(String(head.page), F.serifBold, 14) + 10;
        const lines = doc.wrap(head.title, w - thumb.w - 12 - pageW, F.serifBold, 15.5).slice(0, 2);
        const up = head.numeral ? 11 : 0;
        const ty = top + (h - lines.length * 16 - up) / 2;
        if (head.numeral) doc.line(`CHAPTER ${head.numeral}`, tx, ty, { font: F.sansBold, size: 6.2, color: C.gold, charSpace: 1.1 });
        lines.forEach((ln, i) => doc.line(ln, tx, ty + up + i * 16, { font: F.serifBold, size: 15.5, color: C.ink }));
        doc.line(String(head.page), x + w, ty + up + 1, { font: F.serifBold, size: 14, color: C.gold, align: 'right' });
        link(x, top, h, head.page);
        top += p.min;
      }
      for (const e of g.subs) {
        const sx = g.head ? tx : x;
        // a long heading is set a little smaller before it is ever cut
        const avail = x + w - sx - 22;
        const size = Math.max(fs * 0.8, Math.min(fs, (fs * avail) / doc.width(e.title, F.sans, fs)));
        const t = doc.wrap(e.title, avail + 1, F.sans, size)[0];
        doc.line(t, sx, top + (fs - size) * 0.7, { font: F.sans, size, color: C.body });
        const from = sx + doc.width(t, F.sans, size) + 5;
        const to = x + w - doc.width(String(e.page), F.sans, fs) - 5;
        if (to > from) {
          doc.stroke(C.faint, 0.5).pdf.setLineDashPattern([0.6, 2.6], 0);
          doc.pdf.line(from, top + fs * 0.78, to, top + fs * 0.78);
          doc.pdf.setLineDashPattern([], 0);
        }
        doc.line(String(e.page), x + w, top, { font: F.sans, size: fs, color: C.muted, align: 'right' });
        link(sx, top - 1, p.sub, e.page);
        top += p.sub;
      }
      top += 13;
    }
  });
}

/** Rising sign, Moon sign and birth star in a row, each with its medallion. */
export async function threeSigns(doc: ReportDoc, ctx: ReportContext) {
  const { chart, art } = ctx;
  const moon = chart.planets.find((p) => p.id === 'moon')!;
  const items = [
    { img: await art.rashi(chart.ascendant.sign), label: 'Rising sign', value: signInfo(chart.ascendant.sign).name, sub: signInfo(chart.ascendant.sign).sanskrit },
    { img: await art.rashi(moon.sign), label: 'Moon sign', value: signInfo(moon.sign).name, sub: signInfo(moon.sign).sanskrit },
    { img: await art.nakshatra(moon.nakshatra), label: 'Birth star', value: NAKSHATRAS[moon.nakshatra - 1].name, sub: `pada ${moon.pada}` },
  ];
  const gap = 12;
  const w = (CONTENT_W - gap * 2) / 3;
  const h = 78;
  doc.ensure(h + 12);
  const top = doc.y;
  items.forEach((it, i) => {
    const x = MARGIN.left + i * (w + gap);
    doc.card(x, top, w, h);
    doc.medal(it.img, x + 38, top + h / 2, 28);
    const size = Math.min(16, (16 * (w - 82)) / Math.max(1, doc.width(it.value, F.serifBold, 16)));
    doc.line(it.label.toUpperCase(), x + 75, top + 20, { font: F.sansBold, size: 6.4, color: C.gold, charSpace: 1 });
    doc.line(it.value, x + 75, top + 31, { font: F.serifBold, size, color: C.ink });
    doc.line(it.sub, x + 75, top + 51, { font: F.sans, size: 8, color: C.muted });
  });
  doc.y = top + h + 14;
}

/** Numbered steps: a gold disc, a few words in bold, and a sentence. */
export function steps(doc: ReportDoc, items: [string, string][], size = 9.4) {
  items.forEach(([lead, text], i) => {
    const h = doc.height(() => { doc.para(lead, { font: F.serifBold, size: 13.5, leading: 1.2, after: 1 }); doc.para(text, { size, after: 0 }); }, doc.w - 40);
    doc.ensure(Math.max(28, h));
    const top = doc.y;
    doc.disc(doc.x + 14, top + 14, 12, String(i + 1));
    doc.within(doc.x + 40, doc.w - 40, () => {
      doc.para(lead, { font: F.serifBold, size: 13.5, color: C.ink, leading: 1.2, after: 1 });
      doc.para(text, { size, after: 0 });
    });
    doc.y = top + Math.max(28, h) + 9;
  });
}

export function welcome(doc: ReportDoc, ctx: ReportContext) {
  doc.newPage();
  doc.setRunning('Welcome');
  const named = ctx.chart.input.name?.trim();
  doc.label('Before you begin');
  doc.para(named ? `Dear ${named.split(' ')[0]},` : 'Welcome,', { font: F.serifBold, size: 32, color: C.ink, leading: 1.2, after: 6 });
  doc.dropCap(
    'This report is a map of the sky at the moment you were born, read through Jyotisha, the astrology of India. Jyotisha means "the science of light". For more than two thousand years its astrologers have read a birth chart as a picture of the karma a person arrives with: the gifts that come easily, the lessons that keep returning, and the seasons of life when each of them ripens.',
    { size: 12.4, leading: 1.46, after: 7 },
  );
  doc.para(
    'Every placement in these pages is calculated from your birth date, time and place with the Swiss Ephemeris, the same astronomical engine used by professional astrologers, in the sidereal zodiac that Vedic astrology uses. Every reading comes with the reason it applies to you, so you can check it against the chart yourself.',
    { font: F.serif, size: 12.4, leading: 1.46, after: 8 },
  );
  doc.h3('How to read this report', { size: 18 });
  steps(doc, [
    ['Start with your chart at a glance', 'The rising sign, the Moon and your birth star are the three pillars every other reading rests on.'],
    ['Meet your nine planets', 'Read each planet in its sign (how it behaves), its house (where in life it acts) and its star (the deeper motive behind it).'],
    ['Look for yogas and doshas', 'Yogas are combinations that lift a chart, doshas are combinations that ask for care. Both name the planets and houses involved.'],
    ['Turn the chart into a calendar', 'The later chapters show which planet is running your life now, and which months ahead look supportive or demanding.'],
    ['Look up any word you do not know', 'New words are explained in the boxes headed "Understanding", and again in the glossary at the back.'],
  ]);
  doc.callout({
    label: 'A note on free will', edge: C.good, tint: C.goodPale,
    body: 'Jyotisha describes tendencies and timing, not fixed fate. A chart shows the field you play on, not the moves you make. Read the challenging parts as weather to prepare for, and the supportive parts as tailwinds worth using.',
  });
  doc.facts([
    ['Date of birth', longDate(ctx.chart.input.date)],
    ['Time of birth', `${ctx.chart.input.time} (${ctx.engineChart.meta.timezone})`],
    ['Place', ctx.chart.input.place],
  ], 3, { size: 12 });
}
