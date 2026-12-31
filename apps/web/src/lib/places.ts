/**
 * Best places to live: the birth chart moved to other cities.
 *
 * The birth instant stays the same, so every planet keeps its sidereal degree.
 * What moves is the horizon: the rising degree and the midheaven, and with them
 * the whole-sign house each planet falls in. A city is scored from two things:
 * planets close to one of the four angles there, and which houses the planets
 * and house lords land in.
 *
 * Relocation charts and angle lines are a mostly modern technique, and the
 * weights below are this app's own judgement, not a classical rule.
 */
import { angularDistance, dignityOf, signLord, signOf, type GrahaId } from '@vedic/engine';

export type Goal = 'career' | 'love' | 'money' | 'health' | 'peace';
export const GOALS: Goal[] = ['career', 'love', 'money', 'health', 'peace'];
export const GOAL_LABEL: Record<Goal, string> = { career: 'Career', love: 'Love', money: 'Money', health: 'Health', peace: 'Peace of mind' };

export type Longitudes = Record<GrahaId, number>;
export interface Angles { ascendant: number; midheaven: number }

export interface Factor {
  /** Signed weight for each goal; positive helps */
  weight: Record<Goal, number>;
  text: string;
  planet: GrahaId;
}
export interface PlaceScore {
  risingSign: number;
  /** 0 to 100; 50 is neutral */
  scores: Record<Goal, number>;
  overall: number;
  factors: Factor[];
}

/** A planet counts as on an angle within this many degrees, more the closer it is. */
export const ANGLE_ORB = 8;
const ANGLE_STRENGTH = 2.5;

const NAME: Record<GrahaId, string> = { sun: 'Sun', moon: 'Moon', mars: 'Mars', mercury: 'Mercury', jupiter: 'Jupiter', venus: 'Venus', saturn: 'Saturn', rahu: 'Rahu', ketu: 'Ketu' };
const PLANET_IDS = Object.keys(NAME) as GrahaId[];
const BENEFIC: GrahaId[] = ['jupiter', 'venus', 'mercury', 'moon'];

type Row = Record<Goal, number>;
const row = (career: number, love: number, money: number, health: number, peace: number): Row => ({ career, love, money, health, peace });

/** What each planet brings when it sits on an angle, and the words for it. */
const ON_ANGLE: Record<GrahaId, { effect: Row; text: string }> = {
  jupiter: { effect: row(1, 0.8, 1, 0.8, 0.8), text: 'growth, support and good fortune' },
  venus: { effect: row(0.5, 1, 0.8, 0.5, 0.8), text: 'warmth, affection and comfort' },
  moon: { effect: row(0.3, 0.7, 0.3, 0.3, 0.7), text: 'belonging and an emotional, public life' },
  mercury: { effect: row(0.7, 0.3, 0.7, 0.2, 0.2), text: 'trade, study and easy talk' },
  sun: { effect: row(1, -0.2, 0.4, 0.3, -0.2), text: 'visibility, authority and drive' },
  mars: { effect: row(0.3, -0.6, -0.2, -0.6, -0.8), text: 'energy, with friction and haste' },
  saturn: { effect: row(0.1, -0.8, -0.3, -0.7, -0.8), text: 'hard work, delay and heaviness' },
  rahu: { effect: row(0.5, -0.4, 0.4, -0.5, -0.8), text: 'big ambition and restlessness' },
  ketu: { effect: row(-0.6, -0.6, -0.5, -0.3, 0.2), text: 'detachment and turning inward' },
};

/** How much each angle matters to each goal. */
const ANGLES: { key: 'asc' | 'mc' | 'dsc' | 'ic'; name: string; weight: Row }[] = [
  { key: 'asc', name: 'rising point', weight: row(0.6, 0.6, 0.7, 1, 0.7) },
  { key: 'mc', name: 'midheaven (career point)', weight: row(1, 0.3, 0.8, 0.3, 0.3) },
  { key: 'dsc', name: 'setting point (partners)', weight: row(0.3, 1, 0.4, 0.3, 0.4) },
  { key: 'ic', name: 'lowest point (home)', weight: row(0.3, 0.4, 0.4, 0.4, 1) },
];

/** The houses read for each goal, with their share. */
const HOUSES: Record<Goal, Record<number, number>> = {
  career: { 10: 1, 6: 0.4, 1: 0.3 },
  love: { 7: 1, 5: 0.6 },
  money: { 2: 1, 11: 1 },
  health: { 1: 1, 6: 0.5, 8: 0.4 },
  peace: { 4: 1, 12: 0.5, 9: 0.4 },
};
const HOUSE_THEME: Record<number, string> = {
  1: 'the self and body', 2: 'savings', 4: 'home and calm', 5: 'romance', 6: 'daily work and illness', 7: 'partnership',
  8: 'upheaval', 9: 'luck and meaning', 10: 'career', 11: 'income and gains', 12: 'rest and retreat',
};
/** The house whose lord speaks for each goal. */
const LORD_OF: Record<Goal, number> = { career: 10, love: 7, money: 11, health: 1, peace: 4 };

const ordinal = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;
const zero = (): Row => row(0, 0, 0, 0, 0);
const houseFromSign = (rising: number, sign: number) => ((sign - rising + 12) % 12) + 1;

/** How a planet does in a house: kind planets help, harsh ones strain, except where tradition lets them work. */
function occupantValue(planet: GrahaId, house: number): number {
  if (house === 11) return BENEFIC.includes(planet) ? 0.9 : 0.6;
  if (BENEFIC.includes(planet)) {
    const v = planet === 'jupiter' ? 1 : planet === 'venus' ? 0.9 : 0.6;
    return house === 8 || house === 12 ? v * 0.3 : house === 6 ? 0 : v;
  }
  if (house === 6) return 0.6;
  if (house === 10 && (planet === 'sun' || planet === 'mars' || planet === 'saturn')) return 0.6;
  return { saturn: -0.9, mars: -0.8, rahu: -0.7, ketu: -0.5, sun: -0.3 }[planet as 'sun'] ?? 0;
}

const PLACEMENT: Record<number, number> = { 1: 1, 4: 1, 5: 1, 7: 1, 9: 1, 10: 1, 2: 0.6, 11: 0.8, 3: 0, 6: -0.8, 8: -1, 12: -0.8 };

export function scorePlace(planets: Longitudes, angles: Angles): PlaceScore {
  const risingSign = signOf(angles.ascendant);
  const factors: Factor[] = [];
  const points = { asc: angles.ascendant, mc: angles.midheaven, dsc: (angles.ascendant + 180) % 360, ic: (angles.midheaven + 180) % 360 };

  for (const id of PLANET_IDS) {
    for (const angle of ANGLES) {
      const orb = angularDistance(planets[id], points[angle.key]);
      if (orb >= ANGLE_ORB) continue;
      const weight = zero();
      for (const g of GOALS) weight[g] = ON_ANGLE[id].effect[g] * angle.weight[g] * ANGLE_STRENGTH * (1 - orb / ANGLE_ORB);
      factors.push({ planet: id, weight, text: `${NAME[id]} is on your ${angle.name} here (${orb.toFixed(1)}° away): ${ON_ANGLE[id].text}.` });
    }
  }

  for (const id of PLANET_IDS) {
    const house = houseFromSign(risingSign, signOf(planets[id]));
    const value = occupantValue(id, house);
    const weight = zero();
    let used = false;
    for (const g of GOALS) {
      const share = HOUSES[g][house];
      if (share && value) { weight[g] = value * share; used = true; }
    }
    if (used) factors.push({ planet: id, weight, text: `${NAME[id]} falls in your ${ordinal(house)} house (${HOUSE_THEME[house]}) here, which ${value > 0 ? 'helps it' : 'strains it'}.` });
  }

  for (const g of GOALS) {
    const ruled = LORD_OF[g];
    const lord = signLord((((risingSign - 1 + ruled - 1) % 12) + 1) as Parameters<typeof signLord>[0]);
    const house = houseFromSign(risingSign, signOf(planets[lord]));
    const dignity = dignityOf(lord, planets[lord]);
    const strong = dignity === 'exalted' || dignity === 'own' || dignity === 'moolatrikona';
    const value = PLACEMENT[house] + (strong ? 0.3 : dignity === 'debilitated' ? -0.3 : 0);
    if (!value) continue;
    const weight = zero();
    weight[g] = value;
    const note = strong ? ', and it is strong' : dignity === 'debilitated' ? ', and it is weak' : '';
    factors.push({ planet: lord, weight, text: `${NAME[lord]} rules your ${ordinal(ruled)} house here and sits in the ${ordinal(house)}${note}, ${value > 0 ? 'good' : 'hard'} for ${GOAL_LABEL[g].toLowerCase()}.` });
  }

  const scores = zero();
  for (const g of GOALS) scores[g] = Math.round(50 + 50 * Math.tanh(factors.reduce((a, f) => a + f.weight[g], 0) / 4));
  const overall = Math.round(GOALS.reduce((a, g) => a + scores[g], 0) / GOALS.length);
  return { risingSign, scores, overall, factors };
}

export const scoreFor = (s: PlaceScore, goal: Goal | 'overall') => (goal === 'overall' ? s.overall : s.scores[goal]);

/** A score in one word, so nobody has to know what the number means. */
export const verdict = (score: number) => (score >= 68 ? 'Great' : score >= 56 ? 'Good' : score >= 44 ? 'Mixed' : 'Hard');

/** The reasons behind one goal (or the overall score), strongest first. */
export function reasons(score: PlaceScore, goal: Goal | 'overall'): { good: Factor[]; hard: Factor[] } {
  const of = (f: Factor) => (goal === 'overall' ? GOALS.reduce((a, g) => a + f.weight[g], 0) : f.weight[goal]);
  const sorted = score.factors.filter((f) => Math.abs(of(f)) > 0.05).sort((a, b) => Math.abs(of(b)) - Math.abs(of(a)));
  return { good: sorted.filter((f) => of(f) > 0), hard: sorted.filter((f) => of(f) < 0) };
}

interface Point { latitude: number; longitude: number }

export function kmBetween(a: Point, b: Point): number {
  const r = Math.PI / 180;
  const h = Math.sin(((b.latitude - a.latitude) * r) / 2) ** 2
    + Math.cos(a.latitude * r) * Math.cos(b.latitude * r) * Math.sin(((b.longitude - a.longitude) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Keeps items, in order, that are at least `km` from every one already kept. */
export function spreadOut<T>(items: T[], at: (t: T) => Point, km: number, limit: number): T[] {
  const out: T[] = [];
  for (const item of items) {
    if (out.length >= limit) break;
    if (out.every((o) => kmBetween(at(o), at(item)) >= km)) out.push(item);
  }
  return out;
}

/* ---------- planet lines for the map ---------- */

/** Where a planet sits exactly on an angle: rising, setting, overhead (midheaven) or underfoot. */
export type LineKind = 'asc' | 'dsc' | 'mc' | 'ic';
export const LINE_KINDS: LineKind[] = ['asc', 'dsc', 'mc', 'ic'];
export const LINE_LABEL: Record<LineKind, string> = { asc: 'rising', dsc: 'partners', mc: 'career', ic: 'home' };

export interface Sky {
  /** Degrees to add to a sidereal longitude to get the tropical one */
  ayanamsa: number;
  /** Tilt of the ecliptic, degrees */
  obliquity: number;
  /** Sidereal time at Greenwich (right ascension of its meridian), degrees */
  greenwich: number;
}

const RAD = Math.PI / 180;
const wrap180 = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;

/** The frame at the birth instant, from the midheaven at longitude 0. */
export function skyFrame(jdUt: number, greenwichMidheaven: number, ayanamsa: number): Sky {
  const obliquity = 23.4393 - (0.013 * (jdUt - 2451545)) / 36525;
  const mc = (greenwichMidheaven + ayanamsa) * RAD;
  return { ayanamsa, obliquity, greenwich: Math.atan2(Math.sin(mc) * Math.cos(obliquity * RAD), Math.cos(mc)) / RAD };
}

/** Points along one line, split where it crosses the edge of the map. */
export function planetLine(sky: Sky, longitude: number, kind: LineKind): Point[][] {
  const l = (longitude + sky.ayanamsa) * RAD;
  const e = sky.obliquity * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)) / RAD;
  const dec = Math.asin(Math.sin(e) * Math.sin(l));
  const parts: Point[][] = [[]];
  let last: number | null = null;
  for (let latitude = -64; latitude <= 72; latitude += 2) {
    let ramc = ra;
    if (kind === 'ic') ramc = ra + 180;
    else if (kind === 'asc' || kind === 'dsc') {
      const h = Math.acos(Math.max(-1, Math.min(1, -Math.tan(latitude * RAD) * Math.tan(dec)))) / RAD;
      ramc = kind === 'asc' ? ra - h : ra + h;
    }
    const lon = wrap180(ramc - sky.greenwich);
    if (last !== null && Math.abs(lon - last) > 180) parts.push([]);
    parts[parts.length - 1].push({ latitude, longitude: lon });
    last = lon;
  }
  return parts;
}
