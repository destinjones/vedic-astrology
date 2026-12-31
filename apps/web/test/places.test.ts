import { describe, expect, it } from 'vitest';
import { createEngine } from '@vedic/engine';
import { kmBetween, planetLine, reasons, scorePlace, skyFrame, spreadOut, type Longitudes } from '../src/lib/places';

// every planet well away from the angles used below
const base: Longitudes = { sun: 40, moon: 70, mars: 130, mercury: 45, jupiter: 0.5, venus: 100, saturn: 220, rahu: 310, ketu: 130 };

describe('best places to live', () => {
  it('raises the scores where Jupiter rises, and says why', () => {
    const on = scorePlace(base, { ascendant: 1, midheaven: 280 });
    const off = scorePlace(base, { ascendant: 15, midheaven: 280 });
    expect(on.risingSign).toBe(off.risingSign);
    expect(on.overall).toBeGreaterThan(off.overall);
    expect(reasons(on, 'overall').good[0]).toEqual(expect.objectContaining({ planet: 'jupiter', text: expect.stringContaining('Jupiter is on your rising point') }));
  });

  it('keeps every score between 0 and 100', () => {
    for (let asc = 0; asc < 360; asc += 7) {
      const s = scorePlace(base, { ascendant: asc, midheaven: (asc + 270) % 360 });
      for (const v of [...Object.values(s.scores), s.overall]) expect(v >= 0 && v <= 100).toBe(true);
    }
  });

  it('matches the engine’s own chart when the place is the birth place', async () => {
    const engine = await createEngine();
    const place = { latitude: 28.6139, longitude: 77.209, timezone: 'Asia/Kolkata' };
    const chart = engine.computeChart({ date: '1990-08-15', time: '06:30', place }, { strength: false, dashaLevels: 1 });
    const angles = engine.anglesAt(chart.meta.jdUt, place.latitude, place.longitude, chart.meta.ayanamsa);
    expect(angles.ascendant).toBeCloseTo(chart.ascendant.longitude, 3);
    expect(angles.midheaven).toBeCloseTo(chart.midheaven.longitude, 3);
  });

  it('draws each planet line where the engine puts that planet on the angle', async () => {
    const engine = await createEngine();
    const chart = engine.computeChart({ date: '1985-02-03', time: '21:10', place: { latitude: 40.7, longitude: -74, timezone: 'America/New_York' } }, { strength: false, dashaLevels: 1 });
    const { jdUt, ayanamsa, ayanamsaValue } = chart.meta;
    const sky = skyFrame(jdUt, engine.anglesAt(jdUt, 0, 0, ayanamsa).midheaven, ayanamsaValue);
    // the ecliptic point itself: a planet's line ignores its small distance off the ecliptic, as the scores do
    const jupiter = chart.planets.jupiter.longitude;
    const turn = { asc: 0, dsc: 180, mc: 0, ic: 180 };
    for (const kind of ['asc', 'dsc', 'mc', 'ic'] as const) {
      for (const p of planetLine(sky, jupiter, kind).flat().filter((_, i) => i % 9 === 0)) {
        const a = engine.anglesAt(jdUt, p.latitude, p.longitude, ayanamsa);
        const got = ((kind === 'mc' || kind === 'ic' ? a.midheaven : a.ascendant) + turn[kind]) % 360;
        expect(Math.abs(((got - jupiter + 540) % 360) - 180)).toBeLessThan(0.1);
      }
    }
  });

  it('spreads the list out so one region does not fill it', () => {
    const cities = [{ latitude: 19.07, longitude: 72.87 }, { latitude: 19.2, longitude: 72.97 }, { latitude: 28.61, longitude: 77.2 }];
    expect(kmBetween(cities[0], cities[2])).toBeGreaterThan(1100);
    expect(spreadOut(cities, (c) => c, 500, 5)).toEqual([cities[0], cities[2]]);
  });
});
