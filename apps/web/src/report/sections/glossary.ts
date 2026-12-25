import type { ReportDoc } from '../doc';
import { C, F, PAGE } from '../theme';
import type { ReportContext, SectionHelpers } from '../types';
import { TERMS } from '../../learn/terms';
import { coverFrame } from './front';

export async function glossary(doc: ReportDoc, ctx: ReportContext, h: SectionHelpers) {
  doc.chapter({
    numeral: h.numeral, kicker: 'Reference', title: 'Glossary', art: await ctx.art.scene('atlas'),
    intro: 'The Sanskrit words used in this report, and a few you will meet as you read further. Many have no single English equivalent, so each is explained the way an astrologer uses it.',
  });
  const all = new Map<string, string>(TERMS);
  for (const [k, v] of ctx.glossary) if (!all.has(k)) all.set(k, v);
  const entries = [...all.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  doc.balanced(2, 28, () => {
    let letter = '';
    for (const [term, text] of entries) {
      const L = term[0].toUpperCase();
      const tall = doc.measure(text, doc.w, { size: 8.8, leading: 1.45 }) + 16 + (L !== letter ? 30 : 0);
      if (doc.y + tall > doc.bottom + 2) doc.breakFrame();
      if (L !== letter) {
        letter = L;
        doc.line(L, doc.x, doc.y, { font: F.serifBold, size: 25, color: C.goldMid });
        doc.stroke(C.rule, 0.6).pdf.line(doc.x + 24, doc.y + 15, doc.x + doc.w, doc.y + 15);
        doc.y += 30;
      }
      doc.line(term, doc.x, doc.y, { font: F.serifBold, size: 13, color: C.ink });
      doc.y += 16;
      doc.para(text, { size: 8.8, leading: 1.45, after: 8 });
    }
  });
}

/** A quiet night sky to close on. */
export async function backCover(doc: ReportDoc, ctx: ReportContext, words = 'As above, so below.') {
  doc.coverPage();
  doc.cover(ctx.art.sky, 0, 0, PAGE.w, PAGE.h);
  coverFrame(doc);
  const cx = PAGE.w / 2;
  const cy = PAGE.h * 0.43;
  doc.halo(cx, cy, 96, 180, '#FFC766', 0.014);
  doc.round(ctx.art.wheel, cx, cy, 118, 0.9774);
  doc.line(words, cx, cy + 156, { font: F.serifItalic, size: 24, color: '#FFFFFF', align: 'center' });
  doc.ornament(cx, cy + 202, 70, C.goldLight);
  doc.line((ctx.brand?.name ?? 'Jyotisha Explorer').toUpperCase(), cx, PAGE.h - 62, { font: F.sansBold, size: 7.6, color: C.goldLight, charSpace: 2.4, align: 'center' });
  if (ctx.brand?.contact) doc.line(ctx.brand.contact, cx, PAGE.h - 48, { font: F.sans, size: 7.4, color: C.starlight, align: 'center' });
}

export async function colophon(doc: ReportDoc, ctx: ReportContext) {
  doc.newPage();
  doc.setRunning('About this report');
  doc.h2('About this report', { kicker: 'Method and sources', toc: true });
  const m = ctx.engineChart.meta;
  doc.dropCap(`Positions are calculated with the Swiss Ephemeris (${m.ayanamsaName} ayanamsa, ${m.nodeType === 'true' ? 'true' : 'mean'} lunar nodes). Houses are whole signs from the ascendant. Divisional charts follow Parashara. Dashas use the Vimshottari system with a 365.25-day year. Yogas and doshas are detected from their classical definitions, with common cancellations applied. Timing scores combine dasha strength and Moon-based transits, with vedha and ashtakavarga, measured against your chart's own baseline.`, { size: 12.2, leading: 1.46, after: 9 });
  doc.para('The readings draw on the classical texts, chiefly Brihat Parashara Hora Shastra, Phaladeepika, Saravali and Jataka Parijata, retold in plain modern English. Where the tradition disagrees with itself, the report follows the most widely taught view.', { font: F.serif, size: 12.2, leading: 1.46, after: 14 });
  doc.facts([
    ['Moment of birth', `${m.utc.replace('T', ' ').slice(0, 16)} UTC`],
    ['Place', `${Math.abs(ctx.chart.input.latitude).toFixed(4)}° ${ctx.chart.input.latitude < 0 ? 'S' : 'N'}, ${Math.abs(ctx.chart.input.longitude).toFixed(4)}° ${ctx.chart.input.longitude < 0 ? 'W' : 'E'}`],
    [`${m.ayanamsaName} ayanamsa`, `${ctx.chart.meta.ayanamsaValue.toFixed(4)}°`],
  ], 3, { size: 13 });
  if (m.localMeanTime) doc.para('The birth predates standard time in this zone, so local mean time was used.', { size: 8.6, color: C.muted });
  doc.callout({
    label: 'Please read', edge: C.mixed,
    body: 'This report is for reflection and education. It is not medical, legal, financial or psychological advice, and it should not be the basis of a decision that affects your health, money or safety. A birth time that is off by a few minutes can change the ascendant degree, the divisional charts and the dasha dates, so check the time on your birth record if you can.',
  });
  doc.para('Made with Jyotisha Explorer, a free and open-source project (AGPL-3.0). Fonts: Cormorant Garamond and Inter (SIL Open Font License). All pictures were made for the project: the gold wheel and medallions in Blender, the planets and skies painted in code.', { size: 8.4, color: C.muted });
  await backCover(doc, ctx);
}
