import { getSign } from '@vedic/interpretations';
import type { PlanetId } from '../../types/chart';
import { NAKSHATRAS, PLANET_BY_ID, signInfo } from '../../data/constants';
import { PLANET_IDS, elementSign, moonPhase, northChart, skyKey, southChart, wheelWithPlanets } from '../charts';
import type { ReportDoc } from '../doc';
import { DIGNITY_LABEL, cap, dms, list, ordinal } from '../format';
import { C, CONTENT_W, F, MARGIN, PAGE } from '../theme';
import type { ReportContext, SectionHelpers } from '../types';

export async function glance(doc: ReportDoc, ctx: ReportContext, h: SectionHelpers) {
  const { chart, art } = ctx;
  const moon = chart.planets.find((p) => p.id === 'moon')!;
  doc.chapter({
    numeral: h.numeral, kicker: 'The foundation', title: 'Your chart at a glance', art: await art.scene('wheel'),
    intro: 'Three points carry the most weight in a Vedic chart: the sign rising in the east at your birth, the sign the Moon was in, and the star (nakshatra) the Moon was passing. Together they describe your body and path, your mind and feelings, and your deepest instincts.',
  });

  // ---- the three pillars, in three columns under the opener
  const asc = getSign(chart.ascendant.sign);
  const ms = getSign(moon.sign);
  const nak = ctx.getNakshatra(moon.nakshatra);
  const pillars = [
    { img: await art.rashi(chart.ascendant.sign), label: 'Rising sign · Lagna', name: `${asc.name} rising`, sub: `${asc.sanskrit} · ${dms(chart.ascendant.degreeInSign)}`, text: `${asc.description} As your lagna, ${asc.name} shapes your body, temperament and the direction your life takes.` },
    { img: await art.rashi(moon.sign), label: 'Moon sign · Rashi', name: `Moon in ${ms.name}`, sub: `${ms.sanskrit} · ${ordinal(moon.house)} house`, text: `Your mind and emotions move ${ms.style}. In India this, not the Sun sign, is "your sign".` },
    { img: await art.nakshatra(moon.nakshatra), label: 'Birth star · Nakshatra', name: nak.name, sub: `Pada ${moon.pada} · ruled by ${PLANET_BY_ID[nak.lord].name}`, text: `${nak.description}` },
  ];
  const colW = (CONTENT_W - 2 * 20) / 3;
  const top = doc.y + 2;
  pillars.forEach((p, i) => {
    const cx = MARGIN.left + i * (colW + 20) + colW / 2;
    doc.medal(p.img, cx, top + 38, 38);
    let y = top + 86;
    doc.line(p.label.toUpperCase(), cx, y, { font: F.sansBold, size: 6.4, color: C.gold, charSpace: 1, align: 'center' });
    y += 11;
    doc.line(p.name, cx, y, { font: F.serifBold, size: 17.5, color: C.ink, align: 'center' });
    y += 21;
    doc.line(p.sub, cx, y, { font: F.sans, size: 7.8, color: C.muted, align: 'center' });
    y += 15;
    const all = doc.wrap(p.text, colW, F.sans, 8.4);
    const fit = Math.max(3, Math.floor((doc.bottom + 14 - y) / 12.4));
    // stop at the end of a sentence when the words run past the foot of the page
    let words = all.slice(0, fit).join(' ');
    if (all.length > fit) words = words.slice(0, Math.max(words.lastIndexOf('. ') + 1, words.lastIndexOf('.') === words.length - 1 ? words.length : 0) || words.length);
    doc.wrap(words, colW, F.sans, 8.4).forEach((ln, li) => doc.line(ln, cx, y + li * 12.4, { font: F.sans, size: 8.4, color: C.body, align: 'center' }));
  });

  birthChart(doc, ctx);
  positions(doc, ctx);
  birthday(doc, ctx);
  sky(doc, ctx);
  ctx.glossary.set('Ayanamsa', 'The gap in degrees between the tropical (seasonal) and sidereal (star-based) zodiacs. Lahiri, the Indian government standard, is used here.');
}

/** The chart in both styles, with a key to every planet. */
function birthChart(doc: ReportDoc, ctx: ReportContext) {
  const { chart } = ctx;
  doc.newPage();
  doc.h2('Your birth chart', { kicker: 'Rashi chart · D1', toc: true });
  const S = 330;
  const y0 = doc.y + 4;
  northChart(doc, chart, chart.vargas.D1!, MARGIN.left + 2, y0, S, { degrees: true });
  const kx = MARGIN.left + S + 24;
  const kw = CONTENT_W - S - 24;
  const rows: { id?: PlanetId; name: string; sub: string }[] = [
    { name: 'Ascendant', sub: `${signInfo(chart.ascendant.sign).name} ${dms(chart.ascendant.degreeInSign)}` },
    ...PLANET_IDS.map((id) => { const p = chart.planets.find((x) => x.id === id)!; return { id, name: `${PLANET_BY_ID[id].abbr} · ${PLANET_BY_ID[id].name}`, sub: `${signInfo(p.sign).name} ${dms(p.degreeInSign)}` }; }),
  ];
  const rh = S / rows.length;
  rows.forEach((r, i) => {
    const cy = y0 + (i + 0.5) * rh;
    if (r.id) doc.orb(r.id, kx + 11, cy, 10.5);
    else { doc.disc(kx + 11, cy, 10.5, ['signs', chart.ascendant.sign]); }
    doc.line(r.name, kx + 29, cy - 11.5, { font: F.serifBold, size: 12.5, color: C.ink });
    doc.line(r.sub, kx + 29, cy + 3, { font: F.sans, size: 7.8, color: C.muted });
    if (i) doc.stroke(C.rule, 0.4).pdf.line(kx, cy - rh / 2, kx + kw, cy - rh / 2);
  });
  doc.y = y0 + S + 12;
  doc.para('North Indian style. The glowing diamond is the 1st house, where the rising sign sits. R marks a planet that was retrograde, C one that was combust (very close to the Sun).', { size: 7.8, color: C.muted, after: 14, width: S + 4 });

  const s2 = 218;
  const y1 = doc.y;
  southChart(doc, chart, chart.vargas.D1!, MARGIN.left + CONTENT_W - s2 - 2, y1, s2, { centre: ['Rashi', chart.input.name?.trim() || 'Birth chart', chart.input.date] });
  doc.within(MARGIN.left, CONTENT_W - s2 - 26, () => {
    doc.label('Understanding · two ways to draw one sky');
    doc.para('The same chart in two styles', { font: F.serifBold, size: 17, color: C.ink, leading: 1.15, after: 5 });
    doc.para('In the North Indian diamond above, the houses stay still. The top diamond is always the 1st house and the count runs anticlockwise. The small numbers are the signs: 1 is Aries, 12 is Pisces.', { size: 9.2 });
    doc.para('In the South Indian square, the signs stay still. Pisces is always in the top-left corner and the signs run clockwise; a diagonal stroke marks the ascendant. Houses are whole signs: whatever sign rises is the whole 1st house, the next sign is the 2nd, and so on.', { size: 9.2 });
  });
  doc.y = Math.max(doc.y, y1 + s2 + 12);
}

const ELEMENT_TEXT: Record<string, string> = {
  fire: 'Fire gives drive, warmth and the urge to lead and initiate.',
  earth: 'Earth gives patience, practicality and a feel for what lasts.',
  air: 'Air gives ideas, sociability and a mind that connects things.',
  water: 'Water gives feeling, intuition and a deep need for belonging.',
};
const MOD_TEXT: Record<string, string> = {
  movable: 'you tend to start things and move toward change.',
  fixed: 'you tend to hold your course and build steadily.',
  dual: 'you tend to adapt, learn and keep several options open.',
};

function positions(doc: ReportDoc, ctx: ReportContext) {
  const { chart, report } = ctx;
  doc.newPage();
  doc.h2('Where each planet stood', { kicker: 'Planetary positions', toc: true, keep: 200 });
  doc.table(
    [
      { header: 'Planet', width: 0.21, font: F.sansBold },
      { header: 'Sign', width: 0.17 },
      { header: 'Degree', width: 0.1, align: 'right' },
      { header: 'Nakshatra', width: 0.2 },
      { header: 'House', width: 0.09, align: 'center' },
      { header: 'Dignity', width: 0.16 },
    ],
    [
      ['Ascendant', { text: signInfo(chart.ascendant.sign).name, sign: chart.ascendant.sign }, dms(chart.ascendant.degreeInSign), `${NAKSHATRAS[chart.ascendant.nakshatra - 1].name} ${chart.ascendant.pada}`, '1', ''],
      ...PLANET_IDS.map((id) => {
        const p = chart.planets.find((x) => x.id === id)!;
        const { dignity } = report.planets[id];
        const good = ['exalted', 'moolatrikona', 'own', 'great_friend'].includes(dignity);
        const bad = ['debilitated', 'great_enemy', 'enemy'].includes(dignity);
        const node = id === 'rahu' || id === 'ketu';
        const marks = node ? '' : `${p.retrograde ? ' (R)' : ''}${p.combust ? ' (C)' : ''}`;
        return [
          { text: `${PLANET_BY_ID[id].name}${marks}`, orbs: [id] },
          { text: signInfo(p.sign).name, sign: p.sign },
          dms(p.degreeInSign),
          `${NAKSHATRAS[p.nakshatra - 1].name} ${p.pada}`,
          String(p.house),
          { text: DIGNITY_LABEL[dignity], dot: good ? C.good : bad ? C.bad : C.faint },
        ];
      }),
    ],
    { size: 9.2 },
  );
  doc.y -= 6;
  doc.para('Dignity says how comfortable a planet is in its sign, from exalted (at its best) to debilitated (needs effort). The number after each star is its pada, or quarter.', { size: 8, color: C.muted, after: 10 });

  // ---- the elements, as rows of planets
  const lights = chart.planets.filter((p) => p.id !== 'rahu' && p.id !== 'ketu');
  const byElement: Record<string, (PlanetId | 'asc')[]> = { fire: [], earth: [], air: [], water: [] };
  const mods = { movable: 0, fixed: 0, dual: 0 } as Record<string, number>;
  const put = (id: PlanetId | 'asc', sign: number) => { byElement[getSign(sign).element].push(id); mods[getSign(sign).modality]++; };
  put('asc', chart.ascendant.sign);
  lights.forEach((p) => put(p.id, p.sign));
  const ranked = Object.entries(byElement).sort((a, b) => b[1].length - a[1].length);
  doc.h2('The balance of elements', { kicker: 'Fire, earth, air and water', toc: true, keep: 170 });
  const gap = 10;
  const w = (CONTENT_W - gap * 3) / 4;
  const top = doc.y + 2;
  const H = 116;
  (['fire', 'earth', 'air', 'water'] as const).forEach((el, i) => {
    const x = MARGIN.left + i * (w + gap);
    const ids = byElement[el];
    doc.card(x, top, w, H);
    elementSign(doc, el, x + 20, top + 21, 8.5, C.gold);
    doc.line(cap(el), x + 36, top + 13, { font: F.serifBold, size: 16, color: C.ink });
    doc.line(String(ids.length), x + w - 12, top + 11, { font: F.serifBold, size: 20, color: C.gold, align: 'right' });
    ids.forEach((id, j) => {
      const px = x + 20 + (j % 4) * 25;
      const py = top + 55 + Math.floor(j / 4) * 26;
      if (id === 'asc') doc.disc(px, py, 10.5, ['signs', chart.ascendant.sign]);
      else doc.orb(id, px, py, 10.5);
    });
    if (!ids.length) doc.line('None', x + 12, top + 50, { font: F.serifItalic, size: 11, color: C.muted });
    doc.line(ids.map((id) => (id === 'asc' ? 'Asc' : PLANET_BY_ID[id].abbr)).join(' · '), x + 12, top + H - 16, { font: F.sans, size: 7.2, color: C.muted });
  });
  doc.y = top + H + 14;
  doc.para(`Counting the ascendant and the seven visible planets, ${ranked[0][0]} leads${ranked[1][1].length === ranked[0][1].length ? ` together with ${ranked[1][0]}` : ''}. ${ELEMENT_TEXT[ranked[0][0]]} By quality the chart has ${mods.movable} movable, ${mods.fixed} fixed and ${mods.dual} dual placements: ${MOD_TEXT[Object.entries(mods).sort((a, b) => b[1] - a[1])[0][0]]}`);
}

const PHASES: [number, string][] = [[12, 'New Moon'], [80, 'Waxing crescent'], [100, 'First quarter'], [168, 'Waxing gibbous'], [192, 'Full Moon'], [260, 'Waning gibbous'], [280, 'Last quarter'], [348, 'Waning crescent'], [361, 'New Moon']];

/** The Moon on the night of the birth, and the five limbs of the day. */
function birthday(doc: ReportDoc, ctx: ReportContext) {
  const { chart, art } = ctx;
  const pc = ctx.engineChart.panchanga;
  const [sun, moon] = ['sun', 'moon'].map((id) => chart.planets.find((p) => p.id === id)!);
  const apart = (moon.longitude - sun.longitude + 360) % 360;
  const lit = Math.round(((1 - Math.cos((apart * Math.PI) / 180)) / 2) * 100);
  doc.newPage();
  doc.h2('The day you were born', { kicker: 'Birth panchanga', toc: true, keep: 200 });
  const words = () => {
    doc.para('An Indian almanac (panchanga, "five limbs") describes every day by five measures of the Sun and Moon. The limbs of your birth day are read as quiet background colours to the whole chart.', { font: F.serif, size: 12.2, leading: 1.46, after: 10 });
    doc.facts([
      ['Vara · weekday', `${pc.varaName}, ruled by ${PLANET_BY_ID[pc.varaLord as PlanetId]?.name ?? cap(pc.varaLord)}`],
      ['Tithi · lunar day', `${pc.tithiName} (${cap(pc.paksha)} paksha)`],
      ['Nakshatra · star', pc.nakshatraName],
      ['Yoga · Sun plus Moon', pc.yogaName],
      ['Karana · half a tithi', pc.karanaName],
      ['Moon phase', pc.paksha === 'shukla' ? 'Waxing, toward full' : 'Waning, toward new'],
    ], 3, { size: 14 });
    doc.y += 4;
    doc.callout({
      label: 'Understanding · the five limbs',
      body: 'Vara is the weekday and its planetary ruler. Tithi is the lunar day, one of thirty steps of 12° in the Moon\'s distance from the Sun; the bright half (shukla paksha) waxes, the dark half (krishna paksha) wanes. Nakshatra is the Moon\'s star. Yoga is one of 27 measures of the Sun and Moon\'s combined motion, and karana is half a tithi. Muhurta, the art of choosing good dates, is built from these same five limbs.',
    });
    doc.callout({
      label: 'Understanding · the sidereal zodiac', icon: 'sun',
      body: [
        'Western astrology ties its zodiac to the seasons. Vedic astrology ties it to the stars themselves, so the signs slowly drift apart: today the difference, called the ayanamsa, is about 24°. That is why your Vedic Sun sign is often the sign before the one you know from magazines.',
        `Each sign spans 30°. Each nakshatra spans 13°20′ and is split into four padas (quarters) of 3°20′. Your Moon at ${dms(moon.degreeInSign)} ${signInfo(moon.sign).name} falls in ${NAKSHATRAS[moon.nakshatra - 1].name}, pada ${moon.pada}.`,
      ],
    });
  };
  const top = doc.y + 2;
  const H = Math.max(140, Math.min(250, doc.room - doc.height(words, CONTENT_W) - 22));
  doc.cover(art.sky, MARGIN.left, top, CONTENT_W, H, 10, 0); // the top of the picture, where no bright star runs through the words
  doc.stroke(C.goldMid, 1).pdf.roundedRect(MARGIN.left, top, CONTENT_W, H, 10, 10, 'S');
  const r = Math.min(76, H * 0.36);
  moonPhase(doc, MARGIN.left + 104, top + H / 2, r, apart, chart.input.latitude < 0);
  doc.within(MARGIN.left + 204, CONTENT_W - 228, () => {
    doc.y = top + H / 2 - 50;
    doc.label('The Moon that night', { color: C.goldLight });
    doc.para(PHASES.find(([to]) => apart < to)![1], { font: F.serifBold, size: 32, color: '#FFFFFF', leading: 1.12, after: 6 });
    doc.para(`${lit}% of its face was lit, and it was ${apart < 180 ? 'growing toward full' : 'shrinking toward new'}. It was crossing ${pc.nakshatraName}, in ${signInfo(moon.sign).name}.`, { size: 10, color: C.starlight, after: 0 });
  });
  doc.y = top + H + 18;
  words();
}

/** A dark page of its own for the wheel, with every planet at its true place. */
function sky(doc: ReportDoc, ctx: ReportContext) {
  const { chart, art } = ctx;
  const asc = chart.ascendant;
  doc.nightPage(art.sky);
  doc.setRunning('Your sky on the great wheel');
  doc.toc.push({ level: 2, title: 'Your sky on the great wheel', page: doc.page });
  const cx = PAGE.w / 2;
  doc.line('THE ZODIAC AND THE 27 NAKSHATRAS', cx, 50, { font: F.sansBold, size: 7.4, color: C.goldLight, charSpace: 2, align: 'center' });
  doc.line('Your sky on the great wheel', cx, 64, { font: F.serifBold, size: 32, color: '#FFFFFF', align: 'center' });
  const R = 232;
  const cy = 112 + R;
  doc.halo(cx, cy, R * 0.98, R * 1.2, '#FFC766', 0.016);
  wheelWithPlanets(doc, chart, art.wheel, cx, cy, R);
  let y = cy + R + 20;
  y += skyKey(doc, chart, MARGIN.left + 14, y, CONTENT_W - 14);
  doc.y = y + 2;
  doc.para(`The wheel is turned so your ascendant, ${signInfo(asc.sign).name} at ${dms(asc.degreeInSign)}, sits at the gold pointer on the left, where the eastern horizon was at your birth. From the centre outwards: the planets, the twelve signs and the twenty-seven stars. A bright tick marks each planet's exact place.`, { size: 8.6, color: '#C9C6DA', align: 'center', leading: 1.5 });
}

/** "Mars and Venus" from ids, for sentences. */
export const names = (ids: PlanetId[]) => list(ids.map((id) => PLANET_BY_ID[id].name));
