import { getSign } from '@vedic/interpretations';
import { NAKSHATRAS, PLANET_BY_ID, signInfo } from '../../data/constants';
import { northChart } from '../charts';
import type { ReportDoc } from '../doc';
import { fromTiming, list, monthYear, shortDate, toneWord } from '../format';
import { C, CONTENT_W, F, MARGIN } from '../theme';
import type { ReportContext } from '../types';
import { DASHA_FLAVOR } from './dasha';

/** A short overview for a consultation: everything that matters most, in two pages. */
export async function summary(doc: ReportDoc, ctx: ReportContext) {
  const { chart, report, dashas, now, art } = ctx;
  doc.newPage();
  doc.setRunning('Your chart in brief');
  doc.h2('Your chart in brief', { kicker: 'Summary', toc: true });
  const moon = chart.planets.find((p) => p.id === 'moon')!;
  const S = 276;
  const y = doc.y + 4;
  northChart(doc, chart, chart.vargas.D1!, MARGIN.left, y, S, { degrees: true });
  const maha = dashas.find((d) => d.start <= now && now < d.end);
  const antar = maha?.children?.find((d) => d.start <= now && now < d.end);
  const tx = MARGIN.left + S + 24;
  const tw = CONTENT_W - S - 24;
  const [ascMedal, moonMedal, starMedal] = await Promise.all([art.rashi(chart.ascendant.sign), art.rashi(moon.sign), art.nakshatra(moon.nakshatra)]);
  const facts: { label: string; value: string; draw: (cx: number, cy: number) => void }[] = [
    { label: 'Rising sign', value: `${signInfo(chart.ascendant.sign).name} (${signInfo(chart.ascendant.sign).sanskrit})`, draw: (x, cy) => doc.medal(ascMedal, x, cy, 25) },
    { label: 'Moon sign', value: `${signInfo(moon.sign).name} (${signInfo(moon.sign).sanskrit})`, draw: (x, cy) => doc.medal(moonMedal, x, cy, 25) },
    { label: 'Birth star', value: `${NAKSHATRAS[moon.nakshatra - 1].name}, pada ${moon.pada}`, draw: (x, cy) => doc.medal(starMedal, x, cy, 25) },
    ...(maha ? [{ label: 'Running now', value: `${PLANET_BY_ID[fromTiming(maha.lord)].name}${antar ? ` and ${PLANET_BY_ID[fromTiming(antar.lord)].name}` : ''}`, draw: (x: number, cy: number) => doc.orb(fromTiming(maha.lord), x, cy, 23) }] : []),
  ];
  facts.forEach((f, i) => {
    const cy = y + 32 + i * ((S - 64) / Math.max(1, facts.length - 1));
    f.draw(tx + 26, cy);
    const lines = doc.wrap(f.value, tw - 64, F.serifBold, 15).slice(0, 2);
    const top = cy - (11 + lines.length * 16) / 2;
    doc.line(f.label.toUpperCase(), tx + 62, top, { font: F.sansBold, size: 6.6, color: C.gold, charSpace: 1 });
    lines.forEach((ln, j) => doc.line(ln, tx + 62, top + 11 + j * 16, { font: F.serifBold, size: 15, color: C.ink }));
  });
  doc.y = y + S + 20;
  const asc = getSign(chart.ascendant.sign);
  doc.dropCap(`${asc.name} rising gives a temperament that is ${asc.flavor}. With the Moon in ${signInfo(moon.sign).name}, feelings move ${getSign(moon.sign).style}. ${maha ? `The present ${PLANET_BY_ID[fromTiming(maha.lord)].name} period, until ${monthYear(maha.end)}, emphasises ${DASHA_FLAVOR[fromTiming(maha.lord)]}; its score for this chart is ${maha.score > 0 ? '+' : ''}${maha.score} (${toneWord(maha.score).toLowerCase()}).` : ''}`, { size: 12.4, leading: 1.46, color: C.ink, after: 12 });

  doc.twoLists(
    { title: 'Greatest strengths', color: C.good, items: report.highlights.strengths.slice(0, 4).map((r) => `${r.title}: ${r.summary}`) },
    { title: 'Main lessons', color: C.bad, items: report.highlights.challenges.slice(0, 4).map((r) => `${r.title}: ${r.summary}`) },
    8.8,
  );
  const strong = report.yogas.filter((y) => y.strength === 'strong');
  const doshas = report.doshas.filter((d) => d.present);
  doc.h3('Yogas and doshas', { keep: 60 });
  doc.para(`${report.yogas.length} yogas form in this chart${strong.length ? `, the strongest being ${list(strong.slice(0, 5).map((y) => y.name))}` : ''}. ${doshas.length ? `Doshas to keep in mind: ${list(doshas.map((d) => `${d.name} (${d.severity === 'cancelled' ? 'cancelled' : d.severity})`))}.` : 'No doshas form.'}`);
  const windows = ctx.timeline?.windows.filter((w) => w.end > now).slice(0, 5) ?? [];
  if (windows.length) {
    doc.h3('The next windows', { keep: 120 });
    doc.table(
      [{ header: 'When', width: 0.44, font: F.sansBold }, { header: 'Feel', width: 0.26 }, { header: 'Periods running', width: 0.3 }],
      windows.map((w) => [
        `${shortDate(w.start)} to ${shortDate(w.end)}`,
        { text: w.tone === 'favourable' ? 'Supportive' : 'Demanding', dot: w.tone === 'favourable' ? C.good : C.bad },
        { text: '', orbs: w.dashaPath.map(fromTiming) },
      ]),
    );
  }
}

/** The astrologer's personal note, on its own page after the cover. */
export async function note(doc: ReportDoc, ctx: ReportContext) {
  if (!ctx.note?.trim()) return;
  doc.newPage();
  doc.setRunning('A note from your astrologer');
  const moon = ctx.chart.planets.find((p) => p.id === 'moon')!;
  const r = 34;
  doc.medal(await ctx.art.nakshatra(moon.nakshatra), MARGIN.left + CONTENT_W / 2, doc.y + r + 6, r);
  doc.y += r * 2 + 28;
  doc.label(ctx.brand ? `From ${ctx.brand.name}` : 'A personal note', { align: 'center', x: MARGIN.left + CONTENT_W / 2 });
  doc.y += 10;
  ctx.note.trim().split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, ' ')).forEach((p, i) => {
    const o = { font: F.serif, size: 13.4, leading: 1.52, color: C.body, after: 11 };
    if (i === 0 && p.length > 160) doc.dropCap(p, o); else doc.para(p, o);
  });
  if (ctx.brand) {
    doc.y += 10;
    doc.ensure(60);
    doc.para(ctx.brand.name, { font: F.serifItalic, size: 21, color: C.ink, leading: 1.2, after: 3 });
    if (ctx.brand.practice) doc.para(ctx.brand.practice, { size: 9.2, color: C.body, after: 2 });
    if (ctx.brand.contact) doc.para(ctx.brand.contact, { size: 8.6, color: C.muted });
  }
}
