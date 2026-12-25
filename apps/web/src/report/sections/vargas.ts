import type { VargaChart, VargaId } from '../../types/chart';
import { PLANET_BY_ID, VARGAS, signInfo } from '../../data/constants';
import { PLANET_IDS, northChart } from '../charts';
import type { ReportDoc } from '../doc';
import { list, ordinal } from '../format';
import { C, CONTENT_W, F, MARGIN } from '../theme';
import type { ReportContext, SectionHelpers } from '../types';

export async function vargas(doc: ReportDoc, ctx: ReportContext, h: SectionHelpers) {
  const { chart } = ctx;
  doc.chapter({
    numeral: h.numeral, kicker: 'Divisional charts', title: 'Charts within the chart', art: await ctx.art.scene('varga'),
    intro: 'Vedic astrology divides each sign into finer slices and builds a separate chart from each division. These vargas zoom in on one area of life at a time: marriage and inner strength in the navamsha, career in the dashamsha, children, parents, education and more.',
  });
  doc.callout({
    label: 'Understanding · how a varga is made',
    body: [
      'In the navamsha (D9) every sign is cut into nine parts of 3°20′, exactly one nakshatra pada each, and each part is assigned a sign in a fixed sequence. A planet\'s navamsha sign shows how its promise matures, especially after the age of about thirty-five. A planet in the same sign in both charts is called vargottama and is considered notably strong.',
      'Read a varga only for its own subject, and always together with the birth chart: it can confirm or qualify a promise, but not create one. The finer vargas change every few minutes, so they are only as good as the birth time.',
    ],
  });
  /** A large chart with its reading beside it. */
  const feature = (v: VargaChart, notes: [string, string][]) => {
    const S = 292;
    const y = doc.y + 4;
    northChart(doc, chart, v, MARGIN.left + 2, y, S);
    doc.y = y - 2;
    doc.within(MARGIN.left + S + 24, CONTENT_W - S - 24, () => notes.forEach(([k, t]) => {
      doc.label(k);
      doc.para(t, { size: 9.2, after: 9 });
    }));
    doc.y = Math.max(y + S + 18, doc.y);
  };

  const d9 = chart.vargas.D9!;
  const vargottama = PLANET_IDS.filter((id) => chart.planets.find((p) => p.id === id)!.sign === d9.planets[id].sign);
  const seventh = ((d9.ascSign + 5) % 12) + 1;
  doc.newPage();
  doc.h2('The navamsha · D9', { kicker: 'Marriage, dharma and the fruit of the chart', toc: true, keep: 340 });
  feature(d9, [
    ['Rising sign', `${signInfo(d9.ascSign).name}. Its ruler, ${PLANET_BY_ID[signInfo(d9.ascSign).lord].name}, colours the inner life and the kind of partnership that suits you.`],
    ['Vargottama', vargottama.length ? `${list(vargottama.map((id) => PLANET_BY_ID[id].name))}. ${vargottama.length > 1 ? 'These planets keep' : 'This planet keeps'} the same sign in both charts and can be relied on.` : 'No planet is vargottama in your chart.'],
    ['Venus, planet of love', `Falls in ${signInfo(d9.planets.venus.sign).name}, the ${ordinal(d9.planets.venus.house)} house from the navamsha lagna.`],
    ['The 7th house', `Holds ${signInfo(seventh).name}, ruled by ${PLANET_BY_ID[signInfo(seventh).lord].name}.`],
  ]);
  /** Where every planet moves to in a divisional chart. */
  const moves = (v: VargaChart, header: string) => doc.table(
    [{ header: 'Planet', width: 0.21, font: F.sansBold }, { header: 'In the birth chart', width: 0.23 }, { header, width: 0.23 }, { header: 'House there', width: 0.12, align: 'center' }, { header: 'Note', width: 0.21 }],
    PLANET_IDS.map((id) => {
      const s1 = chart.planets.find((p) => p.id === id)!.sign;
      const { sign, house } = v.planets[id];
      const info = PLANET_BY_ID[id];
      const [text, good] = info.exalted === sign ? ['Exalted here', true] : info.debilitated === sign ? ['Debilitated here', false]
        : s1 === sign ? [v.id === 'D9' ? 'Vargottama' : 'Same sign', true] : signInfo(sign).lord === id ? ['Own sign', true] : ['', true];
      return [{ text: info.name, orbs: [id] }, { text: signInfo(s1).name, sign: s1 }, { text: signInfo(sign).name, sign }, ordinal(house), text ? { text, dot: good ? C.good : C.bad } : ''];
    }),
    { size: 9 },
  );
  moves(d9, 'In the navamsha');

  const d10 = chart.vargas.D10!;
  const tenth = ((d10.ascSign + 8) % 12) + 1;
  const inTenth = PLANET_IDS.filter((id) => d10.planets[id].house === 10);
  doc.newPage();
  doc.h2('The dashamsha · D10', { kicker: 'Career and achievement', toc: true, keep: 340 });
  feature(d10, [
    ['Rising sign', `${signInfo(d10.ascSign).name}, ruled by ${PLANET_BY_ID[signInfo(d10.ascSign).lord].name}.`],
    ['The 10th house, of profession', `Holds ${signInfo(tenth).name}${inTenth.length ? ` with ${list(inTenth.map((id) => PLANET_BY_ID[id].name))} inside` : ''}. Its ruler ${PLANET_BY_ID[signInfo(tenth).lord].name} sits in the ${ordinal(d10.planets[signInfo(tenth).lord].house)} house.`],
    ['Sun and Saturn at work', `The Sun (authority) is in the ${ordinal(d10.planets.sun.house)} house and Saturn (sustained work) in the ${ordinal(d10.planets.saturn.house)}. Planets in kendras and trikonas here tend to be prominent in your working life.`],
  ]);
  moves(d10, 'In the dashamsha');

  // the other divisional charts, six to a page
  const others: VargaId[] = ['D2', 'D3', 'D4', 'D7', 'D12', 'D24'];
  const have = others.filter((id) => chart.vargas[id]);
  if (!have.length) return;
  doc.newPage();
  doc.h2('Six more lenses', { kicker: 'Other divisional charts', toc: true });
  const gap = 34;
  const w = (CONTENT_W - gap) / 2;
  const rows = Math.ceil(have.length / 2);
  const step = Math.min(236, (doc.room + 6) / rows);
  const s = step - 47;
  const y0 = doc.y + 2;
  have.forEach((id, i) => {
    const info = VARGAS.find((x) => x.id === id)!;
    const cx = MARGIN.left + (i % 2) * (w + gap) + w / 2;
    const y = y0 + Math.floor(i / 2) * step;
    northChart(doc, chart, chart.vargas[id]!, cx - s / 2, y, s);
    doc.line(`${id} · ${info.name}`, cx, y + s + 7, { font: F.serifBold, size: 14.5, color: C.ink, align: 'center' });
    doc.line(doc.wrap(info.area, w, F.sans, 8)[0], cx, y + s + 24, { font: F.sans, size: 8, color: C.muted, align: 'center' });
  });
  doc.y = y0 + rows * step;
}
