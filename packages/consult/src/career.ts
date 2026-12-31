/**
 * Career match: which kinds of work suit a chart.
 *
 * The classical chapters on livelihood (Phaladeepika 5, Brihat Jataka 10) name
 * a graha as the source of a person's work: the graha in the 10th from the
 * lagna or the Moon, and the lord of the navamsa held by the lord of the 10th
 * from the lagna, the Moon or the Sun. Two later readings are added: the
 * Jaimini Amatyakaraka and the Dasamsa (D10). Each of these points to one of
 * the seven grahas; the pointers are added up and the grahas ranked.
 *
 * The weights are this app's own, not from any text, and the modern job titles
 * are a present-day reading of the classical occupations.
 */
import { SIGN_LORDS, addSigns, vargaSign, type Chart, type GrahaId, type SignNumber } from '@vedic/engine';
import { charaKarakas, inputFromChart } from '@vedic/jaimini';

export type CareerPlanet = 'sun' | 'moon' | 'mars' | 'mercury' | 'jupiter' | 'venus' | 'saturn';

export const CAREER_PLANETS: CareerPlanet[] = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn'];

export interface CareerField {
  /** The family of work, e.g. "Leading and public service" */
  title: string;
  /** What this kind of work gives the person */
  thrives: string;
  /** Present-day jobs */
  jobs: string[];
  /** What the livelihood chapters list for this graha, in our words */
  classical: string;
}

export const CAREER_FIELDS: Record<CareerPlanet, CareerField> = {
  sun: {
    title: 'Leading and public service',
    thrives: 'You do well where you carry responsibility in your own name and people can see the result.',
    jobs: ['Government and civil service', 'Management and leadership', 'Medicine and pharmacy', 'Policy and politics', 'Gold, energy and forestry'],
    classical: 'service under a ruler, medicines, wool, metal work, fruit trees and the reciting of mantras',
  },
  moon: {
    title: 'Caring, food and the public',
    thrives: 'You do well where you look after people, meet the public and can sense what they need.',
    jobs: ['Nursing and care work', 'Food, catering and hospitality', 'Farming and dairy', 'Shipping, water and travel', 'Clothing and retail'],
    classical: 'farming and cattle, pearls and other things from water, cloth, pilgrimage and serving women',
  },
  mars: {
    title: 'Building, engineering and protecting',
    thrives: 'You do well with hands-on problems, some risk and a clear target.',
    jobs: ['Engineering and manufacturing', 'Surgery and emergency work', 'Defence, police and fire service', 'Construction and property', 'Sport, fitness and cooking'],
    classical: 'metals and gold, arms and soldiering, work with fire and cooking, land and daring ventures',
  },
  mercury: {
    title: 'Words, numbers and trade',
    thrives: 'You do well where you learn fast, explain things and handle detail.',
    jobs: ['Software and data', 'Writing, media and editing', 'Accounting and finance', 'Sales and commerce', 'Design, teaching and astrology'],
    classical: 'poetry, writing and clerical work, study of scripture, astrology and priestly duties',
  },
  jupiter: {
    title: 'Teaching, advising and law',
    thrives: 'You do well where people trust your judgment and you help them grow.',
    jobs: ['Teaching and research', 'Law and the courts', 'Consulting and coaching', 'Banking and investment advice', 'Charities and religious work'],
    classical: 'work among scholars and temples, the favour of rulers, scripture and religious instruction',
  },
  venus: {
    title: 'Art, beauty and enjoyment',
    thrives: 'You do well where taste matters and you make things pleasant for others.',
    jobs: ['Design, fashion and beauty', 'Music, film and performance', 'Hotels, events and luxury goods', 'Jewellery and interiors', 'Vehicles and partnerships'],
    classical: 'music, song and dance, silver, perfumes, ornaments, silk, dairy, cattle and serving women',
  },
  saturn: {
    title: 'Systems, craft and endurance',
    thrives: 'You do well with patient work that others give up on, and you gain ground with time.',
    jobs: ['Operations and logistics', 'Mining, oil and heavy industry', 'Skilled trades, wood and stone', 'Administration and public works', 'Social work and elder care'],
    classical: 'hard labour, carrying loads, roots and fruits, wood work, sculpture and service to others',
  },
};

/** How the sign on the 10th house likes to work. */
export const WORK_STYLE: string[] = [
  'Start things, move fast and compete.', 'Build steadily and make things that last.', 'Talk, connect and juggle several tasks.',
  'Look after a team and the people you serve.', 'Lead from the front and take pride in the work.', 'Sort out details, improve and be useful.',
  'Work with others, negotiate and keep things fair.', 'Dig deep, research and handle what is hidden.', 'Teach, explore and aim at a bigger purpose.',
  'Plan long, take charge and climb step by step.', 'Work in groups, try new methods and serve a cause.', 'Imagine, heal and work with feeling.',
];

export interface CareerReason {
  text: string;
  /** Where the rule comes from */
  source: string;
  weight: number;
}

export interface CareerMatch {
  planet: CareerPlanet;
  score: number;
  /** Score against the best match, 0–100 */
  share: number;
  reasons: CareerReason[];
}

export interface CareerReading {
  /** All seven grahas, best first; a graha nothing points to has score 0 */
  ranked: CareerMatch[];
  /** The grahas worth reading: up to three with any pointer */
  best: CareerMatch[];
  tenthSign: SignNumber;
  tenthLord: CareerPlanet;
  workStyle: string;
  /** Rahu or Ketu in the 10th from the lagna: no livelihood verse covers them */
  nodes: string[];
}

const NAMES: Record<GrahaId, string> = {
  sun: 'Sun', moon: 'Moon', mars: 'Mars', mercury: 'Mercury', jupiter: 'Jupiter', venus: 'Venus', saturn: 'Saturn', rahu: 'Rahu', ketu: 'Ketu',
};
const SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];

const PD_OCCUPANT = 'Phaladeepika 5.1; Brihat Jataka 10';
const PD_NAVAMSA = 'Phaladeepika 5.1–8; Brihat Jataka 10';

const isCareerPlanet = (g: GrahaId): g is CareerPlanet => g !== 'rahu' && g !== 'ketu';
const lordOf = (sign: number) => SIGN_LORDS[sign - 1] as CareerPlanet;

export function careerMatch(chart: Chart): CareerReading {
  const reasons = new Map<CareerPlanet, CareerReason[]>(CAREER_PLANETS.map((p) => [p, []]));
  const add = (p: CareerPlanet, weight: number, source: string, text: string) => reasons.get(p)!.push({ text, source, weight });

  const lagna = chart.ascendant.sign;
  const tenthSign = addSigns(lagna, 9);
  const tenthLord = lordOf(tenthSign);
  const signOfPlanet = (g: GrahaId) => chart.planets[g].sign;
  const inSign = (s: number) => CAREER_PLANETS.filter((p) => signOfPlanet(p) === s);

  // The navamsa lord of the 10th lord, counted from lagna, Moon and Sun.
  const points: [string, SignNumber, number][] = [
    ['your rising sign', lagna, 5],
    ['your Moon', signOfPlanet('moon'), 3],
    ['your Sun', signOfPlanet('sun'), 2],
  ];
  for (const [from, sign, weight] of points) {
    const lord = lordOf(addSigns(sign, 9));
    const navamsa = vargaSign(chart.planets[lord].longitude, 9);
    const who = lordOf(navamsa);
    add(who, weight, PD_NAVAMSA, `${NAMES[who]} rules the navamsa (${SIGNS[navamsa - 1]}) held by ${NAMES[lord]}, lord of the 10th from ${from}.`);
  }

  // Grahas standing in the 10th from lagna or Moon.
  for (const p of inSign(tenthSign)) add(p, 4, PD_OCCUPANT, `${NAMES[p]} is in your 10th house, the house of work.`);
  for (const p of inSign(addSigns(signOfPlanet('moon'), 9))) add(p, 3, PD_OCCUPANT, `${NAMES[p]} is in the 10th from your Moon.`);

  add(tenthLord, 3, 'the 10th house lord, general Parashari practice', `${NAMES[tenthLord]} rules your 10th house (${SIGNS[tenthSign - 1]}).`);

  const amk = charaKarakas(inputFromChart(chart))[1].planet;
  const amkStandIn = isCareerPlanet(amk) ? amk : lordOf(signOfPlanet(amk));
  add(amkStandIn, 3, 'Jaimini chara karakas (BPHS 32)', isCareerPlanet(amk)
    ? `${NAMES[amk]} is your Amatyakaraka, the planet of career in Jaimini astrology.`
    : `Rahu is your Amatyakaraka (the planet of career in Jaimini astrology), and ${NAMES[amkStandIn]} rules the sign it is in.`);

  const d10 = chart.vargas.D10;
  if (d10) {
    const d10Lagna = d10.ascendant.sign;
    const source = 'the Dasamsa (D10), the chart of work (BPHS 6 and 7)';
    add(lordOf(d10Lagna), 2, source, `${NAMES[lordOf(d10Lagna)]} rules the rising sign of your Dasamsa.`);
    const d10Tenth = addSigns(d10Lagna, 9);
    for (const p of CAREER_PLANETS) {
      if (d10.planets[p]?.sign === d10Tenth) add(p, 2, source, `${NAMES[p]} is in the 10th house of your Dasamsa.`);
    }
  }

  // A strong graha delivers more of what it points to; the classical minimum is a ratio of 1.
  const strength = (p: CareerPlanet) => {
    const ratio = chart.strength?.shadbala.planets[p]?.ratio;
    return ratio === undefined ? 1 : Math.min(1.2, Math.max(0.8, ratio));
  };

  const scored = CAREER_PLANETS.map((planet) => {
    const list = reasons.get(planet)!.sort((a, b) => b.weight - a.weight);
    return { planet, reasons: list, score: list.reduce((n, r) => n + r.weight, 0) * strength(planet) };
  }).sort((a, b) => b.score - a.score);
  const top = scored[0].score;
  const ranked: CareerMatch[] = scored.map((m) => ({ ...m, share: Math.round((m.score / top) * 100) }));

  return {
    ranked,
    best: ranked.filter((m) => m.score > 0).slice(0, 3),
    tenthSign,
    tenthLord,
    workStyle: WORK_STYLE[tenthSign - 1],
    nodes: (['rahu', 'ketu'] as const).filter((n) => signOfPlanet(n) === tenthSign).map((n) => NAMES[n]),
  };
}
