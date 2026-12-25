import { Fragment, type ReactNode } from 'react';
import { planets, signs } from '../../../../assets/symbols.json';
import type { PlanetId } from '../types/chart';
import type { Step } from '../data/symbols';

const draw = (steps: Step[]): ReactNode[] => steps.map((s, i) => {
  if (s[0] === 'm') return <Fragment key={i}>{draw(s[1])}<g transform="matrix(-1 0 0 1 100 0)">{draw(s[1])}</g></Fragment>;
  if (s[0] === 'f') return <path key={i} d={s[1]} fill="currentColor" stroke="none" />;
  if (s[0] === 's') return <path key={i} d={s[1]} strokeWidth={typeof s[2] === 'number' ? s[2] : (s[2][0] + s[2][1]) / 2} />;
  return null;
});

type Which = { sign: number; planet?: undefined } | { planet: PlanetId; sign?: undefined };

/** The strokes of a sign (1-12) or a planet in a 100 x 100 box, for use inside a drawing. They take the text colour. */
export function GlyphPaths({ sign, planet }: Which) {
  const steps = sign ? signs[sign - 1] : planets[planet!];
  return <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">{draw(steps as unknown as Step[])}</g>;
}

/** A sign or planet symbol set in a line of text: as tall as the letters, in their colour. */
export function Glyph(props: Which) {
  return <svg className="glyph" viewBox="0 0 100 100" aria-hidden><GlyphPaths {...props} /></svg>;
}
