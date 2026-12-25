import type { BirthInput, Chart } from '../types/chart';
import { fromEngine } from './adapter';
import { mockChart } from './mock';

/**
 * Single seam between the UI and @vedic/engine.
 * The engine (Swiss Ephemeris WASM) is loaded lazily on first use; if it
 * fails to load, the UI falls back to the approximate preview calculator.
 */
let enginePromise: Promise<import('@vedic/engine').Engine> | null = null;

async function loadEngine() {
  if (!enginePromise) {
    enginePromise = import('@vedic/engine').then((m) => m.createEngine());
    enginePromise.catch(() => { enginePromise = null; });
  }
  return enginePromise;
}

export async function computeChart(input: BirthInput): Promise<Chart> {
  try {
    const engine = await loadEngine();
    const c = engine.computeChart(
      {
        date: input.date,
        time: input.time,
        name: input.name,
        place: { name: input.place, latitude: input.latitude, longitude: input.longitude, timezone: input.timezone || undefined },
        utcOffsetMinutes: input.utcOffsetMinutes,
        calendar: input.calendar,
      },
      { ayanamsa: input.ayanamsa, dashaLevels: 3 },
    );
    return { ...fromEngine(input, c), engineContext: { engine, chart: c } };
  } catch (err) {
    console.error('Engine unavailable, using preview calculator', err);
    return mockChart(input);
  }
}

/** Signs are numbered 1 (Aries) to 12 (Pisces). */
export interface Signs { rising: number; moon: number }

const signsOf = new Map<string, Promise<Signs | null>>();
let lastInLine: Promise<unknown> = Promise.resolve();

/**
 * Only the rising sign and the Moon's sign: enough to show a person in a list, and far quicker than
 * the whole chart. Answers are remembered, and worked out one at a time with a pause in between, so
 * a long list never holds the page up.
 */
export function risingAndMoon(input: BirthInput): Promise<Signs | null> {
  const key = JSON.stringify([input.date, input.time, input.latitude, input.longitude, input.timezone, input.utcOffsetMinutes, input.calendar, input.ayanamsa]);
  const known = signsOf.get(key);
  if (known) return known;
  const signs = lastInLine.then(() => readSigns(input));
  lastInLine = signs.then(() => new Promise((next) => { setTimeout(next); }));
  signsOf.set(key, signs);
  return signs;
}

async function readSigns(input: BirthInput): Promise<Signs | null> {
  try {
    const engine = await loadEngine();
    const c = engine.computeChart(
      {
        date: input.date,
        time: input.time,
        place: { latitude: input.latitude, longitude: input.longitude, timezone: input.timezone || undefined },
        utcOffsetMinutes: input.utcOffsetMinutes,
        calendar: input.calendar,
      },
      { ayanamsa: input.ayanamsa, dashaLevels: 1, strength: false, vargas: ['D1'] },
    );
    return { rising: c.ascendant.sign, moon: c.planets.moon.sign };
  } catch {
    return null;
  }
}

export async function searchPlaces(query: string, signal?: AbortSignal) {
  const { geocode } = await import('@vedic/engine');
  return geocode(query, { limit: 6, signal });
}
