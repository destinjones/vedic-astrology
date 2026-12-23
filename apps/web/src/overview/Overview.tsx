import { useState } from 'react';
import type { Chart, PlanetId } from '../types/chart';
import type { Selection } from '../types/ui';
import { useI18n } from '../i18n';
import { grahaArt, nakshatraArt, rashiArt } from '../data/art';
import { NAKSHATRAS, PLANETS, SIGNS } from '../data/constants';
import { CHAPTER_THEME, HOUSE_AREA, ordinal, PLANET_ROLE, SIGN_TRAITS } from '../lib/plain';
import type { ChapterId } from '../lib/chapters';
import './overview.css';

interface Props {
  chart: Chart;
  /** Opens a placement's full reading on the chart chapter. */
  onRead: (s: Selection) => void;
  onGo: (c: ChapterId) => void;
}

/** Life areas shown as strength bars: the house each one reads from. */
const AREAS: [string, number][] = [['Yourself', 1], ['Money', 2], ['Home', 4], ['Love', 7], ['Luck', 9], ['Career', 10]];

/** The first page of a chart: who you are, in plain words, with everything tappable. */
export function Overview({ chart, onRead, onGo }: Props) {
  const { v } = useI18n();
  const [planet, setPlanet] = useState<PlanetId>('moon');
  const moon = chart.planets.find((p) => p.id === 'moon')!;
  const sun = chart.planets.find((p) => p.id === 'sun')!;
  const picked = chart.planets.find((p) => p.id === planet)!;
  const strength = chart.engineContext?.chart.strength;
  const shad = strength && planet !== 'rahu' && planet !== 'ketu' ? strength.shadbala.planets[planet] : null;

  const trio = [
    { key: 'asc', label: 'Rising sign', sub: 'How you meet the world', sign: chart.ascendant.sign, select: { kind: 'asc' } as Selection },
    { key: 'moon', label: 'Moon sign', sub: 'How you feel inside', sign: moon.sign, select: { kind: 'planet', id: 'moon' } as Selection },
    { key: 'sun', label: 'Sun sign', sub: 'What drives you', sign: sun.sign, select: { kind: 'planet', id: 'sun' } as Selection },
  ];

  // where each house sits among the twelve of this chart: rank 1 is the strongest
  const bars = strength ? AREAS.map(([label, house]) => ({ label, house, rank: strength.bhavaBala[house - 1].rank })) : [];
  const best = bars.length ? bars.reduce((a, b) => (b.rank < a.rank ? b : a)) : null;

  const now = new Date().toISOString();
  const maha = chart.dasha?.find((d) => d.start <= now && now < d.end);
  const antar = maha?.sub?.find((d) => d.start <= now && now < d.end);
  const done = maha ? Math.min(100, Math.max(0, ((Date.now() - Date.parse(maha.start)) / (Date.parse(maha.end) - Date.parse(maha.start))) * 100)) : 0;
  const year = (iso: string) => iso.slice(0, 4);

  return (
    <div className="ov" id="overview">
      <section className="ov-trio" aria-label="Your three main signs">
        {trio.map((c) => (
          <button key={c.key} type="button" className="ov-sign" onClick={() => onRead(c.select)}>
            <img src={rashiArt(c.sign)} alt="" width={132} height={132} />
            <small>{c.label}</small>
            <b>{v.signs[c.sign - 1]}</b>
            <em>{c.sub}</em>
            <span>{SIGN_TRAITS[c.sign - 1]}</span>
          </button>
        ))}
        <button type="button" className="ov-sign ov-star" onClick={() => onRead({ kind: 'nakshatra', num: moon.nakshatra })}>
          <img src={nakshatraArt(moon.nakshatra)} alt="" width={132} height={132} />
          <small>Birth star</small>
          <b>{v.nakshatras[moon.nakshatra - 1]}</b>
          <em>Your Moon's nakshatra</em>
          <span>{NAKSHATRAS[moon.nakshatra - 1].theme.toLowerCase()}</span>
        </button>
      </section>

      <section className="card ov-planets">
        <div className="card-head"><h3>Meet your planets</h3><span className="muted">tap one to see what it does for you</span></div>
        <div className="ov-orbs" role="group" aria-label="Your nine planets">
          {PLANETS.map((p, i) => (
            <button key={p.id} type="button" className="ov-orb" aria-pressed={p.id === planet} onClick={() => setPlanet(p.id)}
              style={{ '--glow': grahaArt(p.id).glow, '--i': i } as React.CSSProperties}>
              <img src={grahaArt(p.id).image} alt="" width={72} height={72} />
              <span>{v.planets[p.id].name}</span>
            </button>
          ))}
        </div>
        <div className="ov-story" aria-live="polite" key={planet}>
          <h4>{PLANET_ROLE[planet].title}: {PLANET_ROLE[planet].about}</h4>
          <p>
            Your {v.planets[planet].name} is in <b>{v.signs[picked.sign - 1]}</b>, so it works in a way that is {SIGN_TRAITS[picked.sign - 1]}.
            It sits in your <b>{ordinal(picked.house)} house</b>, so you feel it most around {HOUSE_AREA[picked.house - 1]}.
            {picked.retrograde && planet !== 'rahu' && planet !== 'ketu' ? ' It was moving backwards when you were born, which turns its energy inward.' : ''}
          </p>
          {shad && (
            <div className="ov-meter">
              <span>Strength</span>
              <meter min={0} max={2} low={1} optimum={2} value={Math.min(2, shad.ratio)} aria-label={`${v.planets[planet].name} strength`} />
              <b>{shad.strong ? 'strong' : 'needs support'}</b>
              <small className="muted">{Math.round(shad.ratio * 100)}% of the classical minimum</small>
            </div>
          )}
          <button type="button" className="btn-ghost" onClick={() => onRead({ kind: 'planet', id: planet })}>Read the full reading →</button>
        </div>
      </section>

      <div className="ov-pair">
        {maha && (
          <section className="card ov-now">
            <div className="card-head"><h3>The chapter you're in</h3><span className="muted">{year(maha.start)} to {year(maha.end)}</span></div>
            <p className="ov-big" style={{ '--glow': grahaArt(maha.lord).glow } as React.CSSProperties}>
              <img src={grahaArt(maha.lord).image} alt="" width={64} height={64} />
              <span>A <b>{v.planets[maha.lord].name}</b> chapter: {CHAPTER_THEME[maha.lord]}.</span>
            </p>
            <div className="ov-progress" role="progressbar" aria-label="How far through this chapter you are" aria-valuenow={Math.round(done)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${done}%` }} /></div>
            {antar && <p className="muted">Right now, inside it: a {v.planets[antar.lord].name} sub-chapter about {CHAPTER_THEME[antar.lord]}, until {year(antar.end)}.</p>}
            <button type="button" className="btn-ghost" onClick={() => onGo('timing')}>See your good and hard times →</button>
          </section>
        )}
        {best && (
          <section className="card ov-areas">
            <div className="card-head"><h3>Where life flows</h3><span className="muted">compared within your own chart</span></div>
            {bars.map((b) => (
              <button key={b.label} type="button" className="ov-bar" onClick={() => onRead({ kind: 'house', num: b.house })}
                title={`${ordinal(b.rank)} strongest of your twelve houses. Tap to read about the ${ordinal(b.house)} house.`}>
                <span>{b.label}</span>
                <i><i style={{ width: `${((13 - b.rank) / 12) * 100}%` }} /></i>
                <small>#{b.rank} of 12</small>
              </button>
            ))}
            <p className="muted">Of these six, <b>{best.label.toLowerCase()}</b> has the strongest house behind it.</p>
          </section>
        )}
      </div>

      <section className="ov-next" aria-label="Where to go next">
        <button type="button" onClick={() => onGo('play')}><b>Play with your sky</b><span>Quiz yourself, move your birth time, fly through 3D planets</span></button>
        <button type="button" onClick={() => onGo('timing')}><b>See your timeline</b><span>Good years, hard years and every retrograde</span></button>
        <button type="button" onClick={() => onRead({ kind: 'asc' })}><b>Explore the chart</b><span>All {SIGNS.length} houses and 16 divisional charts</span></button>
      </section>
    </div>
  );
}
