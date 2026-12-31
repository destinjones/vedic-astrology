import { beforeAll, describe, expect, it } from 'vitest';
import { createEngine, type Chart, type Engine } from '@vedic/engine';
import { CAREER_FIELDS, CAREER_PLANETS, WORK_STYLE, careerMatch } from '../src';

let engine: Engine;
let chart: Chart;
const DELHI = { name: 'New Delhi', latitude: 28.6139, longitude: 77.209, timezone: 'Asia/Kolkata' };
const at = (date: string, time: string) => engine.computeChart({ date, time, place: DELHI, name: 'Sample' });

beforeAll(async () => {
  engine = await createEngine();
  chart = at('1990-08-15', '06:30');
});

/** The same chart with every graha moved out of the way, then placed by hand (whole-sign, lagna Aries). */
function placed(longitudes: Partial<Record<keyof Chart['planets'], number>>): Chart {
  const c = structuredClone(chart);
  c.ascendant.sign = 1;
  for (const [g, lon] of Object.entries(longitudes)) {
    const p = c.planets[g as keyof Chart['planets']]!;
    p.longitude = lon;
    p.sign = (Math.floor(lon / 30) + 1) as typeof p.sign;
  }
  return c;
}

describe('career match', () => {
  it('ranks all seven grahas, best first, and names up to three', () => {
    const r = careerMatch(chart);
    expect(r.ranked.map((m) => m.planet).sort()).toEqual([...CAREER_PLANETS].sort());
    expect(r.ranked[0].share).toBe(100);
    expect(r.ranked.map((m) => m.score)).toEqual([...r.ranked.map((m) => m.score)].sort((a, b) => b - a));
    expect(r.best.length).toBeGreaterThan(0);
    expect(r.best.length).toBeLessThanOrEqual(3);
    for (const m of r.best) expect(m.reasons.length).toBeGreaterThan(0);
    expect(r.workStyle).toBe(WORK_STYLE[r.tenthSign - 1]);
  });

  it('follows the livelihood rule: the navamsa lord of the 10th lord', () => {
    // Aries rising: Saturn rules the 10th (Capricorn). At 0° Aries Saturn is in the Aries navamsa, ruled by Mars.
    const r = careerMatch(placed({ saturn: 0.5 }));
    expect(r.tenthLord).toBe('saturn');
    const mars = r.ranked.find((m) => m.planet === 'mars')!;
    expect(mars.reasons.map((x) => x.text)).toContain('Mars rules the navamsa (Aries) held by Saturn, lord of the 10th from your rising sign.');
  });

  it('counts a graha in the 10th house, and notes a node there without scoring it', () => {
    const r = careerMatch(placed({ venus: 275, rahu: 280, ketu: 100 }));
    expect(r.ranked.find((m) => m.planet === 'venus')!.reasons.map((x) => x.text)).toContain('Venus is in your 10th house, the house of work.');
    expect(r.nodes).toEqual(['Rahu']);
  });

  it('always has an answer, whatever the birth', () => {
    for (let month = 1; month <= 12; month++) {
      const r = careerMatch(at(`19${60 + month}-${String(month).padStart(2, '0')}-11`, `${String((month * 5) % 24).padStart(2, '0')}:20`));
      expect(r.best[0].score).toBeGreaterThan(0);
      expect(r.best[0].reasons.every((x) => x.source)).toBe(true);
    }
  });

  it('has a field of work for every graha', () => {
    for (const p of CAREER_PLANETS) expect(CAREER_FIELDS[p].jobs.length).toBeGreaterThan(2);
  });
});
