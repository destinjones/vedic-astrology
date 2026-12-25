import { aspectsOnHouse, fromEngineChart, getHouse, getSign } from '@vedic/interpretations';
import type { PlanetId } from '../../types/chart';
import { PLANET_BY_ID, signInfo } from '../../data/constants';
import type { ReportDoc } from '../doc';
import { cap, list, ordinal } from '../format';
import { C, CONTENT_W, F, MARGIN, toneColor } from '../theme';
import type { ReportContext, SectionHelpers } from '../types';

/** "Dharma" for "Dharma / Bhagya Bhava". */
const shortName = (n: number) => getHouse(n).sanskrit.replace(' Bhava', '').split(' / ')[0];

const KINDS: { name: string; at: number[]; text: string }[] = [
  { name: 'Kendra', at: [1, 4, 7, 10], text: 'The four pillars: planets here act in plain sight.' },
  { name: 'Trikona', at: [1, 5, 9], text: 'Fortune and merit, where things come with grace.' },
  { name: 'Dusthana', at: [6, 8, 12], text: 'Struggle, depth and release.' },
  { name: 'Upachaya', at: [3, 6, 10, 11], text: 'Better with time and effort.' },
];

/** The four families of houses side by side, with the planets that sit in each. */
function kinds(doc: ReportDoc, occ: Record<number, PlanetId[]>) {
  const gap = 10;
  const w = (CONTENT_W - gap * 3) / 4;
  const lines = KINDS.map((k) => doc.wrap(k.text, w - 20, F.sans, 8.2));
  const h = 43 + Math.max(...lines.map((l) => l.length)) * 11.6 + 26;
  doc.ensure(h);
  KINDS.forEach((k, i) => {
    const x = MARGIN.left + i * (w + gap);
    doc.card(x, doc.y, w, h);
    doc.line(k.name, x + 11, doc.y + 9, { font: F.serifBold, size: 15.5, color: C.ink });
    doc.line(k.at.join('  ·  '), x + 11, doc.y + 28, { font: F.sansBold, size: 8, color: C.gold });
    lines[i].forEach((ln, j) => doc.line(ln, x + 11, doc.y + 43 + j * 11.6, { font: F.sans, size: 8.2, color: C.body }));
    const here = k.at.flatMap((n) => occ[n] ?? []);
    const step = Math.min(17, (w - 36) / Math.max(1, here.length - 1));
    here.forEach((id, j) => doc.orb(id, x + 19 + j * step, doc.y + h - 16, 8));
  });
  doc.y += h + 12;
}

export async function houses(doc: ReportDoc, ctx: ReportContext, h: SectionHelpers) {
  const { chart, report } = ctx;
  const input = fromEngineChart(ctx.engineChart);
  doc.chapter({
    numeral: h.numeral, kicker: 'The stages of life', title: 'The twelve houses', art: await ctx.art.scene('houses'),
    intro: 'The houses (bhavas) divide life into twelve rooms: self, resources, effort, home, creativity, health, partnership, transformation, fortune, career, gains and release. A house is coloured by its sign, by the planets inside it, by the planets that aspect it, and above all by where its ruler has gone.',
  });
  const ascLord = signInfo(chart.ascendant.sign).lord;
  const al = chart.planets.find((p) => p.id === ascLord)!;
  doc.callout({
    label: 'The chart ruler', icon: ascLord,
    title: `${PLANET_BY_ID[ascLord].name}, lord of your ascendant, sits in the ${ordinal(al.house)} house`,
    body: [report.houseLords[0].summary, ...report.houseLords[0].detail.slice(0, 1)],
  });

  const occ: Record<number, PlanetId[]> = {};
  chart.planets.forEach((p) => { (occ[p.house] ??= []).push(p.id); });
  kinds(doc, occ);
  doc.h2('The houses at a glance', { toc: true, keep: 220 });
  doc.table(
    [
      { header: 'House', width: 0.21, font: F.sansBold },
      { header: 'Sign', width: 0.17 },
      { header: 'Ruler', width: 0.15 },
      { header: 'Ruler sits in', width: 0.13 },
      { header: 'Planets inside', width: 0.17 },
      { header: 'Aspected by', width: 0.17 },
    ],
    Array.from({ length: 12 }, (_, i) => {
      const n = i + 1;
      const sign = ((chart.ascendant.sign - 1 + i) % 12) + 1;
      const { lord } = signInfo(sign);
      const at = chart.planets.find((p) => p.id === lord)!.house;
      const inside = occ[n] ?? [];
      const looking = aspectsOnHouse(input, n).filter((p) => !inside.includes(p as PlanetId)) as PlanetId[];
      return [
        `${ordinal(n)} · ${shortName(n)}`,
        { text: signInfo(sign).name, sign },
        { text: PLANET_BY_ID[lord].name, orbs: [lord] },
        { text: ordinal(at), dot: [6, 8, 12].includes(at) ? C.bad : [1, 4, 5, 7, 9, 10].includes(at) ? C.good : C.faint },
        inside.length ? { text: '', orbs: inside } : '',
        looking.length ? { text: '', orbs: looking } : '',
      ];
    }),
    { size: 8.8 },
  );
  doc.y -= 6;
  doc.para('Ruler sits in: a blue-green dot marks a kendra or trikona (strong support), terracotta a dusthana (6, 8 or 12). Aspects are the full Vedic sign aspects: every planet looks at the 7th sign from itself; Mars also at the 4th and 8th, Jupiter at the 5th and 9th, Saturn at the 3rd and 10th, and the nodes at the 5th and 9th.', { size: 8, color: C.muted });

  let size = 8.8;
  const card = (n: number, min: number) => {
    const hp = getHouse(n);
    const sign = ((chart.ascendant.sign - 1 + n - 1) % 12) + 1;
    const lr = report.houseLords[n - 1];
    const inside = occ[n] ?? [];
    doc.panel(() => {
      const { x, w, y } = doc;
      doc.disc(x + 15, y + 15, 15, String(n), { fill: C.nightSoft, color: C.goldLight });
      doc.line(`${shortName(n)} · ${getSign(sign).name}`.toUpperCase(), x + 39, y + 2, { font: F.sansBold, size: 6.4, color: C.gold, charSpace: 1 });
      doc.glyph('signs', sign, x + w - 8, y + 9, 15, C.goldMid, C.card);
      doc.y = y + 12;
      doc.within(x + 39, w - 62, () => doc.para(cap(hp.label), { font: F.serifBold, size: 14.5, color: C.ink, leading: 1.12, after: 0 }));
      doc.y = Math.max(doc.y, y + 33) + 6;
      if (inside.length) {
        inside.forEach((id, i) => doc.orb(id, x + 9 + i * 21, doc.y + 9, 9));
        const tx = x + inside.length * 21 + 6;
        if (tx - x < w - 60) doc.line(list(inside.map((id) => PLANET_BY_ID[id].name)), tx, doc.y + 4.5, { font: F.serifItalic, size: 11, color: C.ink });
        doc.y += 25;
      }
      const names = list(inside.map((id) => PLANET_BY_ID[id].name));
      doc.para(hp.description, { size, leading: 1.48, after: 5 });
      doc.para(inside.length ? `${names} ${inside.length > 1 ? 'live here and colour' : 'lives here and colours'} this part of life.` : 'No planet lives here, so read it through its ruler.', { size, leading: 1.48, after: 7 });
      doc.fill(toneColor(lr.score)).pdf.circle(x + 3.4, doc.y + 5, 3.2, 'F');
      doc.para(lr.title, { font: F.sansBold, size, color: C.ink, x: x + 12, leading: 1.4, after: 2 });
      doc.para(lr.summary, { size, leading: 1.48, after: 0 });
    }, { after: 12, min });
    ctx.annotate?.(doc, `house:${n}`);
  };
  // six cards to a page, in the largest text that allows it
  doc.newPage();
  const head = () => doc.h2('House by house', { toc: true });
  const six = (from: number) => [0, 2, 4].forEach((k) => doc.pair(14, (min) => card(from + k, min), (min) => card(from + k + 1, min)));
  for (size = 8.8; size > 8; size -= 0.2) if (Math.max(doc.height(() => { head(); six(1); }), doc.height(() => six(7))) - 12 <= doc.room) break;
  head();
  six(1);
  six(7);
}
