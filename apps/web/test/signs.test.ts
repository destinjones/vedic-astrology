import { describe, expect, it } from 'vitest';
import { computeChart, risingAndMoon } from '../src/engine';
import { FAMOUS_CHARTS } from '../src/data/famousCharts';

describe('rising and Moon signs for lists', () => {
  const people = FAMOUS_CHARTS.slice(0, 6).map((c) => c.input);

  it('are the same as in the full chart', async () => {
    const quick = await Promise.all(people.map((p) => risingAndMoon(p)));
    for (const [i, person] of people.entries()) {
      const chart = await computeChart(person);
      expect(chart.engineContext, 'the ephemeris should load, not the preview calculator').toBeDefined();
      expect(quick[i]).toEqual({ rising: chart.ascendant.sign, moon: chart.planets.find((p) => p.id === 'moon')!.sign });
    }
  });

  it('are worked out once per birth', () => {
    expect(risingAndMoon({ ...people[0], name: 'Someone else' })).toBe(risingAndMoon(people[0]));
    expect(risingAndMoon({ ...people[0], time: '03:00' })).not.toBe(risingAndMoon(people[0]));
  });
});
