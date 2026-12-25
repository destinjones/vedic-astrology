import { SATURN_PHASE_TEXT } from '@vedic/timing';
import type { PlanetId } from '../../types/chart';
import { PLANET_BY_ID, signInfo } from '../../data/constants';
import { lanes, monthGrid, savBars, weatherChart, type Lane } from '../charts';
import type { ReportDoc } from '../doc';
import { ageAt, fromTiming, list, monthYear, ordinal, shortDate, toneWord } from '../format';
import { C, CONTENT_W, F, MARGIN, heat } from '../theme';
import type { ReportContext, SectionHelpers } from '../types';
import { scoreDot, signed } from './dasha';

export async function timing(doc: ReportDoc, ctx: ReportContext, h: SectionHelpers) {
  const t = ctx.timeline!;
  const { now } = ctx;
  const birth = new Date(ctx.engineChart.meta.utc);
  doc.chapter({
    numeral: h.numeral, kicker: 'Good times and hard times', title: 'The seasons ahead', art: await ctx.art.scene('moons'),
    intro: 'Your dashas set the long chapters of life; the moving planets (gochara, transits) set the weather inside each chapter. This chapter combines the two into a forecast for the next five years, then looks at Saturn\'s long cycles and at the retrogrades coming up.',
  });
  doc.callout({
    label: 'Understanding · how the forecast is scored',
    body: [
      'Each week gets a score from −100 to +100. Just over half comes from the dasha and sub-period running that week; the rest from transits, judged from your Moon sign as classical gochara teaches, with vedha (obstruction) and the ashtakavarga bindus that say how welcoming each sign is to each planet.',
      'Transit scores are measured against your own long-run average, so "demanding" means harder than usual for you, not hard in absolute terms. The weighting is this site\'s own synthesis of the classical rules, so treat the numbers as a guide to emphasis, not a verdict.',
    ],
  });

  doc.newPage();
  doc.h2('Your life weather', { kicker: `${monthYear(t.range.from)} to ${monthYear(t.range.to)}`, toc: true, keep: 260 });
  const series = t.series.map((p) => ({ t: p.date.getTime(), v: p.combined }));
  const wy = doc.y + 18;
  weatherChart(doc, series, MARGIN.left + 8, wy, CONTENT_W - 16, 206, { today: now.getTime(), bands: t.saturn.sadeSati.map((s) => ({ from: s.start.getTime(), to: s.end.getTime(), label: 'Sade Sati' })) });
  doc.y = wy + 206 + 32;
  doc.para('Your score week by week. Above the line the weeks tend to help you; below it they ask more of you.', { size: 8.2, color: C.muted, align: 'center', after: 14 });
  doc.h3('Month by month', { size: 18, keep: 180 });
  doc.y += monthGrid(doc, series, MARGIN.left, doc.y + 2, CONTENT_W, { today: now.getTime() }) + 12;

  const windows = t.windows.filter((w) => w.end > now);
  if (windows.length) {
    doc.h2('Windows worth marking', { kicker: 'The strongest stretches, either way', toc: true, keep: 170 });
    doc.table(
      [
        { header: 'When', width: 0.3, font: F.sansBold },
        { header: 'Feel', width: 0.17 },
        { header: 'Periods', width: 0.14 },
        { header: 'Main drivers', width: 0.39 },
      ],
      windows.slice(0, 14).map((w) => [
        `${shortDate(w.start)} to ${shortDate(w.end)}`,
        { text: w.tone === 'favourable' ? 'Supportive' : 'Demanding', dot: w.tone === 'favourable' ? C.good : C.bad },
        { text: '', orbs: w.dashaPath.map(fromTiming) },
        w.drivers.slice(1).join('; ') || w.drivers[0] || '',
      ]),
      { size: 8.6 },
    );
  }

  const snap = t.now;
  doc.h2('The sky today', { kicker: shortDate(snap.date), toc: true, keep: 220 });
  doc.table(
    [
      { header: 'Planet', width: 0.2, font: F.sansBold },
      { header: 'Passing through', width: 0.18 },
      { header: 'From Moon', width: 0.12, align: 'center' },
      { header: 'From lagna', width: 0.12, align: 'center' },
      { header: 'Note', width: 0.26 },
      { header: 'Score', width: 0.12, align: 'right' },
    ],
    snap.planets.map((p) => [
      { text: PLANET_BY_ID[fromTiming(p.planet)].name + (p.retrograde && p.planet !== 'Rahu' && p.planet !== 'Ketu' ? ' (R)' : ''), orbs: [fromTiming(p.planet)] },
      { text: signInfo(p.sign + 1).name, sign: p.sign + 1 },
      ordinal(p.houseFromMoon), ordinal(p.houseFromLagna),
      p.obstructedBy ? `Obstructed by ${p.obstructedBy}` : p.contacts.length ? p.contacts.map((c) => `${c.kind} natal ${c.natal}`).join(', ') : p.favourable ? 'Favourable house' : '',
      { text: signed(p.score), dot: scoreDot(p.score) },
    ]),
    { size: 8.6 },
  );

  // ---- Saturn
  doc.h2('Saturn\'s long cycles', { kicker: 'Sade Sati, Kantaka and Ashtama Shani', toc: true, keep: 260 });
  doc.para('Saturn takes about two and a half years to cross a sign. Its passage over the sign before your Moon, your Moon sign and the sign after it is the famous seven-and-a-half-year Sade Sati: a period of pressure, responsibility and maturing that most people meet two or three times. Its transits 4th and 8th from the Moon (Kantaka and Ashtama Shani) are shorter echoes of the same theme.');
  const spells = t.saturn.sadeSati;
  if (spells.length) {
    doc.ensure(96);
    doc.y += saturnLife(doc, spells.map((s) => ({ from: s.start.getTime(), to: s.end.getTime(), score: s.severity.score })), birth.getTime(), now.getTime()) + 12;
    doc.table(
      [
        { header: 'Sade Sati', width: 0.38, font: F.sansBold },
        { header: 'Your age', width: 0.17, align: 'center' },
        { header: 'Bindus', width: 0.2, align: 'center' },
        { header: 'Intensity', width: 0.25 },
      ],
      spells.map((s) => {
        const live = s.start <= now && now < s.end;
        const cell = { fill: live ? C.goldPale : undefined };
        return [
          { ...cell, text: `${monthYear(s.start)} to ${monthYear(s.end)}${live ? ' (now)' : ''}`, color: C.ink },
          { ...cell, text: `${ageAt(birth, s.start)} to ${ageAt(birth, s.end)}` },
          { ...cell, text: s.bindus.join(' · ') },
          { ...cell, text: toneWord(s.severity.score), dot: scoreDot(s.severity.score) },
        ];
      }),
      { size: 9 },
    );
    doc.y -= 6;
    doc.para('Bindus are Saturn\'s ashtakavarga points in the three signs it crosses (out of 8). Four or more makes a sign easier to pass through; three or fewer makes it heavier.', { size: 8, color: C.muted });
  }
  const phasesSoon = t.saturn.phases.filter((p) => p.end > now && p.start < new Date(now.getTime() + 12 * 3.15576e10));
  if (phasesSoon.length) {
    doc.h3('Saturn phases in the next twelve years', { keep: 80 });
    doc.bullets(phasesSoon.slice(0, 8).map((p) => `${monthYear(p.start)} to ${monthYear(p.end)}${p.reentry ? ' (retrograde re-entry)' : ''}: ${SATURN_PHASE_TEXT[p.kind]}`));
  }

  // ---- retrogrades
  doc.h2('Retrogrades', { kicker: 'When planets appear to move backwards', toc: true, keep: 300 });
  doc.para('From Earth, every planet except the Sun and Moon seems to stop, reverse and stop again a few times a year. In Jyotisha a retrograde planet is close to the Earth and unusually strong, but its energy turns inward: the period favours revising, repairing and finishing over launching. The weeks before and after the loop (its shadows) cover the same degrees and belong to the same story.');
  const natalR = ctx.chart.planets.filter((p) => p.retrograde && p.id !== 'rahu' && p.id !== 'ketu');
  doc.para(natalR.length
    ? `At your birth ${list(natalR.map((p) => PLANET_BY_ID[p.id].name))} ${natalR.length > 1 ? 'were' : 'was'} retrograde. When ${natalR.length > 1 ? 'these planets turn' : 'this planet turns'} retrograde again in the sky, the period often feels more natural to you than to most people.`
    : 'No planet was retrograde at your birth, so you may feel retrograde periods as a change of pace more than most.');
  const soon = t.retrogrades.filter((r) => (r.postShadowEnd ?? r.stationDirect ?? r.stationRetrograde) > now);
  if (soon.length) {
    const from = now.getTime();
    const to = from + 2.5 * 3.15576e10;
    const rows: Lane[] = (['mercury', 'venus', 'mars', 'jupiter', 'saturn'] as PlanetId[]).map((planet) => ({
      planet,
      spans: soon.filter((r) => fromTiming(r.planet) === planet).flatMap((r) => [
        { from: (r.preShadowStart ?? r.stationRetrograde).getTime(), to: (r.postShadowEnd ?? r.stationDirect ?? r.stationRetrograde).getTime(), pale: true },
        ...(r.stationDirect ? [{ from: r.stationRetrograde.getTime(), to: r.stationDirect.getTime() }] : []),
      ]),
    }));
    doc.ensure(rows.length * 23 + 60);
    doc.y += 6;
    doc.y += lanes(doc, rows, MARGIN.left, doc.y, CONTENT_W, from, to) + 4;
    const y = doc.y;
    const cx = MARGIN.left + 74;
    doc.fill(C.goldMid).pdf.roundedRect(cx, y + 1, 20, 7, 3.5, 3.5, 'F');
    doc.line('Retrograde', cx + 26, y + 0.6, { font: F.sans, size: 7.6, color: C.muted });
    doc.fill(C.goldPale).pdf.roundedRect(cx + 86, y + 2, 20, 5, 2.5, 2.5, 'F');
    doc.line('Shadow, before and after', cx + 112, y + 0.6, { font: F.sans, size: 7.6, color: C.muted });
    doc.y = y + 24;
    doc.table(
      [
        { header: 'Planet', width: 0.17, font: F.sansBold },
        { header: 'Turns back', width: 0.16 },
        { header: 'Turns forward', width: 0.16 },
        { header: 'Your houses', width: 0.13, align: 'center' },
        { header: 'What it touches', width: 0.38 },
      ],
      soon.slice(0, 11).map((r) => [
        { text: PLANET_BY_ID[fromTiming(r.planet)].name, orbs: [fromTiming(r.planet)] },
        shortDate(r.stationRetrograde),
        r.stationDirect ? shortDate(r.stationDirect) : '',
        r.natalHouses.map(String).join(', '),
        r.contacts.length ? `Crosses natal ${list(r.contacts.map((c) => `${c.planet}${c.kind === 'opposition' ? ' (opposite)' : ''}`))}` : r.summary.split('.')[0],
      ]),
      { size: 8.6 },
    );
  }

  // ---- ashtakavarga
  const av = t.ashtakavarga;
  doc.h2('Ashtakavarga', { kicker: 'The strength of each sign for you', toc: true, keep: 330 });
  doc.para('Ashtakavarga ("eight-fold division") gives every sign a number of points, bindus, from each planet and the ascendant. The totals across all signs (Sarvashtakavarga) always add up to 337, so the average is 28. Signs above 28 are where transits tend to go well for you; signs well below it are where they ask more.');
  const by = doc.y + 10;
  savBars(doc, av.sav, ctx.chart.ascendant.sign, MARGIN.left + 8, by, CONTENT_W - 16, 196);
  doc.y = by + 196 + 18;
  const ranked = av.sav.map((v, i) => ({ v, sign: i + 1 })).sort((a, b) => b.v - a.v);
  const houseOf = (s: number) => ((s - ctx.chart.ascendant.sign + 12) % 12) + 1;
  doc.twoLists(
    { title: 'Strongest signs', color: C.good, items: ranked.slice(0, 3).map((r) => `${signInfo(r.sign).name} (${ordinal(houseOf(r.sign))} house): ${r.v} bindus`) },
    { title: 'Most demanding signs', color: C.bad, items: ranked.slice(-3).reverse().map((r) => `${signInfo(r.sign).name} (${ordinal(houseOf(r.sign))} house): ${r.v} bindus`) },
  );
}

/** Every Sade Sati on one line from birth to a hundred, with today marked. Returns the height used. */
function saturnLife(doc: ReportDoc, spells: { from: number; to: number; score: number }[], birth: number, now: number) {
  const x = MARGIN.left + 34;
  const w = CONTENT_W - 44;
  const year = 3.15576e10;
  const X = (t: number) => x + Math.max(0, Math.min(1, (t - birth) / (100 * year))) * w;
  const y = doc.y + 26;
  doc.orb('saturn', MARGIN.left + 12, y, 12);
  doc.fill(C.paperDeep).pdf.roundedRect(x, y - 7, w, 14, 7, 7, 'F');
  for (const s of spells) {
    const a = X(s.from);
    const b = X(s.to);
    if (b - a < 1) continue;
    doc.fill(heat(s.score)).pdf.roundedRect(a, y - 9, b - a, 18, 4, 4, 'F');
    doc.line(`${Math.max(0, Math.floor((s.from - birth) / year))} to ${Math.floor((s.to - birth) / year)}`, (a + b) / 2, y - 21, { font: F.sansBold, size: 7.4, color: C.ink, align: 'center' });
  }
  for (let age = 0; age <= 100; age += 10) doc.line(String(age), X(birth + age * year), y + 14, { font: F.sans, size: 7, color: C.muted, align: 'center' });
  doc.line('AGE', MARGIN.left + 12, y + 16, { font: F.sansBold, size: 6, color: C.muted, charSpace: 0.8, align: 'center' });
  const nx = X(now);
  doc.stroke(C.ink, 1.3).pdf.line(nx, y - 11, nx, y + 26);
  doc.diamond(nx, y + 27, 3, C.ink);
  doc.line('now', nx + 6, y + 23, { font: F.sansBold, size: 7, color: C.ink });
  return 26 + 36;
}
