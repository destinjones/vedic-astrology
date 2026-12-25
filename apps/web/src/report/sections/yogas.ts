import { DOSHA_DEFINITIONS, YOGA_DEFINITIONS, formatSource, type RuleSource } from '@vedic/interpretations';
import type { PlanetId } from '../../types/chart';
import { PLANET_BY_ID } from '../../data/constants';
import type { ReportDoc } from '../doc';
import { list, ordinal } from '../format';
import { C, CONTENT_W, F, MARGIN } from '../theme';
import type { ReportContext, SectionHelpers } from '../types';

const CATEGORY: Record<string, string> = {
  raja: 'Raja yoga · power and status', dhana: 'Dhana yoga · wealth', mahapurusha: 'Mahapurusha yoga · great person',
  lunar: 'Lunar yoga', solar: 'Solar yoga', nabhasa: 'Nabhasa yoga · pattern', parivartana: 'Parivartana · exchange',
  viparita: 'Viparita raja yoga · reversal', 'neecha-bhanga': 'Neecha bhanga · cancelled weakness', spiritual: 'Spiritual yoga',
  arishta: 'Arishta yoga · caution', other: 'Yoga',
};

/** "Classical source: BPHS 37.7–10; Phaladeepika 6.5." or the reason there is none. */
const sourceLine = (s?: RuleSource | null) => {
  if (!s) return '';
  if (s.citations.length) return `Classical source: ${formatSource(s)}.`;
  return s.nonClassical ? `Classical source: none found. ${s.nonClassical}` : '';
};

const ids = (involved: string[]) => involved.map((p) => p.toLowerCase()).filter((p): p is PlanetId => p in PLANET_BY_ID);

/** How many of something there are, as a large number with a few words under it. */
function counts(doc: ReportDoc, items: { n: number; label: string; dot?: string }[]) {
  const gap = 10;
  const w = (CONTENT_W - gap * (items.length - 1)) / items.length;
  doc.ensure(80);
  items.forEach((it, i) => {
    const x = MARGIN.left + i * (w + gap);
    doc.card(x, doc.y, w, 66);
    doc.line(String(it.n), x + w / 2, doc.y + 8, { font: F.serifBold, size: 34, color: C.ink, align: 'center' });
    const lw = doc.width(it.label, F.sans, 8);
    if (it.dot) doc.fill(it.dot).pdf.circle(x + w / 2 - lw / 2 - 5, doc.y + 51.5, 2.6, 'F');
    doc.line(it.label, x + w / 2 + (it.dot ? 2 : 0), doc.y + 47.5, { font: F.sans, size: 8, color: C.muted, align: 'center' });
  });
  doc.y += 80;
}

export async function yogas(doc: ReportDoc, ctx: ReportContext, h: SectionHelpers) {
  const { report } = ctx;
  const present = report.doshas.filter((d) => d.present);
  const clear = report.doshas.filter((d) => !d.present);
  doc.chapter({
    numeral: h.numeral, kicker: 'Special combinations', title: 'Yogas and doshas', art: await ctx.art.scene('yoga'),
    intro: `A yoga ("union") is a combination of planets that gives more than its parts. A dosha ("fault") is a combination that asks for care. Your chart was checked against ${Object.keys(YOGA_DEFINITIONS).length} yogas and ${Object.keys(DOSHA_DEFINITIONS).length} doshas.`,
  });
  counts(doc, [
    { n: report.yogas.length, label: report.yogas.length === 1 ? 'yoga forms' : 'yogas form' },
    { n: report.yogas.filter((y) => y.strength === 'strong').length, label: 'of them strong', dot: C.good },
    { n: present.length, label: present.length === 1 ? 'dosha forms' : 'doshas form', dot: present.length ? C.bad : undefined },
    { n: clear.length, label: 'doshas checked and clear' },
  ]);
  doc.callout({
    label: 'Understanding · how much a yoga matters',
    body: 'Almost every chart holds several yogas, so their presence alone is not remarkable. What matters is strength, shown by the diamonds on each card: the planets forming a yoga should be well placed and dignified. A yoga gives its fullest results during the periods of the planets that form it.',
  });

  doc.h2('Yogas in your chart', { toc: true, keep: 190 });
  if (!report.yogas.length) doc.para('None of the yogas in our catalogue form in this chart. That is unusual but not a weakness; the strength of individual planets matters more.');
  const order = { strong: 0, moderate: 1, weak: 2 } as const;
  const yoga = (y: (typeof report.yogas)[number], min: number) => {
    const who = ids(y.involved);
    const caution = y.category === 'arishta';
    doc.panel(() => {
      const { x, w } = doc;
      doc.pips(3 - order[y.strength], x + w - 27, doc.y + 4, { color: caution ? C.bad : C.goldMid });
      doc.within(x, w - 36, () => doc.label(CATEGORY[y.category] ?? 'Yoga', { size: 6.4 }));
      doc.para(y.name, { font: F.serifBold, size: 17, color: C.ink, leading: 1.12, after: 6 });
      if (who.length) {
        who.slice(0, 9).forEach((id, i) => doc.orb(id, x + 11 + i * 25, doc.y + 11, 10.5));
        const houses = y.houses.length ? `house${y.houses.length > 1 ? 's' : ''} ${list(y.houses.map(ordinal))}` : '';
        const tx = x + who.length * 25 + 5;
        if (houses && doc.width(houses, F.sans, 7.8) < x + w - tx) doc.line(houses, tx, doc.y + 7, { font: F.sans, size: 7.8, color: C.muted });
        doc.y += 29;
      }
      doc.para(y.reading.summary, { font: F.serifItalic, size: 11.8, color: C.ink, leading: 1.36, after: 5 });
      doc.para(y.reason, { size: 8.8, leading: 1.48, after: 5 });
      y.reading.detail.slice(0, 1).forEach((d) => doc.para(d, { size: 8.8, leading: 1.48, after: 5 }));
      const src = sourceLine(y.reading.source);
      if (src) doc.para(src, { size: 7.4, color: C.muted, after: 0 });
    }, { after: 13, min, edge: y.strength === 'strong' && !caution ? C.goldMid : C.rule });
    ctx.annotate?.(doc, `yoga:${y.id}`);
  };
  const sorted = [...report.yogas].sort((a, b) => order[a.strength] - order[b.strength]);
  for (let i = 0; i < sorted.length; i += 2) {
    if (i + 1 < sorted.length) doc.pair(13, (min) => yoga(sorted[i], min), (min) => yoga(sorted[i + 1], min));
    else yoga(sorted[i], 0);
  }

  doc.h2('Doshas to understand', { toc: true, keep: present.length ? 200 : 40 });
  if (!present.length) doc.para('None of the doshas checked form in your chart.');
  present.forEach((d) => {
    const mild = d.severity === 'cancelled' || d.severity === 'low';
    const level = { cancelled: 0, low: 1, moderate: 2, high: 3 }[d.severity] ?? 1;
    doc.panel(() => {
      const { x, w } = doc;
      const right = x + w;
      const words = d.severity === 'cancelled' ? 'Present, but cancelled' : `${d.severity[0].toUpperCase()}${d.severity.slice(1)} intensity`;
      doc.line(words, right - 38, doc.y + 0.4, { font: F.sans, size: 7.8, color: C.body, align: 'right' });
      doc.pips(level, right - 29, doc.y + 4.4, { color: C.bad, off: '#E4D3BC', r: 3.2 });
      doc.label('Dosha', { color: mild ? C.mixed : C.bad });
      doc.para(d.name, { font: F.serifBold, size: 19, color: C.ink, leading: 1.12, after: 6 });
      doc.para(d.reading.summary, { font: F.serifItalic, size: 12.2, color: C.ink, leading: 1.36, after: 6 });
      [d.reason, ...d.reading.detail.slice(0, 1)].forEach((t) => doc.para(t, { size: 9.2, after: 6 }));
      if (d.cancellations.length) doc.para(`What softens it: ${d.cancellations.join('; ')}.`, { size: 9.2, after: 6 });
      const help = d.reading.remedies?.slice(0, 4) ?? [];
      if (help.length) { doc.label('What helps', { after: 1 }); doc.bullets(help, { size: 9.2, after: 4 }); }
      const src = sourceLine(d.reading.source);
      if (src) doc.para(src, { size: 7.6, color: C.muted, after: 0 });
    }, { pad: 16, after: 14, fill: mild ? C.mixedPale : C.badPale, edge: '#FFFFFF' });
    ctx.annotate?.(doc, `dosha:${d.id}`);
  });
  if (clear.length) {
    doc.callout({ label: 'Checked and clear', edge: C.good, tint: C.goodPale, body: `These were looked for and do not form in your chart: ${list(clear.map((d) => d.name))}.` });
  }
  ctx.glossary.set('Manglik (Kuja) dosha', 'Mars in the 1st, 2nd, 4th, 7th, 8th or 12th house, traditionally checked before marriage. Many classical exceptions cancel it, and it is matched by a similar placement in the partner\'s chart.');
  ctx.glossary.set('Kaal Sarp yoga', 'All seven visible planets fall on one side of the Rahu–Ketu axis. Read as intense focus and periods of sudden change.');
}
