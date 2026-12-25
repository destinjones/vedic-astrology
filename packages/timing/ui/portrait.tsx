import { createContext, useContext } from 'react';
import type { Planet } from '../src/types';
import { GLYPH } from './scale';

export type Portrait = (planet: Planet) => string;

/** Pictures of the planets, given by the page around the dashboard. Without them each planet shows as its symbol. */
export const Portraits = createContext<Portrait | undefined>(undefined);

/** A planet's picture. Its name always stands beside it. */
export function PlanetMark({ planet, size = 20 }: { planet: Planet; size?: number }) {
  const portrait = useContext(Portraits);
  return portrait
    ? <img className="vt-orb" src={portrait(planet)} alt="" width={size} height={size} loading="lazy" decoding="async" />
    : <span className="vt-glyph" aria-hidden>{GLYPH[planet]}</span>;
}
