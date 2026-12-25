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

/** Only the rising sign and the Moon's sign (1–12): enough to draw a chart in a list, and far quicker than all of it. */
export async function risingAndMoon(input: BirthInput): Promise<{ rising: number; moon: number } | null> {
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
