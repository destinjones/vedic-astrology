/**
 * Where things go on a birth chart, as shares of its side: the screen, the exported pictures and
 * the PDF report all lay their charts out with this, so they look alike.
 */
export type Pt = [number, number];

/** The room one planet takes: its picture with its short name and degree under it. */
export const ITEM = { w: 0.088, h: 0.1, gap: 0.005 };

/** A place for each planet in a house, and how much smaller than usual they are drawn when it is full. */
export interface Spots { at: Pt[]; scale: number }

/** Rows of planets inside a diamond house, whose corners lie a quarter of the side from its middle. */
function inDiamond(n: number): Spots {
  for (let s = 1; ; s -= 0.04) {
    const w = ITEM.w * s;
    const h = ITEM.h * s;
    const rows = n <= 3 ? [n] : n === 4 ? [2, 2] : n <= 6 ? [Math.floor(n / 2), Math.ceil(n / 2)] : [Math.floor((n - 1) / 3), 0, Math.floor(n / 3)];
    if (rows.length === 3) rows[1] = n - rows[0] - rows[2];
    const fits = rows.every((k, r) => k * (w + ITEM.gap) <= 0.5 - 2 * (Math.abs(r - (rows.length - 1) / 2) + 0.5) * h);
    if (!fits && s > 0.4) continue;
    return { scale: s, at: rows.flatMap((k, r) => Array.from({ length: k }, (_, i): Pt => [(i - (k - 1) / 2) * (w + ITEM.gap), (r - (rows.length - 1) / 2) * h])) };
  }
}

/** Rows of planets inside a triangular house, measured along its outer edge and in from it. */
function inTriangle(n: number, upright: boolean): Spots {
  const edge = 0.016;
  const deepest = 0.25 - 0.062;
  for (let s = 1; ; s -= 0.04) {
    const along = (upright ? ITEM.h : ITEM.w) * s;
    const deep = (upright ? ITEM.w : ITEM.h) * s;
    const caps: number[] = [];
    for (let k = 1; edge + k * deep <= deepest; k++) caps.push(Math.max(0, Math.floor((0.5 - 2 * (edge + k * deep) + ITEM.gap) / (along + ITEM.gap))));
    if (caps.reduce((a, b) => a + b, 0) < n && s > 0.36) continue;
    const rows: number[] = [];
    let left = n;
    caps.forEach((cap, k) => {
      const later = caps.slice(k + 1).reduce((a, b) => a + b, 0);
      const take = Math.min(cap, left, Math.max(left - later, Math.ceil(left * 0.6)));
      if (take > 0) rows.push(take);
      left -= Math.max(0, take);
    });
    // settle toward the middle of the house as far as the widest row allows
    const slack = Math.min((deepest - edge - rows.length * deep) * 0.6, ...rows.map((k, r) => (0.5 - k * (along + ITEM.gap)) / 2 - (edge + (r + 1) * deep)));
    const shift = Math.max(0, slack);
    return { scale: s, at: rows.flatMap((k, r) => Array.from({ length: k }, (_, i): Pt => [(i - (k - 1) / 2) * (along + ITEM.gap), edge + shift + (r + 0.5) * deep])) };
  }
}

/** The North Indian houses: the diamonds by their middles, the triangles by the middle of their outer edge and the way in. */
const NORTH: { mid: Pt; into?: Pt }[] = [
  { mid: [0.5, 0.25] }, { mid: [0.25, 0], into: [0, 1] }, { mid: [0, 0.25], into: [1, 0] },
  { mid: [0.25, 0.5] }, { mid: [0, 0.75], into: [1, 0] }, { mid: [0.25, 1], into: [0, -1] },
  { mid: [0.5, 0.75] }, { mid: [0.75, 1], into: [0, -1] }, { mid: [1, 0.75], into: [-1, 0] },
  { mid: [0.75, 0.5] }, { mid: [1, 0.25], into: [-1, 0] }, { mid: [0.75, 0], into: [0, 1] },
];

/** The corners of a North Indian house (1 to 12). */
export const northShape = (house: number): Pt[] => {
  const { mid: [x, y], into } = NORTH[house - 1];
  if (!into) return [[x, y - 0.25], [x + 0.25, y], [x, y + 0.25], [x - 0.25, y]];
  const [a, b] = into;
  return [[x - Math.abs(b) * 0.25, y - Math.abs(a) * 0.25], [x + Math.abs(b) * 0.25, y + Math.abs(a) * 0.25], [x + a * 0.25, y + b * 0.25]];
};

/** The middle of a North Indian house, as the eye sees it. */
export const northMiddle = (house: number): Pt => {
  const { mid, into } = NORTH[house - 1];
  return into ? [mid[0] + into[0] * 0.1, mid[1] + into[1] * 0.1] : mid;
};

/** Where a North Indian house carries its sign: tucked into the corner nearest the middle of the chart. */
export const northCorner = (house: number): Pt => {
  const { mid, into } = NORTH[house - 1];
  return into ? [mid[0] + into[0] * (0.25 - 0.047), mid[1] + into[1] * (0.25 - 0.047)]
    : [mid[0] + Math.sign(0.5 - mid[0]) * (0.25 - 0.062), mid[1] + Math.sign(0.5 - mid[1]) * (0.25 - 0.062)];
};

export function northSpots(house: number, n: number): Spots {
  const { mid, into } = NORTH[house - 1];
  const { at, scale } = into ? inTriangle(n, into[0] !== 0) : inDiamond(n);
  return { scale, at: at.map(([u, d]): Pt => (!into ? [mid[0] + u, mid[1] + d] : into[0] ? [mid[0] + into[0] * d, mid[1] + u] : [mid[0] + u, mid[1] + into[1] * d])) };
}

/** The column and row of each sign on a South Indian chart: Pisces top left, then clockwise. */
export const SOUTH_CELL: Record<number, Pt> = {
  12: [0, 0], 1: [1, 0], 2: [2, 0], 3: [3, 0],
  4: [3, 1], 5: [3, 2], 6: [3, 3], 7: [2, 3],
  8: [1, 3], 9: [0, 3], 10: [0, 2], 11: [0, 1],
};

export function southSpots(sign: number, n: number): Spots {
  const [cx, cy] = SOUTH_CELL[sign];
  const [scale, per] = n <= 4 ? [1, 2] : n <= 6 ? [0.82, 3] : [0.62, 4];
  const rows = Math.ceil(n / per);
  return {
    scale,
    at: Array.from({ length: n }, (_, j): Pt => {
      const row = Math.floor(j / per);
      const inRow = Math.min(per, n - row * per);
      return [
        (cx + 0.5) / 4 + ((j % per) - (inRow - 1) / 2) * (ITEM.w * scale + 0.008),
        (cy + 0.57) / 4 + (row - (rows - 1) / 2) * ITEM.h * scale,
      ];
    }),
  };
}

/** Places for the numbered pins of a house's notes, clear of its planets and its sign. */
export function pinSpots(style: 'north' | 'south', house: number, ascSign: number, n: number): Pt[] {
  if (style === 'south') {
    const [cx, cy] = SOUTH_CELL[((ascSign - 1 + house - 1) % 12) + 1];
    const free: Pt[] = [[32, 10], [49, 10], [66, 10], [9, 30], [91, 30], [9, 47], [91, 47], [9, 64], [91, 64], [9, 81], [91, 81]];
    // the first house has its Asc label in the top row
    const use = house === 1 ? free.slice(2) : free;
    return Array.from({ length: n }, (_, k): Pt => { const [x, y] = use[k % use.length]; return [(cx + x / 100) / 4, (cy + y / 100) / 4]; });
  }
  const { mid, into } = NORTH[house - 1];
  return Array.from({ length: n }, (_, k): Pt => {
    if (into) {
      // a triangle: in the two far ends of its outer edge, by turns
      const along = (k % 2 ? 1 : -1) * (0.196 - Math.floor(k / 2) * 0.0425);
      return [mid[0] + into[0] * 0.024 + Math.abs(into[1]) * along, mid[1] + into[1] * 0.024 + Math.abs(into[0]) * along];
    }
    // a diamond: near its outer corner, side by side
    const side = (k - (n - 1) / 2) * 0.0425;
    const out = house === 1 ? 0.142 : 0.18;
    return mid[0] === 0.5 ? [0.5 + side, mid[1] + Math.sign(mid[1] - 0.5) * out] : [mid[0] + Math.sign(mid[0] - 0.5) * out, 0.5 + side];
  });
}

/** Longitudes nudged apart until every planet has room on the track, each as near its true place as it can be. */
export function spread(lons: number[], apart: number): number[] {
  const at = lons.map((lon, i) => ({ i, lon, pos: lon })).sort((a, b) => a.lon - b.lon);
  const n = at.length;
  for (let pass = 0; pass < 200; pass++) {
    let moved = false;
    for (let k = 0; k < n && n > 1; k++) {
      const a = at[k];
      const b = at[(k + 1) % n];
      const gap = b.pos + (k === n - 1 ? 360 : 0) - a.pos;
      if (gap < apart - 0.01) { const push = (apart - gap) / 2; a.pos -= push; b.pos += push; moved = true; }
    }
    if (!moved) break;
  }
  return at.sort((a, b) => a.i - b.i).map((p) => p.pos);
}

/** Points on a wheel 400 units wide. Longitude runs counter-clockwise, and `turn` is the longitude at 3 o'clock. */
export const onWheel = (turn: number) => (deg: number, r: number): Pt => {
  const a = ((deg - turn) * Math.PI) / 180;
  return [200 + r * Math.cos(a), 200 - r * Math.sin(a)];
};

/** The outline of a piece of a ring, from one longitude round to another. */
export function wedge(polar: ReturnType<typeof onWheel>, d0: number, d1: number, r0: number, r1: number): string {
  const large = d1 - d0 > 180 ? 1 : 0;
  return `M${polar(d0, r1)} A${r1},${r1} 0 ${large} 0 ${polar(d1, r1)} L${polar(d1, r0)} A${r0},${r0} 0 ${large} 1 ${polar(d0, r0)} Z`;
}
