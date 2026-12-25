import { useId } from 'react';
import type { PlanetId } from '../types/chart';
import { grahaArt, nakshatraArt, rashiArt, sceneArt, type SceneName } from '../data/art';
import { PLANETS } from '../data/constants';

/** A small round portrait of a planet, set in gold. Its name always stands beside it, so it needs no words of its own. */
export function Orb({ id, size = 22 }: { id: PlanetId; size?: number }) {
  return <img className="orb" src={grahaArt(id).orb} alt="" width={size} height={size} loading="lazy" decoding="async" />;
}

/** The portrait of a planet given by its English name, which is how the reading packages write it. */
export function NamedOrb({ name, size }: { name: string; size?: number }) {
  const id = PLANETS.find((p) => p.name === name)?.id;
  return id ? <Orb id={id} size={size} /> : null;
}

/** The gold medallion of a sign or a birth star. */
export function Medal({ sign, star, size = 34 }: { sign?: number; star?: number; size?: number }) {
  return <img className="medal" src={sign ? rashiArt(sign, size <= 80) : nakshatraArt(star!, size <= 80)} alt="" width={size} height={size} loading="lazy" decoding="async" />;
}

/** A painted picture behind the head of a card, fading into it. */
export function CardScene({ name, planet, wide }: { name?: SceneName; planet?: PlanetId; /** on a card as wide as the page */ wide?: boolean }) {
  const [full, small] = planet ? [grahaArt(planet).banner, grahaArt(planet).bannerSmall] : [sceneArt(name!), sceneArt(name!, true)];
  return (
    <img className={`card-scene${wide ? ' is-wide' : ''}${planet ? ' is-planet' : ''}`} src={full} srcSet={`${small} 800w, ${full} 1600w`} sizes={`(max-width: 760px) 100vw, ${wide ? 1320 : 660}px`}
      alt="" loading="lazy" decoding="async" />
  );
}

/** The Moon as it is lit, by its distance from the Sun: 0 is new, 180 full. The right side lights up first. */
export function MoonPhase({ angle, size = 92 }: { angle: number; size?: number }) {
  const id = useId();
  const a = ((angle % 360) + 360) % 360;
  const rx = Math.abs(Math.cos((a * Math.PI) / 180)) * 50;
  const waxing = a < 180;
  const crescent = a < 90 || a > 270;
  // the dark part: along the unlit edge, then back along the line between light and dark
  const dark = `M50 -2 A52 52 0 0 ${waxing ? 0 : 1} 50 102 A${rx} 52 0 0 ${waxing === crescent ? 0 : 1} 50 -2`;
  return (
    <svg className="moon-phase" viewBox="0 0 100 100" width={size} height={size} aria-hidden>
      <defs><filter id={id} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.6" /></filter></defs>
      <image href={grahaArt('moon').orb} width={100} height={100} />
      <g style={{ clipPath: 'circle(50px at 50px 50px)' }}><path d={dark} fill="#070620" fillOpacity={0.88} filter={`url(#${id})`} /></g>
      <circle cx={50} cy={50} r={49.4} fill="none" stroke="#aab4e0" strokeOpacity={0.4} strokeWidth={0.8} />
    </svg>
  );
}
