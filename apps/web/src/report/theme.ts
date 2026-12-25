/** Page geometry and the report's palette: the art's midnight, gold and enamel, on warm paper. */

export const PAGE = { w: 595.28, h: 841.89 } as const;
export const MARGIN = { left: 56, right: 56, top: 74, bottom: 72 } as const;
export const CONTENT_W = PAGE.w - MARGIN.left - MARGIN.right;

export const C = {
  paper: '#FDF9F0',
  paperDeep: '#F7EFDD',
  card: '#FFFDF8',
  ink: '#1B2143',
  body: '#2E3352',
  muted: '#62667F',
  faint: '#A7A39A',
  rule: '#E6D9BD',
  gold: '#96691B',
  goldMid: '#BC9140',
  goldLight: '#DDB866',
  goldPale: '#F3E6C6',
  night: '#0B0E2C',
  nightSoft: '#1A2150',
  nightLine: '#3A4178',
  starlight: '#EFE8D8',
  /** Supportive and demanding: a blue-green and a terracotta that stay apart for colour-blind readers. */
  good: '#00809A',
  goodPale: '#E1F0F2',
  bad: '#C2502F',
  badPale: '#FAE9E1',
  mixed: '#86785A',
  mixedPale: '#F3ECDA',
} as const;

/** Font families registered in fonts.ts. */
export const F = {
  serif: 'CormorantMedium',
  serifBold: 'CormorantSemibold',
  serifItalic: 'CormorantItalic',
  sans: 'InterRegular',
  sansBold: 'InterSemibold',
} as const;
export type FontName = (typeof F)[keyof typeof F];

export const toneColor = (score: number) => (score >= 1 ? C.good : score <= -1 ? C.bad : C.mixed);
export const tonePale = (score: number) => (score >= 1 ? C.goodPale : score <= -1 ? C.badPale : C.mixedPale);

/** Timing scores (-100 to 100) as three steps each way from a neutral middle. */
const HEAT = { paper: ['#C2502F', '#DF9072', '#F2CFBF', '#ECE4D2', '#BFE0E5', '#63B2C1', '#00809A'], night: ['#EF6F4C', '#A34D3C', '#5F3A42', '#363A66', '#2C5571', '#2A7F95', '#2AA9B8'] } as const;
export function heat(v: number, on: 'paper' | 'night' = 'paper') {
  const a = Math.abs(v);
  const step = a < 8 ? 0 : a < 20 ? 1 : a < 38 ? 2 : 3;
  return HEAT[on][3 + (v < 0 ? -step : step)];
}
export const heatSteps = (on: 'paper' | 'night' = 'paper') => HEAT[on];

/** Roman numerals for chapter numbers. */
export function roman(n: number): string {
  const m: [number, string][] = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let out = '';
  for (const [v, s] of m) while (n >= v) { out += s; n -= v; }
  return out;
}
