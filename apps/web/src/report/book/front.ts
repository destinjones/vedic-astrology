import { PLANET_BY_ID } from '../../data/constants';
import type { ReportDoc } from '../doc';
import { fromTiming, longDate, monthYear } from '../format';
import { C, CONTENT_W, F, MARGIN, PAGE } from '../theme';
import { astrologerNote, type BookContext, prose } from './common';
import { lines, paragraphs } from './draft';
import { brandSub } from '../types';
import { coverArt, steps, threeSigns } from '../sections/front';

const named = (ctx: BookContext) => ctx.chart.input.name?.trim() || '';
const first = (ctx: BookContext) => named(ctx).split(/\s+/)[0] || '';

/**
 * The front cover, drawn with the trim's top-left at the origin. `b` is how far
 * the background runs past the trim (the bleed), so the same art serves the
 * screen edition's first page and the print cover spread.
 */
export const frontCover = (doc: ReportDoc, ctx: BookContext, b = 0) => coverArt(doc, ctx, {
  b, top: 'Jyotisha  ·  Vedic astrology', kind: ctx.draft.title || 'The Life Chart Book',
  foot: ctx.brand ? `Prepared by ${ctx.brand.name}` : 'A personal book of the birth chart',
});

/** Title page (a right-hand page) and its back: the birth details and how they were calculated. */
export async function titlePages(doc: ReportDoc, ctx: BookContext) {
  doc.plainPage();
  const moon = ctx.chart.planets.find((p) => p.id === 'moon')!;
  doc.medal(await ctx.art.nakshatra(moon.nakshatra), PAGE.w / 2, 206, 62);
  let y = 306;
  doc.line((ctx.draft.title || 'The Life Chart Book').toUpperCase(), PAGE.w / 2, y, { font: F.sansBold, size: 8, color: C.gold, charSpace: 3, align: 'center' });
  y += 26;
  const title = named(ctx) || longDate(ctx.chart.input.date);
  const tl = doc.wrap(title, CONTENT_W, F.serifBold, 48);
  tl.slice(0, 2).forEach((ln, i) => doc.line(ln, PAGE.w / 2, y + i * 50, { font: F.serifBold, size: 48, color: C.ink, align: 'center' }));
  y += Math.min(2, tl.length) * 50 + 14;
  doc.ornament(PAGE.w / 2, y, 70);
  y += 22;
  doc.line('A birth chart read through Jyotisha, the astrology of India,', PAGE.w / 2, y, { font: F.serifItalic, size: 14, color: C.body, align: 'center' });
  doc.line('with the teaching behind every reading', PAGE.w / 2, y + 19, { font: F.serifItalic, size: 14, color: C.body, align: 'center' });
  if (ctx.brand) {
    doc.line('PREPARED BY', PAGE.w / 2, PAGE.h - 190, { font: F.sansBold, size: 6.8, color: C.muted, charSpace: 2, align: 'center' });
    doc.line(ctx.brand.name, PAGE.w / 2, PAGE.h - 174, { font: F.serifBold, size: 20, color: C.ink, align: 'center' });
    if (brandSub(ctx.brand)) doc.line(brandSub(ctx.brand), PAGE.w / 2, PAGE.h - 148, { font: F.serifItalic, size: 12, color: C.muted, align: 'center' });
  }
  doc.line(longDate(ctx.now), PAGE.w / 2, PAGE.h - 110, { font: F.sans, size: 8, color: C.muted, align: 'center', charSpace: 0.5 });

  // the verso: particulars, like a book's copyright page
  doc.plainPage();
  const m = ctx.engineChart.meta;
  const i = ctx.chart.input;
  doc.y = PAGE.h - 372;
  doc.label('Calculated for');
  doc.facts([
    ['Name', named(ctx) || '—'],
    ['Born', `${longDate(i.date)}, ${i.time}`],
    ['Place', i.place],
  ], 3, { size: 12.5 });
  doc.para(`Latitude ${i.latitude.toFixed(4)}°, longitude ${i.longitude.toFixed(4)}°, ${m.timezone}. Universal time ${m.utc.replace('T', ' ').slice(0, 16)}. Sidereal zodiac, ${m.ayanamsaName} ayanamsa ${ctx.chart.meta.ayanamsaValue.toFixed(4)}°. Whole-sign houses, ${m.nodeType === 'true' ? 'true' : 'mean'} lunar nodes, Vimshottari dashas with a 365.25-day year. Positions from the Swiss Ephemeris.${m.localMeanTime ? ' The birth predates standard time in this zone, so local mean time was used.' : ''}`, { size: 8.2, color: C.muted, after: 14 });
  doc.para(`Prepared ${longDate(ctx.now)}${ctx.brand ? ` by ${ctx.brand.name}${ctx.brand.practice ? `, ${ctx.brand.practice}` : ''}${ctx.brand.contact ? ` (${ctx.brand.contact})` : ''}` : ''} with Jyotisha Explorer, a free and open-source Vedic astrology toolkit. The calculations and readings were made in a web browser; nothing about this chart was sent anywhere to make this book.`, { size: 8.2, color: C.muted, after: 14 });
  doc.para('This book is for reflection and education. It is not medical, legal, financial or psychological advice. A birth time a few minutes out can move the ascendant degree, the divisional charts and the dasha dates, so check the time on your birth record if you can.', { size: 8.2, color: C.muted });
}

export function dedication(doc: ReportDoc, ctx: BookContext) {
  const text = paragraphs(ctx.draft.dedication);
  if (!text.length) return;
  doc.toRecto();
  doc.plainPage();
  doc.y = 280;
  doc.ornament(PAGE.w / 2, doc.y, 30);
  doc.y += 30;
  for (const p of text) doc.para(p, { font: F.serifItalic, size: 16, leading: 1.45, color: C.ink, align: 'center', x: MARGIN.left + 50, width: CONTENT_W - 100, after: 10 });
  if (ctx.by) doc.para(`— ${ctx.by}`, { font: F.serif, size: 12, color: C.muted, align: 'center', after: 0 });
}

/** Two pages for the contents, filled in at the end when every page number is known. */
export function reserveContents(doc: ReportDoc) {
  doc.toRecto();
  doc.newPage();
  doc.setRunning('Contents');
  const a = doc.page;
  doc.newPage();
  doc.setRunning('Contents');
  return [a, doc.page] as const;
}

const DEFAULT_LETTER = [
  'This book is yours to keep. It holds a map of the sky at the moment you were born, read through Jyotisha, the astrology of India, whose name means "the science of light". For more than two thousand years its astrologers have read a birth chart as a picture of the karma a person arrives with: the gifts that come easily, the lessons that return, and the seasons of life in which each of them ripens.',
  'It is written to teach as it goes. Each chapter first explains an idea of the tradition, in plain words, and then shows what it means in your own chart, with the reason it applies to you and, where there is one, the classical text it comes from. You do not need to know any astrology to begin. By the last page you should be able to look at your own chart and see why it says what it says.',
  'Read it slowly, and come back to it. The forecast chapters are meant to be reopened each year, and the ruled pages are for your own notes: what you notice, what proves true, and what you would ask next time.',
];

export async function letter(doc: ReportDoc, ctx: BookContext) {
  doc.toRecto();
  doc.newPage();
  doc.setRunning(ctx.by ? `A letter from ${ctx.by}` : 'Before you begin');
  doc.y += 14;
  doc.label(ctx.by ? `A letter from ${ctx.by}` : 'Before you begin');
  doc.para(first(ctx) ? `Dear ${first(ctx)},` : 'Dear reader,', { font: F.serifBold, size: 34, color: C.ink, leading: 1.2, after: 12 });
  const own = paragraphs(ctx.draft.letter);
  const [open, ...rest] = own.length ? own : DEFAULT_LETTER;
  if (open.length > 160) doc.dropCap(open, { size: 13.4, leading: 1.5, after: 10 }); else prose(doc, [open], { size: 13.4 });
  prose(doc, rest, { size: 13.4 });
  if (ctx.brand) {
    doc.y += 10;
    doc.para(ctx.brand.name, { font: F.serifItalic, size: 21, color: C.ink, leading: 1.2, after: 3 });
    if (ctx.brand.contact) doc.para(ctx.brand.contact, { size: 8.4, color: C.muted });
  }
  doc.y += 12;
  doc.callout({
    label: 'A note on free will', edge: C.good, tint: C.goodPale,
    body: 'Jyotisha describes tendencies and timing, not fixed fate. The tradition itself says a chart shows the field you play on, not the moves you make. Read the demanding parts as weather to prepare for, and the supportive parts as tailwinds worth using.',
  });
}

/** "The heart of your chart": the astrologer's takeaways, or the strongest findings when there are none. */
export async function heart(doc: ReportDoc, ctx: BookContext) {
  const { report, dashas, now } = ctx;
  doc.newPage();
  doc.setRunning('The heart of your chart');
  doc.h2('The heart of your chart', { kicker: 'If you read one page', toc: true });
  const own = lines(ctx.draft.takeaways);
  const maha = dashas.find((d) => d.start <= now && now < d.end);
  if (own.length) {
    doc.para(ctx.by ? `${ctx.by} chose these as the things in your chart most worth remembering.` : 'The things in your chart most worth remembering.', { font: F.serifItalic, size: 12.5, color: C.muted, after: 12 });
    own.forEach((t, i) => {
      doc.ensure(50);
      doc.disc(doc.x + 14, doc.y + 12, 13, String(i + 1));
      doc.para(t, { font: F.serif, size: 13.4, leading: 1.45, color: C.ink, x: doc.x + 42, after: 14 });
    });
  } else {
    doc.para('The three foundations of your chart, its greatest gifts and its main lessons, in one place.', { font: F.serifItalic, size: 12.5, color: C.muted, after: 10 });
    await threeSigns(doc, ctx);
    if (maha) doc.para(`You are in the ${PLANET_BY_ID[fromTiming(maha.lord)].name} mahadasha until ${monthYear(maha.end)}.`, { font: F.serif, size: 12.5, color: C.ink, after: 10 });
    doc.twoLists(
      { title: 'Greatest gifts', color: C.good, items: report.highlights.strengths.slice(0, 5).map((r) => `${r.title}: ${r.summary}`) },
      { title: 'Main lessons', color: C.bad, items: report.highlights.challenges.slice(0, 5).map((r) => `${r.title}: ${r.summary}`) },
      9,
    );
  }
  astrologerNote(doc, ctx, 'chapter:heart');
}

/** How the book is laid out, and how to use it. */
export function howToRead(doc: ReportDoc, ctx: BookContext) {
  doc.h2('How this book works', { keep: 200 });
  steps(doc, [
    ['The teaching first, then your chart', 'Every chapter opens with the idea: what it is, where it comes from and how astrologers use it. Then comes "In your chart": what it means for you, and why.'],
    ['Boxes headed "Understanding"', 'They explain a technique in more depth. Sanskrit words are explained where they first appear and again in the glossary.'],
    ['Where it comes from', 'Where a reading rests on a classical text, the text is named, with its chapter and verse where known (for example "BPHS 34.2" is Brihat Parashara Hora Shastra, chapter 34, verse 2). The last chapter lists every work and where to read it.'],
    ...(ctx.by ? [[`Notes from ${ctx.by}`, `Cards headed "A note from ${ctx.by}" are their own words, written for you.`] as [string, string]] : []),
    ...(ctx.draft.notesPages ? [['Write in this book', 'The ruled pages are for your notes.'] as [string, string]] : []),
  ]);
}
