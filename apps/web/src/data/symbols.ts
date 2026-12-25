import { planets, signs } from '../../../../assets/symbols.json';
import { nakshatras } from '../../../../assets/symbols-nakshatras.json';

/**
 * One set of drawings for the twelve signs, the nine grahas and the twenty-seven nakshatras, in a 100 x 100 box
 * with y running down. The gold medallions and the zodiac wheel are struck from the same files (blender/paint/shapes.py),
 * so a symbol looks the same on a coin, in a chart and in a PDF. On screen, components/Glyph.tsx draws the signs and planets.
 *
 * f fill · s stroke (a width, or [from, to] for a stroke that swells) · x cut out · c engrave · m the steps and their mirror image
 */
export type Step =
  | ['f' | 'x', string]
  | ['s', string, number | [number, number]]
  | ['c', string, number]
  | ['m', Step[]];

export type SymbolKind = 'signs' | 'planets' | 'nakshatras';

const SYMBOLS = { signs, planets: Object.values(planets), nakshatras } as unknown as Record<SymbolKind, Step[][]>;

/** The steps for a sign (1-12), a graha (1-9, Sun to Ketu) or a nakshatra (1-27). */
export const symbolSteps = (kind: SymbolKind, num: number): Step[] => SYMBOLS[kind][num - 1] ?? [];
