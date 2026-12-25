import { type DashaPeriod, reasonText } from '@vedic/timing';
import { NAKSHATRAS, PLANET_BY_ID } from '../../data/constants';
import { heatLegend, periodBand } from '../charts';
import type { ReportDoc } from '../doc';
import { ageAt, cap, fromTiming, list, monthYear, ordinal, shortDate, toneWord } from '../format';
import { C, CONTENT_W, F, MARGIN, PAGE } from '../theme';
import type { ReportContext, SectionHelpers } from '../types';

/** What each planet's period tends to bring to the foreground. */
export const DASHA_FLAVOR: Record<string, string> = {
  sun: 'recognition, authority, health and vitality, your relationship with father figures and the state, and the question of who you really are',
  moon: 'emotional life, home and mother, public contact, travel and changes of residence, nourishment and care',
  mars: 'energy, ambition and conflict, property and land, siblings, technical skill, sport and decisive action',
  mercury: 'learning, writing and trade, communication, friends and networks, adaptability and a lighter, quicker pace',
  jupiter: 'growth, teachers and wisdom, children, wealth through good counsel, faith and widening horizons',
  venus: 'love and marriage, comforts and beauty, art, vehicles and luxuries, pleasure and the search for balance',
  saturn: 'work, duty and endurance, slow and lasting achievement, hard lessons, service and maturity',
  rahu: 'ambition and appetite, the foreign and the unconventional, technology, sudden rises and restlessness',
  ketu: 'detachment and inner work, research, spiritual practice, losses that free you, and unexpected insight',
};

/** The dot beside a timing score's word. */
export const scoreDot = (s: number) => (s >= 15 ? C.good : s <= -15 ? C.bad : C.mixed);
export const signed = (n: number) => `${n > 0 ? '+' : ''}${n}`;
const span = (d: DashaPeriod) => ({ from: d.start.getTime(), to: d.end.getTime(), lord: fromTiming(d.lord), score: d.score });

export async function dasha(doc: ReportDoc, ctx: ReportContext, h: SectionHelpers) {
  const { chart, dashas, now } = ctx;
  const birth = new Date(ctx.engineChart.meta.utc);
  const moon = chart.planets.find((p) => p.id === 'moon')!;
  const nak = NAKSHATRAS[moon.nakshatra - 1];
  doc.chapter({
    numeral: h.numeral, kicker: 'The timing of life', title: 'Your planetary periods', art: await ctx.art.scene('dasha'),
    intro: 'Vimshottari dasha divides a 120-year life cycle among the nine grahas. Each planet in turn "runs" a period of years, bringing its own placement, houses and promises to the front of your life. It is the single most used timing tool in Vedic astrology.',
  });
  const first = dashas[0];
  doc.callout({
    label: 'Understanding · where your sequence begins', icon: ['nakshatras', moon.nakshatra],
    body: [
      `The sequence starts from the Moon's nakshatra at birth. Your Moon was in ${nak.name}, ruled by ${PLANET_BY_ID[nak.lord].name}, so your life opened in the ${PLANET_BY_ID[fromTiming(first.lord)].name} mahadasha, with the part already "used" by how far the Moon had travelled through the star.`,
      'The periods always follow the same order and lengths: Ketu 7 years, Venus 20, Sun 6, Moon 10, Mars 7, Rahu 18, Jupiter 16, Saturn 19 and Mercury 17. Each mahadasha (major period) is divided into nine antardashas (sub-periods) in the same order, starting with its own lord.',
    ],
  });

  // life band
  doc.h2('The periods of your life', { kicker: 'From birth to 120', toc: true, keep: 330 });
  doc.y += 14;
  doc.y += periodBand(doc, dashas.map(span), MARGIN.left, doc.y, CONTENT_W, { today: now.getTime(), birth: birth.getTime(), h: 30 }) + 5;
  heatLegend(doc, PAGE.w / 2, doc.y);
  doc.y += 17;
  dashas.forEach((d) => greatPeriod(doc, d, birth, now));

  const maha = dashas.find((d) => d.start <= now && now < d.end);
  if (!maha) return;
  const mid = fromTiming(maha.lord);
  const M = PLANET_BY_ID[mid];
  // the running period opens under its planet's picture
  doc.picturePage();
  doc.setRunning('Your planetary periods');
  const H = 212;
  doc.cover(await ctx.art.banner(mid), 0, 0, PAGE.w, H);
  doc.fill(C.goldMid).pdf.rect(-12, H, PAGE.w + 24, 2, 'F');
  doc.line('YOU ARE HERE', MARGIN.left, 44, { font: F.sansBold, size: 7.2, color: C.goldLight, charSpace: 1.8 });
  doc.line(M.name, MARGIN.left - 2, 55, { font: F.serifBold, size: 58, color: '#FFFFFF' });
  doc.line('Your great period now', MARGIN.left, 118, { font: F.serifItalic, size: 20, color: C.goldLight });
  const done = (now.getTime() - maha.start.getTime()) / (maha.end.getTime() - maha.start.getTime());
  doc.meter(MARGIN.left, 161, 230, done, { h: 6, color: C.goldLight, track: '#3A3F70' });
  doc.line(monthYear(maha.start), MARGIN.left, 173, { font: F.sans, size: 7.6, color: C.starlight });
  doc.line(`${Math.round(done * 100)}% complete`, MARGIN.left + 115, 173, { font: F.sans, size: 7.6, color: C.goldLight, align: 'center' });
  doc.line(monthYear(maha.end), MARGIN.left + 230, 173, { font: F.sans, size: 7.6, color: C.starlight, align: 'right' });
  doc.toc.push({ level: 2, title: `Now: the ${M.name} mahadasha`, page: doc.page });
  doc.y = H + 26;

  doc.dropCap(`A ${M.name} period brings ${DASHA_FLAVOR[mid]} to the foreground. How it plays out for you depends on where ${M.name} sits and which houses it rules in your chart.`, { size: 12.6, leading: 1.44, color: C.ink, after: 12 });
  period(doc, maha);
  const next = dashas[dashas.indexOf(maha) + 1];
  if (next) {
    const nid = fromTiming(next.lord);
    doc.callout({
      label: `Looking ahead · from ${monthYear(next.start)}`, icon: nid,
      title: `The ${PLANET_BY_ID[nid].name} mahadasha`,
      body: `After ${M.name} comes ${PLANET_BY_ID[nid].name}, running ${Math.round((next.end.getTime() - next.start.getTime()) / 3.15576e10)} years until ${monthYear(next.end)}. Expect more emphasis on ${DASHA_FLAVOR[nid]}. Its score for your chart is ${signed(next.score)} (${toneWord(next.score).toLowerCase()}).`,
    });
  }

  const kids = maha.children ?? [];
  if (!kids.length) return;
  doc.h2('Its sub-periods', { kicker: `The antardashas of ${M.name}`, keep: 330 });
  doc.y += 14;
  doc.y += periodBand(doc, kids.map(span), MARGIN.left, doc.y, CONTENT_W, { today: now.getTime(), h: 28, dates: (t) => monthYear(new Date(t)) }) + 8;
  doc.table(
    [
      { header: 'Antardasha', width: 0.34, font: F.sansBold },
      { header: 'From', width: 0.19 },
      { header: 'To', width: 0.19 },
      { header: 'Tone', width: 0.17 },
      { header: 'Score', width: 0.11, align: 'right' },
    ],
    kids.map((k) => {
      const live = k.start <= now && now < k.end;
      const id = fromTiming(k.lord);
      const cell = { fill: live ? C.goldPale : undefined };
      return [
        { ...cell, text: `${M.name} and ${PLANET_BY_ID[id].name}${live ? ' (now)' : ''}`, orbs: [id], color: C.ink },
        { ...cell, text: shortDate(k.start) }, { ...cell, text: shortDate(k.end) },
        { ...cell, text: toneWord(k.score), dot: scoreDot(k.score) },
        { ...cell, text: signed(k.score) },
      ];
    }),
    { size: 9 },
  );
  const antar = kids.find((k) => k.start <= now && now < k.end);
  if (antar) {
    const aid = fromTiming(antar.lord);
    const A = PLANET_BY_ID[aid].name;
    doc.h2(`The current sub-period: ${A}`, { kicker: `${M.name} and ${A}, until ${shortDate(antar.end)}`, keep: 200 });
    doc.para(`Within the larger ${M.name} story, ${A} adds ${DASHA_FLAVOR[aid].split(',').slice(0, 3).join(',')}.`, { font: F.serif, size: 12.6, leading: 1.44, after: 8 });
    period(doc, antar, false);
  }
}

/** One great period on a row: whose it is, what it brings, when, and how it reads. */
function greatPeriod(doc: ReportDoc, d: DashaPeriod, birth: Date, now: Date) {
  const id = fromTiming(d.lord);
  const live = d.start <= now && now < d.end;
  const { x, w } = doc;
  const right = x + w - 124;
  const lines = doc.wrap(`${cap(DASHA_FLAVOR[id])}.`, right - x - 58, F.sans, 8.2);
  const h = Math.max(46, 29 + lines.length * 11.8);
  doc.ensure(h);
  const top = doc.y;
  if (live) doc.fill(C.goldPale).pdf.roundedRect(x - 6, top, w + 12, h, 7, 7, 'F');
  else doc.stroke(C.rule, 0.5).pdf.line(x, top + h, x + w, top + h);
  doc.orb(id, x + 17, top + h / 2, 15);
  doc.line(PLANET_BY_ID[id].name, x + 44, top + 6, { font: F.serifBold, size: 15, color: C.ink });
  if (live) doc.pill('Now', x + 52 + doc.width(PLANET_BY_ID[id].name, F.serifBold, 15), top + 7, { fill: C.gold, color: '#FFFFFF', size: 6.4 });
  lines.forEach((ln, i) => doc.line(ln, x + 44, top + 24 + i * 11.8, { font: F.sans, size: 8.2, color: C.body }));
  doc.line(`${monthYear(d.start)} to ${monthYear(d.end)}`, right, top + 9, { font: F.sansBold, size: 8.4, color: C.ink });
  doc.line(`Age ${Math.max(0, ageAt(birth, d.start))} to ${ageAt(birth, d.end)}`, right, top + 21.5, { font: F.sans, size: 8.2, color: C.muted });
  doc.fill(scoreDot(d.score)).pdf.circle(right + 2.8, top + 38, 2.8, 'F');
  doc.line(`${toneWord(d.score)} (${signed(d.score)})`, right + 10, top + 33.5, { font: F.sans, size: 8.2, color: C.body });
  doc.y = top + h;
}

function period(doc: ReportDoc, d: DashaPeriod, facts = true) {
  const reasons = d.reasons.slice(0, 7);
  const good = reasons.filter((r) => r.weight > 0).map((r) => `${reasonText(r)} (+${Math.round(r.weight)})`);
  const hard = reasons.filter((r) => r.weight < 0).map((r) => `${reasonText(r)} (${Math.round(r.weight)})`);
  if (facts) doc.facts([
    ['Score', `${signed(d.score)} of 100`],
    ['Tone', toneWord(d.score)],
    ['Life areas', `${list([...new Set(d.themes.map((t) => ordinal(t.house)))])} houses`],
  ], 3, { size: 14 });
  if (good.length || hard.length) doc.twoLists({ title: 'Working for you', color: C.good, items: good }, { title: 'Asking for care', color: C.bad, items: hard });
  if (d.themes.length) {
    doc.label('What it activates', { after: 2 });
    doc.bullets(d.themes.map((t) => `${ordinal(t.house)} house (${t.via === 'rules' ? 'it rules' : 'it occupies'}): ${t.topic}`));
  }
}
