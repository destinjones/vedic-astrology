import { PLANET_PROFILES, getHouse, type Reading } from '@vedic/interpretations';
import type { PlanetId } from '../../types/chart';
import { NAKSHATRAS, PLANET_BY_ID, signInfo } from '../../data/constants';
import { gazeChart, PLANET_IDS, stageLine, toneBars } from '../charts';
import type { ReportDoc } from '../doc';
import { housesRuledBy } from '../../lib/astro';
import { ageAt, cap, DIGNITY_LABEL, dms, fromTiming, list, monthYear, ordinal } from '../format';
import { C, CONTENT_W, F, MARGIN, PAGE, toneColor } from '../theme';
import type { ReportContext, SectionHelpers } from '../types';

const toneOf = (tone: string) => (tone === 'benefic' ? 'Supportive' : tone === 'challenging' ? 'Demanding' : 'Mixed');

export async function grahas(doc: ReportDoc, ctx: ReportContext, h: SectionHelpers) {
  doc.chapter({
    numeral: h.numeral, kicker: 'Placements', title: 'The nine grahas', art: await ctx.art.scene('parade'),
    intro: 'Graha means "one who seizes". The nine grahas are the Sun, the Moon, the five visible planets and the two lunar nodes, Rahu and Ketu. Each one carries a set of life themes into the sign, house and nakshatra where it sits.',
  });
  doc.callout({
    label: 'Understanding · reading a placement',
    title: 'Planet, sign, house, star',
    body: [
      'Think of a planet as an actor. The sign is the costume and manner it wears, the house is the stage where it performs, and the nakshatra is its private motive. Its dignity says how comfortable it is: exalted and own-sign planets act with confidence, debilitated ones need effort.',
      'Each planet also rules one or two signs, and so one or two houses of your chart. Wherever the planet goes, it carries the matters of those houses with it.',
    ],
  });
  doc.h2('The nine at a glance', { toc: true, keep: 280 });
  doc.y += toneBars(doc, PLANET_IDS.map((id) => {
    const pr = ctx.report.planets[id];
    return { id, score: pr.score, note: `${toneOf(pr.tone)}, ${ordinal(ctx.chart.planets.find((p) => p.id === id)!.house)} house` };
  }), MARGIN.left, doc.y, CONTENT_W) + 6;
  doc.para('How each planet does on the whole, from its sign, house, star, rulership and company. A demanding planet is not a bad one: it is where effort pays.', { size: 8.4, color: C.muted, after: 10 });
  doc.h3('In a few words', { size: 18, keep: 280 });
  inShort(doc, ctx);
  for (const [i, id] of PLANET_IDS.entries()) await planetPages(doc, ctx, id, i);
}

/** The sentence after "Sun in Cancer:", with a capital. */
const gist = (summary: string) => cap(summary.replace(/^[^:]{3,40}:\s*/, ''));

/** Nine small cards, one for each planet: where it is and what that means in a line. */
function inShort(doc: ReportDoc, ctx: ReportContext) {
  const gap = 10;
  const w = (CONTENT_W - gap * 2) / 3;
  const text = { font: F.serifItalic, size: 11.4, leading: 1.26 } as const;
  const lines = PLANET_IDS.map((id) => doc.wrap(gist(ctx.report.planets[id].sign.summary), w - 24, text.font, text.size).slice(0, 4));
  for (let r = 0; r < 9; r += 3) {
    const h = 53 + Math.max(...lines.slice(r, r + 3).map((l) => l.length)) * text.size * text.leading + 8;
    doc.ensure(h);
    PLANET_IDS.slice(r, r + 3).forEach((id, i) => {
      const x = MARGIN.left + i * (w + gap);
      const p = ctx.chart.planets.find((q) => q.id === id)!;
      doc.card(x, doc.y, w, h);
      doc.orb(id, x + 26, doc.y + 26, 15);
      doc.line(PLANET_BY_ID[id].name, x + 49, doc.y + 11, { font: F.serifBold, size: 14.5, color: C.ink });
      doc.line(`${signInfo(p.sign).name}, ${ordinal(p.house)} house`, x + 49, doc.y + 29, { font: F.sans, size: 7.6, color: C.muted });
      lines[r + i].forEach((ln, k) => doc.line(ln, x + 12, doc.y + 49 + k * text.size * text.leading, { font: text.font, size: text.size, color: C.ink }));
    });
    doc.y += h + gap;
  }
}

/** The picture across the top of a planet's pages, with its name on it and its four facts on a card at the foot. */
async function banner(doc: ReportDoc, ctx: ReportContext, id: PlanetId, index: number) {
  const { art, chart } = ctx;
  const p = chart.planets.find((x) => x.id === id)!;
  const pr = ctx.report.planets[id];
  const info = PLANET_BY_ID[id];
  const node = id === 'rahu' || id === 'ketu';
  const H = 236;
  doc.picturePage();
  doc.setRunning(`The nine grahas · ${info.name}`);
  doc.cover(await art.banner(id), 0, 0, PAGE.w, H);
  doc.fill(C.goldMid).pdf.rect(-12, H, PAGE.w + 24, 2, 'F');
  const x = MARGIN.left;
  doc.line(`GRAHA ${index + 1} OF 9`, x, 44, { font: F.sansBold, size: 7.2, color: C.goldLight, charSpace: 1.8 });
  doc.line(info.sanskrit, x - 2, 56, { font: F.serifBold, size: 58, color: '#FFFFFF' });
  doc.line(`${id === 'sun' || id === 'moon' ? 'The ' : ''}${info.name}${node ? `, ${id === 'rahu' ? 'north' : 'south'} node of the Moon` : ''}`, x, 118, { font: F.serifItalic, size: 20, color: C.goldLight });
  let bx = x;
  bx += doc.pill(`${toneOf(pr.tone)} overall`, bx, 152, { fill: toneColor(pr.score), color: '#FFFFFF', size: 7 }) + 7;
  for (const t of [DIGNITY_LABEL[pr.dignity], ...(p.retrograde && !node ? ['Retrograde'] : []), ...(p.combust ? ['Combust'] : [])]) bx += doc.pill(t, bx, 152, { fill: C.night, edge: C.goldMid, size: 7 }) + 7;

  const ruled = housesRuledBy(id, chart.ascendant.sign);
  const other: PlanetId = id === 'rahu' ? 'ketu' : 'rahu';
  const [sign, star] = await Promise.all([art.rashi(p.sign), art.nakshatra(p.nakshatra)]);
  const facts: { label: string; value: string; sub: string; draw: (cx: number, cy: number) => void }[] = [
    { label: 'Sign', value: signInfo(p.sign).name, sub: `${signInfo(p.sign).sanskrit} ${dms(p.degreeInSign)}`, draw: (cx, cy) => doc.medal(sign, cx, cy, 20) },
    { label: 'House', value: ordinal(p.house), sub: getHouse(p.house).sanskrit.replace(' Bhava', ''), draw: (cx, cy) => doc.disc(cx, cy, 18, String(p.house), { fill: C.nightSoft, color: C.goldLight }) },
    { label: 'Star', value: NAKSHATRAS[p.nakshatra - 1].name, sub: `pada ${p.pada}`, draw: (cx, cy) => doc.medal(star, cx, cy, 20) },
    node ? { label: 'Opposite', value: PLANET_BY_ID[other].name, sub: 'always across the sky', draw: (cx, cy) => doc.orb(other, cx, cy, 18) }
      : { label: 'Rules', value: list(ruled.map(ordinal)), sub: ruled.length > 1 ? 'houses' : 'house', draw: (cx, cy) => doc.disc(cx, cy, 18, ['signs', ((chart.ascendant.sign - 2 + ruled[0]) % 12) + 1], { fill: C.nightSoft, color: C.goldLight }) },
  ];
  const top = H - 34;
  const ch = 66;
  doc.card(x, top, CONTENT_W, ch, { r: 9 });
  const cw = CONTENT_W / 4;
  facts.forEach((f, i) => {
    const fx = x + i * cw;
    if (i) doc.stroke(C.rule, 0.5).pdf.line(fx, top + 12, fx, top + ch - 12);
    f.draw(fx + 30, top + ch / 2);
    const size = Math.min(14.5, (14.5 * (cw - 66)) / Math.max(1, doc.width(f.value, F.serifBold, 14.5)));
    doc.line(f.label.toUpperCase(), fx + 56, top + 14, { font: F.sansBold, size: 6.2, color: C.gold, charSpace: 1 });
    doc.line(f.value, fx + 56, top + 24 + (14.5 - size) * 0.4, { font: F.serifBold, size, color: C.ink });
    doc.line(doc.wrap(f.sub, cw - 62, F.sans, 7)[0], fx + 56, top + 42, { font: F.sans, size: 7, color: C.muted });
  });
  doc.y = top + ch + 20;
}

function reading(doc: ReportDoc, r: Reading, kicker: string, size: number) {
  doc.ensure(96);
  doc.label(kicker);
  doc.para(r.title, { font: F.serifBold, size: 15.5, color: C.ink, leading: 1.14, after: 4 });
  doc.para(r.summary, { font: F.serifItalic, size: size * 1.31, color: C.ink, leading: 1.36, after: 5 });
  r.detail.forEach((d) => doc.para(d, { size, leading: 1.5 }));
  doc.y += 9;
}

/** Two pages for a planet: what it does in its sign, house and star, then what it carries, sees and brings, and when. */
async function planetPages(doc: ReportDoc, ctx: ReportContext, id: PlanetId, index: number) {
  await banner(doc, ctx, id, index);
  const info = PLANET_BY_ID[id];
  doc.toc.push({ level: 2, title: `${info.sanskrit} · ${id === 'sun' || id === 'moon' ? 'the ' : ''}${info.name}`, page: doc.page });
  const prof = PLANET_PROFILES[id];
  const pr = ctx.report.planets[id];
  doc.dropCap(`${cap(prof.essence)}. ${info.name} signifies ${list(prof.significations.slice(0, 6))}. At its best: ${prof.highExpression.replace(/\.$/, '')}. When strained: ${prof.lowExpression.replace(/\.$/, '')}.`, { size: 12.2, leading: 1.44, after: 14 });

  doc.fitted(2, 26, [9.8, 9.5, 9.2, 9, 8.8, 8.6, 8.4], (size) => {
    reading(doc, pr.sign, 'The sign · how it behaves', size);
    reading(doc, pr.house, 'The house · where it acts', size);
    reading(doc, pr.nakshatra, 'The star · why it acts', size);
  });

  const strengths = dedupe([...pr.sign.strengths, ...pr.house.strengths, ...pr.nakshatra.strengths]).slice(0, 6);
  const challenges = dedupe([...pr.sign.challenges, ...pr.house.challenges, ...pr.nakshatra.challenges]).slice(0, 6);
  const remedies = dedupe([pr.sign, pr.house, pr.nakshatra, ...pr.lordships].flatMap((r) => r.remedies ?? [])).slice(0, 4);
  const more = () => {
    company(doc, ctx, id);
    if (strengths.length || challenges.length) doc.twoLists({ title: 'Gifts to use', color: C.good, items: strengths }, { title: 'Lessons to work with', color: C.bad, items: challenges });
    stage(doc, ctx, id);
    if (remedies.length) {
      doc.callout({ label: 'Traditional supports', icon: id, body: 'Practices the tradition associates with this planet. Treat them as reflection and habit, not as guarantees.', bullets: remedies });
    }
  };
  doc.newPage();
  // the map of its gaze takes whatever room the rest of the page leaves
  const rest = doc.room - doc.height(more, CONTENT_W) - 12;
  let S = 284;
  while (S > 150 && doc.height(() => gaze(doc, ctx, id, S), CONTENT_W) > rest) S -= 6;
  gaze(doc, ctx, id, S);
  more();
  ctx.annotate?.(doc, `graha:${id}`);
}

/** Which houses the planet looks at, drawn as rays across the chart. */
function gaze(doc: ReportDoc, ctx: ReportContext, id: PlanetId, S: number) {
  const pr = ctx.report.planets[id];
  const { house } = ctx.chart.planets.find((p) => p.id === id)!;
  const seen = PLANET_PROFILES[id].aspects.map((a) => ((house + a - 2) % 12) + 1);
  const top = doc.y + 2;
  gazeChart(doc, id, house, seen, MARGIN.left + 2, top, S);
  doc.y = top + 2;
  doc.within(MARGIN.left + S + 26, CONTENT_W - S - 26, () => {
    doc.label('Drishti · where its gaze falls');
    doc.para(`From the ${ordinal(house)} house it looks at the ${list(seen.map(ordinal))}`, { font: F.serifBold, size: 18, color: C.ink, leading: 1.14, after: 8 });
    pr.aspects.forEach((a) => {
      doc.para(cap(a.title.replace(/^.* aspects the /, '')), { font: F.sansBold, size: 9, color: C.ink, leading: 1.4, after: 1 });
      doc.para(a.summary, { size: 9, leading: 1.45, after: 7 });
    });
  });
  doc.y = Math.max(doc.y, top + S + 18);
}

/** The houses it rules and the planets beside it, on cards. */
function company(doc: ReportDoc, ctx: ReportContext, id: PlanetId) {
  const pr = ctx.report.planets[id];
  const ruled = housesRuledBy(id, ctx.chart.ascendant.sign);
  const cards: ((min: number) => void)[] = [];
  const card = (label: string, title: string, draw: () => void) => cards.push((min) => doc.panel(() => {
    doc.label(label);
    doc.para(title, { font: F.serifBold, size: 15.5, color: C.ink, leading: 1.14, after: 6 });
    draw();
  }, { min }));
  if (pr.lordships.length) {
    card('Rulership · what it carries', `Lord of the ${list(ruled.map(ordinal))} house${ruled.length > 1 ? 's' : ''}`, () => pr.lordships.forEach((l, i) => {
      if (pr.lordships.length > 1) doc.para(l.title, { font: F.sansBold, size: 8.8, color: C.ink, leading: 1.4, after: 1 });
      doc.para(l.summary, { size: 9, leading: 1.45, after: i < pr.lordships.length - 1 ? 6 : 0 });
    }));
  }
  if (pr.conjunctions.length) {
    const near = ctx.chart.planets.filter((p) => p.id !== id && p.sign === ctx.chart.planets.find((q) => q.id === id)!.sign).map((p) => p.id);
    card('Company · in the same sign', `With ${list(near.map((p) => PLANET_BY_ID[p].name))}`, () => pr.conjunctions.forEach((c, i) => {
      const { y } = doc;
      const who = near.find((p) => c.title.includes(PLANET_BY_ID[p].name));
      if (who) doc.orb(who, doc.x + 8, y + 7.5, 7.5);
      doc.within(doc.x + (who ? 23 : 0), doc.w - (who ? 23 : 0), () => doc.para(gist(c.summary.replace(/^[^:]*[–-][^:]*:\s*/, '')), { size: 9, leading: 1.45, after: 0 }));
      doc.y = Math.max(doc.y, y + 15) + (i < pr.conjunctions.length - 1 ? 6 : 0);
    }));
  }
  if (pr.retrograde || pr.combust) {
    const notes = [...(pr.retrograde ? [pr.retrograde.summary, ...pr.retrograde.detail.slice(0, 1)] : []), ...(pr.combust ? [pr.combust] : [])];
    card('How it moved', pr.retrograde && pr.combust ? 'Retrograde and combust' : pr.retrograde ? 'Retrograde at birth' : 'Combust at birth', () => notes.forEach((t, i) => doc.para(gist(t), { size: 9, leading: 1.45, after: i < notes.length - 1 ? 6 : 0 })));
  }
  if (cards.length > 1) doc.pair(14, cards[0], cards[1]);
  cards.slice(cards.length > 1 ? 2 : 0).forEach((c) => c(0));
}

/** When its periods run, on a line of a hundred years. */
function stage(doc: ReportDoc, ctx: ReportContext, id: PlanetId) {
  const { now, dashas } = ctx;
  const birth = new Date(ctx.engineChart.meta.utc);
  const { name } = PLANET_BY_ID[id];
  const great = dashas.find((d) => fromTiming(d.lord) === id);
  const subs = dashas.flatMap((d) => (d.children ?? []).filter((k) => fromTiming(k.lord) === id && k.end > birth).map((k) => ({ within: PLANET_BY_ID[fromTiming(d.lord)].name, start: k.start, end: k.end })));
  if (!great) return;
  doc.ensure(100);
  doc.label('When it has the stage');
  const old = ageAt(birth, great.start);
  const when = great.end < now ? 'ran' : great.start <= now ? 'is running now,' : 'runs';
  const next = subs.find((s) => s.end > now && s.within !== name);
  doc.para([
    old >= 100 ? 'Its great period falls after your hundredth year, so it speaks through its sub-periods.'
      : `Its great period ${when} from ${monthYear(great.start < birth ? birth : great.start)} to ${monthYear(great.end)}, from age ${Math.max(0, old)} to ${ageAt(birth, great.end)}.`,
    next ? `${next.start <= now ? 'A sub-period of its own is running now' : 'Its next sub-period comes'}, inside ${next.within}'s, ${next.start <= now ? `until ${monthYear(next.end)}` : `from ${monthYear(next.start)} to ${monthYear(next.end)}`}.` : '',
  ].filter(Boolean).join(' '), { size: 9.2, leading: 1.5, after: 6 });
  doc.y += stageLine(doc, id, [{ from: great.start.getTime(), to: great.end.getTime(), great: true }, ...subs.map((s) => ({ from: s.start.getTime(), to: s.end.getTime(), great: false }))], birth.getTime(), MARGIN.left, doc.y, CONTENT_W, { today: now.getTime() }) + 12;
}

const dedupe = (xs: string[]) => [...new Set(xs.map((x) => x.trim()))].filter(Boolean);
