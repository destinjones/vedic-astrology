import type { jsPDF } from 'jspdf';
import { symbolSteps, type Step, type SymbolKind } from '../data/symbols';

/** Draws the shared symbols (data/symbols.ts) as PDF paths: sharp at any size, and no font has to hold them. */

type Op = { op: 'm' | 'l' | 'c' | 'h'; c: number[] };

/** An SVG elliptical arc as cubic Beziers. */
function arc(x1: number, y1: number, rx: number, ry: number, phi: number, large: boolean, sweep: boolean, x2: number, y2: number): number[][] {
  const co = Math.cos(phi);
  const si = Math.sin(phi);
  const dx = (x1 - x2) / 2;
  const dy = (y1 - y2) / 2;
  const xp = co * dx + si * dy;
  const yp = -si * dx + co * dy;
  const l = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry);
  if (l > 1) { rx *= Math.sqrt(l); ry *= Math.sqrt(l); }
  const den = rx * rx * yp * yp + ry * ry * xp * xp;
  const q = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - den) / den));
  const cxp = (q * rx * yp) / ry;
  const cyp = (-q * ry * xp) / rx;
  const cx = co * cxp - si * cyp + (x1 + x2) / 2;
  const cy = si * cxp + co * cyp + (y1 + y2) / 2;
  const t0 = Math.atan2((yp - cyp) / ry, (xp - cxp) / rx);
  let d = Math.atan2((-yp - cyp) / ry, (-xp - cxp) / rx) - t0;
  if (!sweep && d > 0) d -= 2 * Math.PI;
  if (sweep && d < 0) d += 2 * Math.PI;
  const n = Math.max(1, Math.ceil(Math.abs(d) / (Math.PI / 2) - 1e-9));
  const s = d / n;
  const a = (4 / 3) * Math.tan(s / 4);
  const at = (u: number, v: number) => [cx + co * rx * u - si * ry * v, cy + si * rx * u + co * ry * v];
  return Array.from({ length: n }, (_, i) => {
    const p = t0 + i * s;
    const e = p + s;
    return [
      ...at(Math.cos(p) - a * Math.sin(p), Math.sin(p) + a * Math.cos(p)),
      ...at(Math.cos(e) + a * Math.sin(e), Math.sin(e) - a * Math.cos(e)),
      ...at(Math.cos(e), Math.sin(e)),
    ];
  });
}

const cache = new Map<string, Op[]>();

/** Path data to operators. The drawings use absolute commands only. */
function parse(d: string): Op[] {
  const hit = cache.get(d);
  if (hit) return hit;
  const out: Op[] = [];
  let x = 0;
  let y = 0;
  let x0 = 0;
  let y0 = 0;
  for (const [, cmd, args] of d.matchAll(/([MLHVCAZ])([^MLHVCAZ]*)/g)) {
    const n = (args.match(/-?\d*\.?\d+/g) ?? []).map(Number);
    const step = { M: 2, L: 2, H: 1, V: 1, C: 6, A: 7, Z: 0 }[cmd]!;
    if (!step) { out.push({ op: 'h', c: [] }); x = x0; y = y0; continue; }
    for (let i = 0; i + step <= n.length; i += step) {
      if (cmd === 'A') {
        const curves = arc(x, y, n[i], n[i + 1], (n[i + 2] * Math.PI) / 180, !!n[i + 3], !!n[i + 4], n[i + 5], n[i + 6]);
        for (const c of curves) out.push({ op: 'c', c });
      } else if (cmd === 'C') out.push({ op: 'c', c: n.slice(i, i + 6) });
      else out.push({ op: cmd === 'M' && i === 0 ? 'm' : 'l', c: cmd === 'H' ? [n[i], y] : cmd === 'V' ? [x, n[i]] : [n[i], n[i + 1]] });
      [x, y] = out[out.length - 1].c.slice(-2);
      if (cmd === 'M' && i === 0) { x0 = x; y0 = y; }
    }
  }
  cache.set(d, out);
  return out;
}

/** Points along a path, for strokes that swell. */
function points(ops: Op[]): [number, number][] {
  const out: [number, number][] = [];
  for (const { op, c } of ops) {
    if (op === 'm' || op === 'l') out.push([c[0], c[1]]);
    else if (op === 'c') {
      const [px, py] = out[out.length - 1];
      for (let i = 1; i <= 14; i++) {
        const t = i / 14;
        const u = 1 - t;
        out.push([0, 1].map((k) => u ** 3 * [px, py][k] + 3 * u * u * t * c[k] + 3 * u * t * t * c[2 + k] + t ** 3 * c[4 + k]) as [number, number]);
      }
    }
  }
  return out;
}

export interface GlyphOpts { color: string; /** What shows through the cut-out parts. */ bg: string }

/** Draw a symbol centred on (cx, cy), `size` points across. */
export function drawGlyph(pdf: jsPDF, kind: SymbolKind, num: number, cx: number, cy: number, size: number, o: GlyphOpts) {
  const k = size / 100;
  pdf.saveGraphicsState();
  pdf.setLineCap('round');
  pdf.setLineJoin('round');
  const run = (steps: Step[], flip: boolean) => {
    const X = (x: number) => cx + ((flip ? 100 - x : x) - 50) * k;
    const Y = (y: number) => cy + (y - 50) * k;
    const place = (ops: Op[]) => ops.map(({ op, c }) => ({ op, c: c.map((v, i) => (i % 2 ? Y(v) : X(v))) }));
    for (const s of steps) {
      if (s[0] === 'm') { run(s[1], flip); run(s[1], !flip); continue; }
      const ops = parse(s[1]);
      const color = s[0] === 'x' || s[0] === 'c' ? o.bg : o.color;
      if (s[0] === 'f' || s[0] === 'x') {
        pdf.setFillColor(color);
        pdf.path(place(ops));
        pdf.fill();
      } else if (typeof s[2] === 'number') {
        pdf.setDrawColor(color);
        pdf.setLineWidth(s[2] * k);
        pdf.path(place(ops));
        pdf.stroke();
      } else {
        // a swelling stroke: its outline, with a round end at each tip
        const [w0, w1] = s[2];
        const pts = points(ops);
        const left: number[][] = [];
        const right: number[][] = [];
        pts.forEach(([x, y], i) => {
          const a = pts[Math.max(0, i - 1)];
          const b = pts[Math.min(pts.length - 1, i + 1)];
          const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          const w = (w0 + ((w1 - w0) * i) / (pts.length - 1)) / 2;
          const nx = (-(b[1] - a[1]) / len) * w;
          const ny = ((b[0] - a[0]) / len) * w;
          left.push([x + nx, y + ny]);
          right.unshift([x - nx, y - ny]);
        });
        pdf.setFillColor(color);
        pdf.path(place([...left, ...right].map((c, i) => ({ op: i ? 'l' as const : 'm' as const, c })).concat({ op: 'h' as never, c: [] })));
        pdf.fill();
        for (const [p, w] of [[pts[0], w0], [pts[pts.length - 1], w1]] as [[number, number], number][]) pdf.circle(X(p[0]), Y(p[1]), (w / 2) * k, 'F');
      }
    }
  };
  run(symbolSteps(kind, num), false);
  pdf.restoreGraphicsState();
}
