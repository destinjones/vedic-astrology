import { HOUSE_TOPICS, type Ephemeris } from '@vedic/timing';
import { PLANET_BY_ID, signInfo } from '../../data/constants';
import type { ReportDoc } from '../doc';
import { ageAt, fromTiming, monthYear, ordinal, shortDate, toneWord } from '../format';
import { yearHead, yearLanes } from '../charts';
import { C, CONTENT_W, F, MARGIN } from '../theme';
import type { SectionHelpers } from '../types';
import { DASHA_FLAVOR } from '../sections/dasha';
import { astrologerNote, type BookContext, lesson, prose, sources, writeHere } from './common';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const BPHS = 'Brihat Parashara Hora Shastra (BPHS)';
const tc = (s: number) => (s >= 15 ? C.good : s <= -15 ? C.bad : C.mixed);
const name = (p: string) => PLANET_BY_ID[fromTiming(p)].name;
const dayMonth = (d: Date) => `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`;
const signOf = (lon: number) => Math.floor((((lon % 360) + 360) % 360) / 30) + 1;
const houseFrom = (from: number, sign: number) => ((sign - from + 12) % 12) + 1;

/** Jupiter's transit counted from the natal Moon, in the spirit of the classical gochara chapters. */
const JUPITER_FROM_MOON: Record<number, string> = {
  1: 'Jupiter over your Moon (janma guru): a year of new beginnings and moves, though the texts warn it can feel unsettled and costly.',
  2: 'one of Jupiter\'s best positions: money, family life and your words carry more weight.',
  3: 'a modest position: effort meets delays, and a change of role or place is common.',
  4: 'a mixed position: home and family need attention, and peace of mind takes work.',
  5: 'one of Jupiter\'s best positions: children, creativity, study and romance flourish, and good counsel arrives.',
  6: 'a testing position: rivals, debts and health ask for care, though service and hard work pay.',
  7: 'one of Jupiter\'s best positions: partnership, marriage, agreements and journeys are favoured.',
  8: 'a testing position: fatigue, hidden worries and slow progress; a year for depth rather than display.',
  9: 'one of Jupiter\'s best positions: fortune, teachers, faith and long journeys open up.',
  10: 'a mixed position: career changes and pressure on status; avoid overreaching.',
  11: 'one of Jupiter\'s best positions: gains, recognition and wishes fulfilled, through friends and networks.',
  12: 'a costly position: expenses, travel and retreat; generosity and inner work go well.',
};
const SATURN_FROM_MOON: Record<number, string> = {
  1: 'Saturn over your Moon, the peak of Sade Sati: emotional weight, responsibility and deep maturing.',
  2: 'the setting phase of Sade Sati: finances, family and speech need care, and things start to ease.',
  3: 'one of Saturn\'s best positions: courage, steady effort and success over obstacles.',
  4: 'Kantaka (Ardhashtama) Shani: home, property and peace of mind need patience.',
  5: 'a demanding position: worries about children or creative work, and judgement needs checking.',
  6: 'one of Saturn\'s best positions: rivals fall away, health and work routines strengthen.',
  7: 'a demanding position: partnerships are tested and travel is tiring; commitments mature.',
  8: 'Ashtama Shani: a slow, heavy stretch; protect health and avoid risk.',
  9: 'a demanding position: luck and support feel thin; keep faith with long-term work.',
  10: 'a mixed position: heavy work and responsibility at work, rewarded later rather than now.',
  11: 'one of Saturn\'s best positions: steady gains and the reward of earlier effort.',
  12: 'the rising phase of Sade Sati: expenses and sleep need care, and the old order loosens.',
};

/** How well a slow planet does in each house from the Moon, for the colour of its stretch of the year. */
const GOOD_FROM_MOON: Record<'Jupiter' | 'Saturn', number[]> = { Jupiter: [2, 5, 7, 9, 11], Saturn: [3, 6, 11] };
const HARD_FROM_MOON: Record<'Jupiter' | 'Saturn', number[]> = { Jupiter: [6, 8, 12], Saturn: [1, 4, 5, 7, 8, 9, 12] };

// ------------------------------------------------------------------ dasha wall chart

/** Every mahadasha and antardasha of a lifetime, as a reference to pin up. */
export function wallChart(doc: ReportDoc, ctx: BookContext) {
  const { dashas, now } = ctx;
  const birth = new Date(ctx.engineChart.meta.utc);
  const end = new Date(birth.getTime() + 100 * 3.15576e10);
  doc.newPage();
  doc.setRunning('Your life in periods');
  doc.h2('Your life in periods', { kicker: 'A wall chart of every dasha', toc: true });
  doc.para('Every mahadasha and antardasha from your birth to your hundredth year, with a dot for how supportive each is for your chart: blue-green supportive, grey mixed, terracotta demanding. The shaded row is running now.', { size: 9, color: C.muted, after: 12 });
  const mahas = dashas.filter((d) => d.start < end && d.end > birth).map((m) => ({ m, kids: (m.children ?? []).filter((k) => k.end > birth && k.start < end) }));
  // rows as tall as one page allows
  const rows = mahas.reduce((n, { kids }) => n + kids.length, 0);
  const rh = Math.max(10.6, Math.min(14, ((doc.room - 24) * 2 - mahas.length * 41) / rows));
  doc.balanced(2, 22, () => {
    for (const { m, kids } of mahas) {
      doc.ensure(44 + Math.min(3, kids.length) * rh);
      const live = m.start <= now && now < m.end;
      const { x, w, y: top } = doc;
      doc.fill(live ? C.gold : C.nightSoft).pdf.roundedRect(x, top, w, 26, 5, 5, 'F');
      doc.orb(fromTiming(m.lord), x + 15, top + 13, 10, { rim: C.goldLight });
      doc.line(`${name(m.lord)} mahadasha`, x + 31, top + 6, { font: F.serifBold, size: 13.5, color: '#FFFFFF' });
      doc.line(`${m.start.getUTCFullYear()} to ${m.end.getUTCFullYear()}`, x + w - 9, top + 5.5, { font: F.sans, size: 7.4, color: '#FFFFFF', align: 'right' });
      doc.line(`age ${Math.max(0, ageAt(birth, m.start))} to ${ageAt(birth, m.end)}`, x + w - 9, top + 14.5, { font: F.sans, size: 7, color: C.goldPale, align: 'right' });
      doc.y = top + 31;
      for (const k of kids) {
        if (doc.y + rh > doc.bottom + 2) doc.breakFrame();
        const running = k.start <= now && now < k.end;
        if (running) doc.fill(C.goldPale).pdf.roundedRect(doc.x, doc.y - 2, doc.w, rh, 3, 3, 'F');
        doc.fill(tc(k.score)).pdf.circle(doc.x + 7, doc.y + 5, 2.4, 'F');
        doc.line(`${PLANET_BY_ID[fromTiming(m.lord)].abbr} and ${name(k.lord)}`, doc.x + 16, doc.y + 0.6, { font: running ? F.sansBold : F.sans, size: 8.2, color: C.ink });
        doc.line(`${monthYear(k.start)} to ${monthYear(k.end)}`, doc.x + doc.w - 6, doc.y + 0.8, { font: F.sans, size: 7.8, color: C.muted, align: 'right' });
        doc.y += rh;
      }
      doc.y += 10;
    }
  });
}

// ------------------------------------------------------------------ year by year

export async function forecast(doc: ReportDoc, ctx: BookContext, h: SectionHelpers, eph: Ephemeris | null) {
  const { chart, dashas, now } = ctx;
  const t = ctx.forecast;
  const birth = new Date(ctx.engineChart.meta.utc);
  const moonSign = chart.planets.find((p) => p.id === 'moon')!.sign;
  const ascSign = chart.ascendant.sign;
  const y0 = now.getUTCFullYear();
  const years = Array.from({ length: ctx.draft.years }, (_, i) => y0 + i);
  doc.chapter({
    numeral: h.numeral, kicker: 'Part three · the years ahead', title: `${ctx.draft.years === 10 ? 'Ten' : 'Five'} years, one by one`, art: await ctx.art.scene('rings'),
    intro: `A year-by-year guide from ${y0} to ${y0 + years.length - 1}: which planetary period you are in, where the two great slow planets are moving, and which months look supportive or demanding. Come back to it each birthday.`,
  });

  lesson(doc, 'How a year is read');
  prose(doc, [
    'Two clocks run at once. The dasha clock, set at birth, says which planet\'s promises come forward: the "what". The transits (gochara), the planets moving through the sky now, say when they are triggered: the "when".',
    'Jupiter and Saturn matter most because they move slowly: about a year in each sign for Jupiter, two and a half for Saturn. The classical texts count their effect from your Moon sign. Jupiter does well in the 2nd, 5th, 7th, 9th and 11th from it, Saturn in the 3rd, 6th and 11th.',
    'The strip of months comes from this book\'s weekly score, which combines the dasha running with the transits, measured against your own chart\'s average. Read it as emphasis, not as a verdict.',
  ]);
  sources(doc, ctx, [['Phaladeepika', 'chapter 26, on gochara (the results of transits counted from the Moon)'], [BPHS, 'on the Vimshottari dasha and the effects of antardashas']]);

  for (const Y of years) {
    const from = new Date(Date.UTC(Y, 0, 1));
    const to = new Date(Date.UTC(Y + 1, 0, 1));
    // the periods running
    const mahas = dashas.filter((d) => d.start < to && d.end > from);
    const antars = mahas.flatMap((m) => (m.children ?? []).filter((k) => k.start < to && k.end > from));
    const turns = Y - birth.getUTCFullYear();
    const months = t ? Array.from({ length: 12 }, (_, mi) => {
      const pts = t.series.filter((p) => p.date.getTime() >= Date.UTC(Y, mi, 1) && p.date.getTime() < Date.UTC(Y, mi + 1, 1));
      return pts.length ? Math.round(pts.reduce((s, p) => s + p.combined, 0) / pts.length) : null;
    }) : [];
    doc.picturePage();
    doc.setRunning(`The years ahead · ${Y}`);
    doc.toc.push({ level: 2, title: String(Y), page: doc.page });
    yearHead(doc, ctx.art.sky, {
      title: String(Y), kicker: turns > 0 ? `The year you turn ${turns}` : 'Your year', lord: mahas.length ? fromTiming(mahas[0].lord) : 'sun',
      subs: antars.map((k) => fromTiming(k.lord)), months: MON.map((label, i) => ({ label, v: months[i] ?? null })),
    });
    const known = months.filter((v): v is number => v !== null);
    const avg = known.length ? Math.round(known.reduce((s, v) => s + v, 0) / known.length) : 0;
    doc.para([
      mahas.length > 1 ? `This year the ${name(mahas[0].lord)} mahadasha hands over to ${name(mahas[1].lord)} in ${monthYear(mahas[1].start)}: a change of chapter. ${name(mahas[1].lord)} brings ${DASHA_FLAVOR[fromTiming(mahas[1].lord)]}.`
        : mahas.length ? `The whole year sits inside your ${name(mahas[0].lord)} mahadasha, which runs until ${monthYear(mahas[0].end)}.` : '',
      known.length ? `Overall it reads as ${toneWord(avg).toLowerCase()} (${avg > 0 ? '+' : ''}${avg}). The most supportive month looks like ${MONTH[months.indexOf(Math.max(...known))]}; the one asking most care, ${MONTH[months.indexOf(Math.min(...known))]}.` : '',
    ].filter(Boolean).join(' '), { font: F.serif, size: 13, leading: 1.42, color: C.ink, after: 8 });
    if (antars.length) {
      doc.bullets(antars.map((k) => {
        const mp = k.path?.[0] ?? mahas[0].lord;
        return `${name(mp)} and ${name(k.lord)}, ${shortDate(k.start < from ? from : k.start)} to ${shortDate(k.end > to ? new Date(to.getTime() - 864e5) : k.end)}: ${toneWord(k.score).toLowerCase()} (${k.score > 0 ? '+' : ''}${k.score}). ${k.themes.slice(0, 2).map((th) => `${ordinal(th.house)} house: ${th.topic}`).join('; ')}.`;
      }));
    }

    const wins = (t?.windows ?? []).filter((w) => w.start < to && w.end > from);
    const retro = (t?.retrogrades ?? []).filter((r) => r.stationRetrograde < to && r.stationDirect && r.stationDirect > from && ['Mercury', 'Venus', 'Mars'].includes(r.planet));
    if (eph) {
      // where Jupiter and Saturn stand, stretch by stretch
      const slow = (['Jupiter', 'Saturn'] as const).map((p) => {
        const moves = (t?.ingresses ?? []).filter((i) => i.planet === p && i.date >= from && i.date < to);
        const cuts = [{ at: from, sign: signOf(eph.positions(from)[p].longitude) }, ...moves.map((mv) => ({ at: mv.date, sign: mv.toSign + 1 }))]; // the timing package counts signs from 0
        return { p, spans: cuts.map((c, i) => {
          const hm = houseFrom(moonSign, c.sign);
          return { sign: c.sign, hm, from: c.at, to: cuts[i + 1]?.at ?? to, score: GOOD_FROM_MOON[p].includes(hm) ? 25 : HARD_FROM_MOON[p].includes(hm) ? -15 : 0 };
        }) };
      });
      doc.h3('The year in the sky', { keep: 190, size: 18 });
      doc.y += yearLanes(doc, {
        from: from.getTime(), to: to.getTime(),
        slow: slow.map(({ p, spans }) => ({ id: fromTiming(p), spans: spans.map((s) => ({ ...s, from: s.from.getTime(), to: s.to.getTime() })) })),
        retro: retro.map((r) => ({ id: fromTiming(r.planet), from: r.stationRetrograde.getTime(), to: r.stationDirect!.getTime() })),
        windows: wins.map((w) => ({ from: w.start.getTime(), to: w.end.getTime(), good: w.tone === 'favourable' })),
      }, MARGIN.left, doc.y + 2, CONTENT_W) + 8;
      // each sign once, however often a planet comes back to it
      const about = ({ p, spans }: (typeof slow)[number]) => {
        const text = p === 'Jupiter' ? JUPITER_FROM_MOON : SATURN_FROM_MOON;
        [...new Set(spans.map((s) => s.sign))].forEach((sign) => {
          const here = spans.filter((s) => s.sign === sign);
          const hl = houseFrom(ascSign, sign);
          doc.label(`${p} in ${signInfo(sign).name}`);
          doc.para(here.length === 1 && here[0].from === from && here[0].to === to ? 'All year' : here.map((s) => `${dayMonth(s.from)} to ${dayMonth(s.to === to ? new Date(to.getTime() - 864e5) : s.to)}`).join(', '), { size: 8.2, color: C.muted, leading: 1.4, after: 1 });
          doc.para(`Your ${ordinal(hl)} house: ${HOUSE_TOPICS[hl]}. From your Moon it is the ${ordinal(here[0].hm)}, ${text[here[0].hm]}`, { size: 8.8, leading: 1.46, after: 8 });
        });
      };
      doc.pair(24, () => about(slow[0]), () => about(slow[1]));
      if (retro.length) doc.para('Retrograde stretches are good times to review, repair and finish rather than launch.', { size: 8.4, color: C.muted, after: 8 });
    }
    if (wins.length && doc.room > 96 + wins.length * 19) {
      doc.table(
        [{ header: 'Windows worth marking', width: 0.33, font: F.sansBold }, { header: 'Feel', width: 0.17 }, { header: 'Main drivers', width: 0.5 }],
        wins.slice(0, 6).map((w) => [
          `${shortDate(w.start)} to ${shortDate(w.end)}`,
          { text: w.tone === 'favourable' ? 'Supportive' : 'Demanding', dot: w.tone === 'favourable' ? C.good : C.bad },
          w.drivers.slice(0, 2).join('; '),
        ]),
        { size: 8.4 },
      );
    }

    astrologerNote(doc, ctx, `year:${Y}`);
    if (ctx.draft.notesPages) writeHere(doc, `Looking back on ${Y}`);
  }
  astrologerNote(doc, ctx, 'chapter:forecast');
}
