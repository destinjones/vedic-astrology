import type { jsPDF } from 'jspdf';
import type { PlanetId } from '../types/chart';
import type { SymbolKind } from '../data/symbols';
import type { Img } from './assets';
import { drawGlyph } from './glyph';
import { C, CONTENT_W, F, MARGIN, PAGE, type FontName } from './theme';
import { hasIndic, indicFace, INDIC_SCALE, runs, type IndicFonts } from './indic';

/**
 * A small flow-layout layer over jsPDF: a cursor that moves down the page,
 * text that wraps and breaks across pages (and columns), plus the report's
 * recurring pieces (headings, callouts, tables, ornaments).
 *
 * Coordinates are PDF points from the top-left. `y` is the top of the next block.
 */

type PageKind = 'cover' | 'opener' | 'interior' | 'full' | 'night';

export interface TocEntry { level: 1 | 2; title: string; page: number; numeral?: string; art?: Img }

/** The pictures the layout itself uses: the page's paper, the plate under birth charts and the small round planets. Without them pages stay plain. */
export interface DocArt { paper?: Img; plate?: Img; orb?: Record<PlanetId, Img> }

export interface TextOpts {
  font?: FontName;
  size?: number;
  color?: string;
  /** Line height as a multiple of size. */
  leading?: number;
  x?: number;
  width?: number;
  align?: 'left' | 'center' | 'right';
  /** Extra space after the block. */
  after?: number;
  charSpace?: number;
}

export interface Column {
  header: string;
  /** Points, or a fraction of the table width when <= 1. */
  width: number;
  align?: 'left' | 'right' | 'center';
  font?: FontName;
}
export interface Cell {
  text: string;
  color?: string;
  font?: FontName;
  fill?: string;
  /** Small round planets before the text (or alone, when the text is empty). */
  orbs?: PlanetId[];
  /** A sign's symbol before the text. */
  sign?: number;
  /** A coloured dot before the text, so a tone never rests on coloured words alone. */
  dot?: string;
}
export type Row = (string | Cell)[];

/**
 * The embedded Latin fonts are latin subsets. Swap the few symbols the readings
 * use and drop any other glyph the fonts lack, rather than printing empty boxes.
 * Indian scripts are drawn with Noto faces (see indic.ts).
 */
export const printable = (t: string) =>
  t.replace(/→/g, '–').replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/[\u2190-\u2211\u2213-\u2BFF\u{1F300}-\u{1FAFF}\uFE0E\uFE0F]/gu, '');

let seed = 7;
const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/** Everything that puts ink on the page or changes its state. A dry run skips these. */
const PAINT = new Set(['text', 'rect', 'roundedRect', 'circle', 'ellipse', 'line', 'lines', 'triangle', 'addImage', 'path', 'moveTo', 'lineTo',
  'curveTo', 'close', 'fill', 'stroke', 'fillEvenOdd', 'fillStroke', 'clip', 'clipEvenOdd', 'discardPath', 'setFillColor', 'setDrawColor',
  'setTextColor', 'setLineWidth', 'setLineCap', 'setLineJoin', 'setLineDashPattern', 'setGState', 'saveGraphicsState', 'restoreGraphicsState']);

interface Cols { n: number; i: number; gap: number; top: number; /** Lowest point any column reached. */ low: number; /** Where to stop when evening the columns out. */ limit: number; /** Height still to set, when known. */ left: number }
const oneColumn = (top: number): Cols => ({ n: 1, i: 0, gap: 0, top, low: top, limit: Infinity, left: 0 });

export class ReportDoc {
  private readonly real: jsPDF;
  private readonly mute: jsPDF;
  /** Above zero while measuring: nothing is drawn and the page never ends. */
  private dry = 0;
  readonly art: DocArt;
  y: number = MARGIN.top;
  readonly toc: TocEntry[] = [];
  private pageKinds: PageKind[] = [];
  private running: string[] = [];
  private runningNow = '';
  private frame: { x: number; w: number } = { x: MARGIN.left, w: CONTENT_W };
  private cols: Cols = oneColumn(MARGIN.top);
  readonly owner: string;
  private readonly indic?: IndicFonts;
  /**
   * Print bleed in points. The jsPDF page must then be PAGE plus twice the bleed:
   * every page is shifted by the bleed, so all layout keeps its trim coordinates,
   * and full-page backgrounds run past the trim edge.
   */
  readonly bleed: number;
  /** Book mode: chapter openers always start on a right-hand (odd) page. */
  readonly recto: boolean;
  /** Fills the left-hand page left over before a recto chapter (a notes page, say). It must add exactly one page. Blank when unset. */
  filler?: (doc: ReportDoc) => void;
  /** Printed small at the foot of every numbered page: the astrologer's name and contact details, when the PDF is branded. */
  readonly footer?: [string, string];

  constructor(pdf: jsPDF, owner: string, indic?: IndicFonts, o: { bleed?: number; recto?: boolean; footer?: [string, string]; art?: DocArt } = {}) {
    this.real = pdf;
    this.mute = new Proxy(pdf, {
      get: (t, k) => {
        if (PAINT.has(k as string)) return () => this.mute;
        const v = Reflect.get(t, k) as unknown;
        return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
      },
    });
    this.art = o.art ?? {};
    this.owner = owner;
    this.footer = o.footer;
    this.indic = indic;
    this.bleed = o.bleed ?? 0;
    this.recto = !!o.recto;
    if (this.bleed) this.shift();
  }

  /** Move the page origin to the trim corner (PDF space is bottom-up, so down is negative). */
  private shift() {
    (this.real as unknown as { internal: { write: (s: string) => void } }).internal.write(`1 0 0 1 ${this.bleed.toFixed(3)} ${(-this.bleed).toFixed(3)} cm`);
  }

  // ------------------------------------------------------------------ basics

  /** The jsPDF document, or a silent stand-in while measuring. */
  get pdf(): jsPDF { return this.dry ? this.mute : this.real; }
  get page() { return this.real.getNumberOfPages(); }
  get x() { return this.frame.x; }
  get w() { return this.frame.w; }
  private get floor() { return this.dry ? Infinity : PAGE.h - MARGIN.bottom; }
  /** Where running text stops: the foot of the page, or of an evened-out column. */
  get bottom() { return Math.min(this.floor, this.cols.i < this.cols.n - 1 ? this.cols.limit : Infinity); }
  get room() { return this.floor - this.y; }

  font(name: FontName, size: number, color: string = C.body) {
    this.pdf.setFont(name, 'normal');
    this.pdf.setFontSize(size);
    this.pdf.setTextColor(color);
    return this;
  }

  width(text: string, name?: FontName, size?: number) {
    if (hasIndic(text)) {
      const pdf = this.pdf as unknown as { getFont: () => { fontName: FontName }; getFontSize: () => number };
      return this.runsWidth(this.pieces(text, name ?? pdf.getFont().fontName, size ?? pdf.getFontSize()));
    }
    if (name) this.pdf.setFont(name, 'normal');
    if (size) this.pdf.setFontSize(size);
    return this.pdf.getTextWidth(text);
  }

  wrap(text: string, width: number, name: FontName, size: number): string[] {
    text = printable(text);
    if (hasIndic(text)) return this.wrapMixed(text, width, name, size);
    this.pdf.setFont(name, 'normal');
    this.pdf.setFontSize(size);
    return this.pdf.splitTextToSize(text, width) as string[];
  }

  /** Draw one line with its top at `top`. */
  line(text: string, x: number, top: number, o: TextOpts = {}) {
    const size = o.size ?? 9.5;
    const name = o.font ?? F.sans;
    this.font(name, size, o.color ?? C.body);
    text = printable(text);
    if (hasIndic(text)) return this.lineMixed(text, x, top, name, size, o);
    this.pdf.text(text, x, top + size * 0.8, { align: o.align ?? 'left', charSpace: o.charSpace });
  }

  // ------------------------------------------------------------------ mixed scripts

  /** Text cut into runs, each with the face and size to draw it in (Indic runs already shaped). */
  private pieces(text: string, name: FontName, size: number) {
    const out: { str: string; font: string; size: number; indic?: boolean }[] = [];
    for (const r of runs(text)) {
      if (!r.script) { out.push({ str: r.text, font: name, size }); continue; }
      if (!this.indic?.has(r.script)) continue; // no font for it: drop, as for other missing glyphs
      const face = indicFace(name, r.script);
      out.push({ str: this.indic.shape(face.name, r.text), font: face.name, size: size * INDIC_SCALE[face.kind], indic: true });
    }
    return out;
  }

  /** Letter spacing would break the joined strokes of Indic scripts, so it applies to Latin runs only. */
  private runsWidth(pieces: { str: string; font: string; size: number; indic?: boolean }[], charSpace = 0) {
    let w = 0;
    for (const p of pieces) {
      this.pdf.setFont(p.font, 'normal');
      this.pdf.setFontSize(p.size);
      w += this.pdf.getTextWidth(p.str) + (p.indic ? 0 : charSpace * p.str.length);
    }
    return w;
  }

  private wrapMixed(text: string, width: number, name: FontName, size: number): string[] {
    const space = this.width(' ', name, size);
    const lines: string[] = [];
    for (const para of text.split('\n')) {
      let cur = '';
      let curW = 0;
      for (const word of para.split(' ')) {
        const w = this.runsWidth(this.pieces(word, name, size));
        if (cur && curW + space + w > width) { lines.push(cur); cur = word; curW = w; }
        else { curW += (cur ? space : 0) + w; cur = cur ? `${cur} ${word}` : word; }
      }
      lines.push(cur);
    }
    return lines;
  }

  private lineMixed(text: string, x: number, top: number, name: FontName, size: number, o: TextOpts) {
    const pieces = this.pieces(text, name, size);
    const cs = o.charSpace ?? 0;
    const total = this.runsWidth(pieces, cs);
    let px = o.align === 'center' ? x - total / 2 : o.align === 'right' ? x - total : x;
    const base = top + size * 0.8;
    for (const p of pieces) {
      this.pdf.setFont(p.font, 'normal');
      this.pdf.setFontSize(p.size);
      const c = p.indic ? 0 : cs;
      this.pdf.text(p.str, px, base, { charSpace: c || undefined });
      px += this.pdf.getTextWidth(p.str) + c * p.str.length;
    }
    this.pdf.setFont(name, 'normal');
    this.pdf.setFontSize(size);
  }

  fill(color: string) { this.pdf.setFillColor(color); return this; }
  stroke(color: string, w = 0.5) { this.pdf.setDrawColor(color); this.pdf.setLineWidth(w); return this; }
  opacity(a: number) {
    const P = this.pdf as unknown as { GState: new (o: object) => unknown; setGState: (g: unknown) => void };
    P.setGState(new P.GState({ opacity: a, 'stroke-opacity': a }));
    return this;
  }

  polygon(pts: [number, number][], style: 'F' | 'S' | 'FD') {
    const [x0, y0] = pts[0];
    const rel = pts.slice(1).map(([x, y], i) => [x - pts[i][0], y - pts[i][1]]);
    this.pdf.lines(rel, x0, y0, [1, 1], style, true);
  }

  diamond(cx: number, cy: number, r: number, color: string = C.gold) {
    this.fill(color).polygon([[cx, cy - r], [cx + r, cy], [cx, cy + r], [cx - r, cy]], 'F');
  }

  /** A gold rule with a diamond in the middle. */
  ornament(cx: number, cy: number, half = 60, color: string = C.gold) {
    this.stroke(color, 0.6);
    this.pdf.line(cx - half, cy, cx - 6, cy);
    this.pdf.line(cx + 6, cy, cx + half, cy);
    this.diamond(cx, cy, 2.6, color);
    this.diamond(cx - half - 4, cy, 1.2, color);
    this.diamond(cx + half + 4, cy, 1.2, color);
  }

  stars(x: number, y: number, w: number, h: number, n: number, color: string = C.starlight, s = 11) {
    seed = s;
    this.fill(color);
    for (let i = 0; i < n; i++) {
      const r = rand() < 0.92 ? 0.25 + rand() * 0.45 : 0.8 + rand() * 0.6;
      this.opacity(0.25 + rand() * 0.7);
      this.pdf.circle(x + rand() * w, y + rand() * h, r, 'F');
    }
    this.opacity(1);
  }

  // ------------------------------------------------------------------ pages

  private startPage(kind: PageKind, bg: string) {
    if (this.pageKinds.length) {
      this.pdf.addPage();
      if (this.bleed) this.shift();
    }
    this.pageKinds.push(kind);
    this.running.push(this.runningNow);
    const paper = bg === C.paper ? this.art.paper : undefined;
    if (paper) this.cover(paper, 0, 0, PAGE.w, PAGE.h);
    else this.fill(bg).pdf.rect(-this.bleed, -this.bleed, PAGE.w + 2 * this.bleed, PAGE.h + 2 * this.bleed, 'F');
    this.y = MARGIN.top;
    this.cols = oneColumn(MARGIN.top);
    this.frame = { x: MARGIN.left, w: CONTENT_W };
  }

  coverPage() { this.startPage('cover', C.night); }
  fullPage(bg: string = C.paper) { this.startPage('full', bg); }
  newPage() { this.startPage('interior', C.paper); }
  /** An ordinary page whose top belongs to a picture, so it has a folio but no running head. */
  picturePage() { this.startPage('opener', C.paper); }
  /** A page with no running head or folio (blank versos, notes pages, dedications). */
  plainPage(bg: string = C.paper) { this.startPage('full', bg); this.setRunning(''); }
  /** A dark page filled with a picture, for the few things worth a page of their own. Its folio is gold. */
  nightPage(img?: Img) {
    this.startPage('night', C.night);
    if (img) this.cover(img, 0, 0, PAGE.w, PAGE.h);
  }

  /** In book mode, make sure the next page starts on the right: fill the left-hand page if needed. */
  toRecto() {
    if (!this.recto || this.page % 2 === 0) return;
    if (this.filler) this.filler(this);
    else this.plainPage();
  }

  setRunning(title: string) { if (this.dry) return; this.runningNow = title; this.running[this.running.length - 1] = title; }

  /** Move to the next column, or the next page. */
  breakFrame() {
    if (this.dry) return;
    const c = this.cols;
    c.left -= this.y - c.top;
    c.low = Math.max(c.low, this.y);
    if (c.n > 1 && c.i < c.n - 1) {
      c.i++;
      this.y = c.top;
      this.applyCols();
      return;
    }
    const { n, gap, left } = c;
    this.newPage();
    if (n > 1) this.columns(n, gap, left);
  }

  /** Move on when a block of this height does not fit. A block may hang a little below an evened-out column. */
  ensure(h: number) {
    if (this.dry) return false;
    const { i, n, limit, top } = this.cols;
    const soft = i < n - 1 ? limit : Infinity;
    if (this.y + h > this.floor || (this.y > top + 1 && this.y + h * 0.5 > soft)) { this.breakFrame(); return true; }
    return false;
  }

  space(h: number) { this.y += h; if (this.y > this.bottom) this.breakFrame(); }

  columns(n: number, gap = 22, left = 0) {
    this.cols = { n, i: 0, gap, top: this.y, low: this.y, limit: Infinity, left };
    if (left > 0 && left <= (this.floor - this.y) * n * 0.97) this.cols.limit = this.y + left / n + 6;
    this.applyCols();
  }
  endColumns() {
    if (this.dry) return;
    this.y = Math.max(this.y, this.cols.low);
    this.cols = oneColumn(this.y);
    this.frame = { x: MARGIN.left, w: CONTENT_W };
  }
  private applyCols() {
    const { n, i, gap } = this.cols;
    const w = (CONTENT_W - gap * (n - 1)) / n;
    this.frame = { x: MARGIN.left + i * (w + gap), w };
  }

  /** How tall a passage comes out at a given width, without drawing it. */
  height(draw: () => void, w = this.w): number {
    const save = { y: this.y, cols: this.cols, frame: this.frame, toc: this.toc.length };
    this.dry++;
    this.cols = oneColumn(0);
    this.frame = { x: this.x, w };
    this.y = 0;
    try {
      draw();
      return this.y;
    } finally {
      this.dry--;
      this.toc.length = save.toc;
      this.y = save.y;
      this.cols = save.cols;
      this.frame = save.frame;
    }
  }

  /** Set a passage in columns that end level with each other. `draw` runs twice: once to measure, once for real. */
  balanced(n: number, gap: number, draw: () => void) {
    const w = (CONTENT_W - gap * (n - 1)) / n;
    const total = this.height(draw, w);
    if (this.dry) { this.y += total / n; return; }
    this.columns(n, gap, total);
    draw();
    this.endColumns();
  }

  /** Columns in the largest of these text sizes that still ends on this page (the last of them when none does). */
  fitted(n: number, gap: number, sizes: number[], draw: (size: number) => void) {
    const w = (CONTENT_W - gap * (n - 1)) / n;
    const size = sizes.find((s) => this.height(() => draw(s), w) <= (this.room - 12) * n * 0.96) ?? sizes[sizes.length - 1];
    this.balanced(n, gap, () => draw(size));
  }

  /** Draw a block that is known to fit, without an evened-out column cutting through it. */
  private whole(draw: () => void) {
    const { cols } = this;
    const { limit } = cols;
    cols.limit = Infinity;
    draw();
    cols.limit = limit;
  }

  /** Two passages side by side, kept together on one page. Each is told the height of the taller one, so cards can match. */
  pair(gap: number, a: (min: number) => void, b: (min: number) => void) {
    const w = (this.w - gap) / 2;
    const h = Math.max(this.height(() => a(0), w), this.height(() => b(0), w));
    this.ensure(h);
    const { x, y } = this;
    this.within(x, w, () => a(h));
    const low = this.y;
    this.y = y;
    this.within(x + w + gap, w, () => b(h));
    this.y = Math.max(low, this.y);
  }

  /** Draw inside a narrower frame, then put the frame back. */
  within(x: number, w: number, draw: () => void) {
    const f = this.frame;
    this.frame = { x, w };
    draw();
    this.frame = f;
  }

  // ------------------------------------------------------------------ pictures

  private clipped(shape: () => void, draw: () => void) {
    const { pdf } = this;
    pdf.saveGraphicsState();
    shape();
    pdf.clip();
    pdf.discardPath();
    draw();
    pdf.restoreGraphicsState();
  }

  /** Fill a box with a picture, cutting off what does not fit: `focus` 0 keeps its top, 1 its foot. A box on the page's edge runs on into the bleed. */
  cover(img: Img, x: number, y: number, w: number, h: number, radius = 0, focus = 0.5) {
    const b = this.bleed;
    if (b && !radius) {
      if (x <= 0) { x -= b; w += b; }
      if (y <= 0) { y -= b; h += b; }
      if (x + w >= PAGE.w - 0.5) w += b;
      if (y + h >= PAGE.h - 0.5) h += b;
    }
    const s = Math.max(w / img.w, h / img.h);
    const put = () => this.pdf.addImage(img.data, 'JPEG', x + (w - img.w * s) / 2, y + (h - img.h * s) * focus, img.w * s, img.h * s, img.alias, 'FAST');
    this.clipped(() => (radius ? this.pdf.roundedRect(x, y, w, h, radius, radius, null as never) : this.pdf.rect(x, y, w, h, null as never)), put);
  }

  /** A picture seen through a round window. `fit` is how much of the picture's half-width the circle reaches. */
  round(img: Img, cx: number, cy: number, r: number, fit = 1) {
    const s = r / fit;
    this.clipped(() => this.pdf.circle(cx, cy, r, null as never), () => this.pdf.addImage(img.data, 'JPEG', cx - s, cy - s, 2 * s, 2 * s, img.alias, 'FAST'));
  }

  /** A gold medallion: its rim reaches 98.6% of the picture's half-width. */
  medal(img: Img, cx: number, cy: number, r: number) { this.round(img, cx, cy, r, 0.982); }

  /** A planet in its round window, with a gold rim. */
  orb(id: PlanetId, cx: number, cy: number, r: number, o: { rim?: string; ring?: string } = {}) {
    const img = this.art.orb?.[id];
    if (o.ring) this.fill(o.ring).pdf.circle(cx, cy, r + Math.max(1, r * 0.14), 'F');
    if (img) this.round(img, cx, cy, r, 0.985);
    else this.fill(C.night).pdf.circle(cx, cy, r, 'F');
    this.stroke(o.rim ?? C.goldMid, Math.max(0.35, r * 0.055)).pdf.circle(cx, cy, r, 'S');
  }

  glyph(kind: SymbolKind, num: number, cx: number, cy: number, size: number, color: string = C.gold, bg: string = C.paper) {
    drawGlyph(this.pdf, kind, num, cx, cy, size, { color, bg });
  }

  /** A soft glow behind something bright on a dark page. */
  halo(cx: number, cy: number, r0: number, r1: number, color: string = C.goldLight, strength = 0.022) {
    this.fill(color).opacity(strength);
    for (let i = 0; i < 16; i++) this.pdf.circle(cx, cy, r0 + (r1 - r0) * (i / 15) ** 1.4, 'F');
    this.opacity(1);
  }

  /** A card on the page. */
  card(x: number, y: number, w: number, h: number, o: { fill?: string; edge?: string; r?: number } = {}) {
    const r = Math.min(o.r ?? 7, h / 2);
    this.fill(o.fill ?? C.card).stroke(o.edge ?? C.rule, 0.6).pdf.roundedRect(x, y, w, h, r, r, 'FD');
  }

  /** Small capitals in a rounded tag. Returns its width. */
  pill(text: string, x: number, y: number, o: { fill?: string; color?: string; size?: number; edge?: string } = {}) {
    const size = o.size ?? 6.4;
    const t = text.toUpperCase();
    const w = this.width(printable(t), F.sansBold, size) + t.length * 0.8 + size * 2;
    const h = size * 2.3;
    if (o.edge) this.fill(o.fill ?? C.nightSoft).stroke(o.edge, 0.6).pdf.roundedRect(x, y, w, h, h / 2, h / 2, 'FD');
    else this.fill(o.fill ?? C.nightSoft).pdf.roundedRect(x, y, w, h, h / 2, h / 2, 'F');
    this.line(t, x + size + 0.4, y + h / 2 - size * 0.48, { font: F.sansBold, size, color: o.color ?? C.goldLight, charSpace: 0.8 });
    return w;
  }

  /** Three small diamonds, `n` of them lit: how strong something is. */
  pips(n: number, x: number, y: number, o: { of?: number; color?: string; off?: string; r?: number } = {}) {
    const r = o.r ?? 3;
    for (let i = 0; i < (o.of ?? 3); i++) this.diamond(x + r + i * r * 2.9, y, r, i < n ? o.color ?? C.gold : o.off ?? C.rule);
  }

  /** A slim meter: how far along something is. */
  meter(x: number, y: number, w: number, frac: number, o: { h?: number; color?: string; track?: string } = {}) {
    const h = o.h ?? 5;
    const f = Math.max(0, Math.min(1, frac));
    this.fill(o.track ?? C.rule).pdf.roundedRect(x, y, w, h, h / 2, h / 2, 'F');
    if (f > 0) this.fill(o.color ?? C.gold).pdf.roundedRect(x, y, Math.max(h, w * f), h, h / 2, h / 2, 'F');
  }

  // ------------------------------------------------------------------ flow text

  para(text: string, o: TextOpts = {}) {
    const size = o.size ?? 9.8;
    const font = o.font ?? F.sans;
    const lh = size * (o.leading ?? 1.55);
    const x = o.x ?? this.x;
    const w = o.width ?? (this.w - (x - this.x));
    const lines = this.wrap(text, w, font, size);
    lines.forEach((ln, i) => {
      // never leave one line of a paragraph alone at the foot or the head of a page
      const fit = Math.floor((this.bottom - this.y + 0.01) / lh);
      const left = lines.length - i;
      if (fit < 1 || (left > fit && ((i === 0 && (fit === 1 || left - fit === 1 && fit === 2)) || (i > 1 && left === 2)))) this.breakFrame();
      const lx = o.x ?? this.x;
      const ax = o.align === 'center' ? lx + w / 2 : o.align === 'right' ? lx + w : lx;
      this.line(ln, ax, this.y, { font, size, color: o.color ?? C.body, align: o.align, charSpace: o.charSpace });
      this.y += lh;
    });
    this.y += o.after ?? size * 0.7;
  }

  /** An opening paragraph whose first letter drops three lines. */
  dropCap(text: string, o: TextOpts = {}) {
    const size = o.size ?? 12.5;
    const lh = size * (o.leading ?? 1.5);
    const font = o.font ?? F.serif;
    const t = printable(text).trim();
    if (hasIndic(t) || !/^[A-Z]/.test(t)) { this.para(text, o); return; }
    this.ensure(lh * 4);
    const cap = lh * 3.55;
    const inset = this.width(t[0], F.serifBold, cap) + 7;
    const top = this.y;
    const lines = this.wrap(t.slice(1).trimStart(), this.w - inset, font, size);
    this.line(t[0], this.x - 1, top - lh * 0.17, { font: F.serifBold, size: cap, color: C.gold });
    lines.slice(0, 3).forEach((ln, i) => this.line(ln, this.x + inset, top + i * lh, { font, size, color: o.color ?? C.body }));
    this.y = top + 3 * lh;
    if (lines.length > 3) this.para(lines.slice(3).join(' '), { ...o, size, font, leading: o.leading ?? 1.5 });
    else this.y += o.after ?? size * 0.7;
  }

  /** Measure the height `para` would take. */
  measure(text: string, w: number, o: TextOpts = {}) {
    const size = o.size ?? 9.8;
    return this.wrap(text, w, o.font ?? F.sans, size).length * size * (o.leading ?? 1.55);
  }

  /** Small letter-spaced capitals, the report's label style. */
  label(text: string, o: TextOpts = {}) {
    const size = o.size ?? 7.2;
    this.ensure(size * 2 + 20);
    this.line(text.toUpperCase(), o.x ?? this.x, this.y, { font: F.sansBold, size, color: o.color ?? C.gold, charSpace: 1.1, align: o.align });
    this.y += size * 1.9 + (o.after ?? 0);
  }

  h2(text: string, o: { kicker?: string; toc?: boolean; keep?: number } = {}) {
    this.ensure(74 + (o.keep ?? 60));
    if (this.y > MARGIN.top + 4) this.y += 14;
    if (o.kicker) this.label(o.kicker);
    this.para(text, { font: F.serifBold, size: 25, color: C.ink, leading: 1.08, after: 5 });
    this.stroke(C.rule, 0.6).pdf.line(this.x, this.y, this.x + this.w, this.y);
    this.stroke(C.goldMid, 1.6).pdf.line(this.x, this.y, this.x + 42, this.y);
    this.diamond(this.x + 48, this.y, 2.4, C.goldMid);
    this.y += 14;
    if (o.toc) this.toc.push({ level: 2, title: text, page: this.page });
  }

  h3(text: string, o: { color?: string; keep?: number; size?: number } = {}) {
    this.ensure(30 + (o.keep ?? 40));
    this.y += 5;
    this.para(text, { font: F.serifBold, size: o.size ?? 15.5, color: o.color ?? C.ink, leading: 1.14, after: 4 });
  }

  bullets(items: string[], o: TextOpts & { mark?: string } = {}) {
    const size = o.size ?? 9.4;
    const lh = size * 1.5;
    for (const it of items) {
      const lines = this.wrap(it, this.w - 14, o.font ?? F.sans, size);
      this.ensure(lh * Math.min(2, lines.length));
      this.diamond(this.x + 3, this.y + size * 0.55, 1.9, o.mark ?? C.gold);
      lines.forEach((ln) => {
        if (this.y + lh > this.bottom) this.breakFrame();
        this.line(ln, this.x + 14, this.y, { font: o.font ?? F.sans, size, color: o.color ?? C.body });
        this.y += lh;
      });
      this.y += 2;
    }
    this.y += o.after ?? 4;
  }

  /** Two bulleted lists on cards side by side (stacked when they would not fit on one page). */
  twoLists(a: { title: string; color: string; items: string[] }, b: { title: string; color: string; items: string[] }, size = 9) {
    const gap = 14;
    const pad = 13;
    const side = this.w > 320;
    const cw = side ? (this.w - gap) / 2 : this.w;
    const list = (l: typeof a) => { if (l.items.length) this.bullets(l.items, { size, mark: l.color, after: 0 }); else this.para('Nothing marked stands out here.', { size, color: C.muted, after: 0 }); };
    const hOf = (l: typeof a) => pad * 2 + 21 + this.height(() => list(l), cw - pad * 2);
    const both = [a, b];
    const hs = both.map(hOf);
    if (Math.max(...hs) > PAGE.h - MARGIN.bottom - MARGIN.top - 20) {
      for (const l of both) { this.label(l.title, { color: l.color }); this.bullets(l.items, { size, mark: l.color }); }
      return;
    }
    const one = (l: typeof a, x: number, top: number, h: number) => {
      this.card(x, top, cw, h, { fill: l.color === C.good ? C.goodPale : l.color === C.bad ? C.badPale : C.paperDeep, edge: '#FFFFFF' });
      const good = l.color === C.good;
      this.fill(l.color).pdf.circle(x + pad + 6, top + pad + 5, 6.5, 'F');
      this.stroke('#FFFFFF', 1.3).pdf.line(x + pad + 3, top + pad + 5, x + pad + 9, top + pad + 5);
      if (good) this.pdf.line(x + pad + 6, top + pad + 2, x + pad + 6, top + pad + 8);
      this.line(l.title.toUpperCase(), x + pad + 18, top + pad + 1.6, { font: F.sansBold, size: 7.2, color: C.ink, charSpace: 1 });
      this.y = top + pad + 21;
      this.whole(() => this.within(x + pad, cw - pad * 2, () => list(l)));
    };
    if (side) {
      const h = Math.max(...hs);
      this.ensure(h + 8);
      const top = this.y;
      const { x } = this;
      both.forEach((l, i) => one(l, x + i * (cw + gap), top, h));
      this.y = top + h + 12;
    } else {
      both.forEach((l, i) => { this.ensure(hs[i] + 8); const top = this.y; one(l, this.x, top, hs[i]); this.y = top + hs[i] + 10; });
    }
  }

  /** A card that fits whatever `draw` puts in it. It moves on whole when it does not fit, and stays plain when it is longer than a page. */
  panel(draw: () => void, o: { pad?: number; fill?: string; edge?: string; after?: number; /** At least this tall, counting the space after it. */ min?: number; under?: (x: number, y: number, w: number, h: number) => void } = {}) {
    const pad = o.pad ?? 14;
    const after = o.after ?? 12;
    const iw = this.w - pad * 2;
    const h = Math.max(this.height(draw, iw) + pad * 2, (o.min ?? 0) - after);
    const long = h > PAGE.h - MARGIN.bottom - MARGIN.top;
    this.ensure(long ? 170 : h);
    const top = this.y;
    if (!long) {
      this.card(this.x, top, this.w, h, { fill: o.fill, edge: o.edge });
      o.under?.(this.x, top, this.w, h);
    }
    this.y = top + pad;
    const inside = () => this.within(this.x + pad, iw, draw);
    if (long) inside(); else this.whole(inside);
    this.y = (long ? this.y : top + h) + after;
  }

  /** A gold disc with a symbol or a number in it. */
  disc(cx: number, cy: number, r: number, what: string | [SymbolKind, number], o: { fill?: string; color?: string } = {}) {
    const fill = o.fill ?? C.gold;
    this.fill(fill).pdf.circle(cx, cy, r, 'F');
    this.stroke('#FFFFFF', 0.5).pdf.circle(cx, cy, r - 1.6, 'S');
    if (typeof what === 'string') this.line(what, cx, cy - r * 0.55, { font: F.serifBold, size: r * 1.18, color: o.color ?? '#FFFFFF', align: 'center' });
    else this.glyph(what[0], what[1], cx, cy, r * 1.2, o.color ?? '#FFFFFF', fill);
  }

  /**
   * A tinted card with a label and body text, kept on one page (or column).
   * Used for the "Understanding…" lessons and for notes that need to stand out.
   * A full-width card also has room for a symbol at the left.
   */
  callout(o: { label?: string; title?: string; body: string | string[]; tint?: string; edge?: string; size?: number; bullets?: string[]; icon?: [SymbolKind, number] | PlanetId; min?: number }) {
    const size = o.size ?? 9.4;
    const edge = o.edge ?? C.gold;
    const icon = o.icon ?? (['nakshatras', 17] as [SymbolKind, number]);
    const inset = this.w > 320 ? 42 : 0;
    const paras = Array.isArray(o.body) ? o.body : [o.body];
    this.y += 2;
    this.panel(() => this.within(this.x + inset, this.w - inset, () => {
      if (o.label) this.label(o.label, { color: edge });
      if (o.title) this.para(o.title, { font: F.serifBold, size: 15.5, color: C.ink, leading: 1.14, after: 5 });
      paras.forEach((p, i) => this.para(p, { size, after: i < paras.length - 1 || o.bullets?.length ? size * 0.55 : 0 }));
      if (o.bullets?.length) this.bullets(o.bullets, { size, after: 0, mark: edge });
    }), {
      pad: 15, after: 14, min: o.min, fill: o.tint ?? C.paperDeep, edge: o.tint ? '#FFFFFF' : C.goldPale,
      under: (x, y) => {
        if (!inset) return;
        if (typeof icon === 'string') this.orb(icon, x + 29, y + 29, 14.5);
        else this.disc(x + 29, y + 29, 14.5, icon, { fill: edge });
      },
    });
  }

  table(cols: Column[], rows: Row[], o: { size?: number; zebra?: boolean; pad?: number } = {}) {
    const size = o.size ?? 8.8;
    const pad = o.pad ?? 5;
    const lh = size * 1.38;
    const total = this.w;
    const fixed = cols.reduce((s, c) => s + (c.width > 1 ? c.width : 0), 0);
    const frac = cols.reduce((s, c) => s + (c.width <= 1 ? c.width : 0), 0) || 1;
    const widths = cols.map((c) => (c.width > 1 ? c.width : ((total - fixed) * c.width) / frac));
    const orbR = 7;
    /** Room taken by the small pictures in front of a cell's words. */
    const lead = (c: Cell) => (c.orbs?.length ? c.orbs.length * (orbR * 2 - (c.orbs.length > 1 ? 1.5 : 0)) + 6 : 0) + (c.sign ? 17 : 0) + (c.dot ? 11 : 0);
    const header = () => {
      const h = lh + pad * 1.5;
      let cx = this.x;
      cols.forEach((c, i) => {
        const tx = c.align === 'right' ? cx + widths[i] - pad : c.align === 'center' ? cx + widths[i] / 2 : cx + pad;
        this.line(c.header.toUpperCase(), tx, this.y + pad * 0.8 + 1, { font: F.sansBold, size: Math.max(6.2, size - 2.2), color: C.gold, charSpace: 0.7, align: c.align });
        cx += widths[i];
      });
      this.y += h;
      this.stroke(C.goldMid, 1).pdf.line(this.x, this.y, this.x + total, this.y);
    };
    this.ensure(lh * 3 + pad * 4);
    header();
    rows.forEach((row, ri) => {
      const cells = row.map((r) => (typeof r === 'string' ? { text: r } as Cell : r));
      const wrapped = cells.map((c, i) => (c.text ? this.wrap(c.text, widths[i] - pad * 2 - lead(c), c.font ?? cols[i].font ?? F.sans, size) : []));
      const h = Math.max(Math.max(...wrapped.map((l) => l.length)) * lh + pad * 1.6, cells.some((c) => c.orbs?.length) ? orbR * 2 + 6 : 0);
      if (this.y + h > this.floor) { this.breakFrame(); header(); }
      if (o.zebra !== false && ri % 2 === 1) this.fill(C.paperDeep).opacity(0.75).pdf.rect(this.x, this.y, total, h, 'F');
      this.opacity(1);
      let cx = this.x;
      cells.forEach((c, i) => {
        if (c.fill) this.fill(c.fill).pdf.rect(cx, this.y, widths[i], h, 'F');
        const al = cols[i].align;
        const before = lead(c);
        const tw = before ? Math.max(0, ...wrapped[i].map((ln) => this.width(ln, c.font ?? cols[i].font ?? F.sans, size))) : 0;
        const mid = this.y + h / 2;
        let tx = cx + pad;
        if (before) {
          if (al === 'center') tx = cx + (widths[i] - before - tw + (c.text ? 0 : 6)) / 2;
          else if (al === 'right') tx = cx + widths[i] - pad - before - tw;
          for (const id of c.orbs ?? []) { this.orb(id, tx + orbR, mid, orbR); tx += orbR * 2 - (c.orbs!.length > 1 ? 1.5 : 0); }
          if (c.orbs?.length) tx += 6;
          if (c.sign) { this.glyph('signs', c.sign, tx + 6, mid, 12, C.gold, C.paper); tx += 17; }
          if (c.dot) { this.fill(c.dot).pdf.circle(tx + 3, mid, 3, 'F'); tx += 11; }
        } else if (al === 'right') tx = cx + widths[i] - pad;
        else if (al === 'center') tx = cx + widths[i] / 2;
        const y0 = mid - (wrapped[i].length * lh) / 2 + (lh - size) / 2;
        wrapped[i].forEach((ln, li) => this.line(ln, tx, y0 + li * lh, { font: c.font ?? cols[i].font ?? F.sans, size, color: c.color ?? C.body, align: before ? 'left' : al }));
        cx += widths[i];
      });
      this.stroke(C.rule, 0.4).pdf.line(this.x, this.y + h, this.x + total, this.y + h);
      this.y += h;
    });
    this.y += 14;
  }

  /** Label and value pairs on a row of small cards, `per` to a row. */
  facts(items: [string, string][], per = 3, o: { size?: number } = {}) {
    const size = o.size ?? 12.5;
    const gap = 8;
    const cw = (this.w - gap * (per - 1)) / per;
    for (let i = 0; i < items.length; i += per) {
      const row = items.slice(i, i + per);
      const wrapped = row.map(([, v]) => this.wrap(v, cw - 20, F.serifBold, size));
      const h = 24 + Math.max(...wrapped.map((l) => l.length)) * size * 1.18 + 7;
      this.ensure(h + gap);
      row.forEach(([k, v], j) => {
        void v;
        const x = this.x + j * (cw + gap);
        this.card(x, this.y, cw, h);
        this.fill(C.goldMid).pdf.roundedRect(x + 10, this.y - 0.8, 18, 1.6, 0.8, 0.8, 'F');
        this.line(k.toUpperCase(), x + 10, this.y + 9, { font: F.sansBold, size: 6.4, color: C.gold, charSpace: 0.9 });
        wrapped[j].forEach((ln, li) => this.line(ln, x + 10, this.y + 21 + li * size * 1.18, { font: F.serifBold, size, color: C.ink }));
      });
      this.y += h + gap;
    }
    this.y += 4;
  }

  /** Close a chapter that ends high on its page with a lotus, so the space below looks meant. */
  private tailpiece() {
    if (this.pageKinds[this.pageKinds.length - 1] !== 'interior' || this.y < MARGIN.top + 60) return;
    const room = this.floor - this.y;
    if (room < 90) return;
    const cx = PAGE.w / 2;
    const cy = this.y + Math.min(room / 2, 130);
    const size = Math.min(54, room * 0.32);
    this.glyph('nakshatras', 17, cx, cy, size, C.goldMid);
    this.stroke(C.goldMid, 0.6);
    for (const s of [-1, 1]) {
      this.pdf.line(cx + s * size * 0.8, cy + size * 0.16, cx + s * (size * 0.8 + 74), cy + size * 0.16);
      this.diamond(cx + s * (size * 0.8 + 80), cy + size * 0.16, 2, C.goldMid);
    }
  }

  /** A chapter opener: a picture across the top of the page with the title on it, then a short introduction. */
  chapter(o: { numeral: string; title: string; kicker: string; intro: string; art?: Img }) {
    this.tailpiece();
    this.toRecto();
    this.runningNow = o.title;
    this.newPage();
    this.pageKinds[this.pageKinds.length - 1] = 'opener';
    const bandH = 388;
    const b = this.bleed;
    this.fill(C.night).pdf.rect(-b, -b, PAGE.w + 2 * b, bandH + b, 'F');
    if (o.art) this.cover(o.art, 0, 0, PAGE.w, bandH);
    else this.stars(0, 0, PAGE.w, bandH, 140, C.starlight, o.title.length * 31);
    this.fill(C.goldMid).pdf.rect(-b, bandH, PAGE.w + 2 * b, 2.2, 'F');
    this.fill(C.goldLight).pdf.rect(-b, bandH + 3.6, PAGE.w + 2 * b, 0.6, 'F');
    const cx = PAGE.w / 2;
    const lines = this.wrap(o.title, PAGE.w - 120, F.serifBold, 46);
    const top = bandH - 34 - lines.length * 46;
    if (o.numeral) {
      const nw = this.width(o.numeral, F.serif, 25);
      this.line(o.numeral, cx, top - 60, { font: F.serif, size: 25, color: C.goldLight, align: 'center' });
      this.stroke(C.goldLight, 0.7);
      for (const s of [-1, 1]) {
        this.pdf.line(cx + s * (nw / 2 + 12), top - 48, cx + s * (nw / 2 + 62), top - 48);
        this.diamond(cx + s * (nw / 2 + 12), top - 48, 2.2, C.goldLight);
      }
    }
    this.line(o.kicker.toUpperCase(), cx, top - 20, { font: F.sansBold, size: 7.8, color: C.goldLight, charSpace: 2.4, align: 'center' });
    lines.forEach((ln, i) => this.line(ln, cx, top + i * 46, { font: F.serifBold, size: 46, color: '#FFFFFF', align: 'center' }));
    this.toc.push({ level: 1, title: o.title, page: this.page, numeral: o.numeral, art: o.art });
    this.y = bandH + 32;
    this.para(o.intro, { font: F.serifItalic, size: 14.5, color: C.ink, leading: 1.4, x: MARGIN.left + 22, width: CONTENT_W - 44, align: 'center', after: 12 });
    this.ornament(cx, this.y + 2, 34, C.goldMid);
    this.y += 24;
  }

  // ------------------------------------------------------------------ finishing

  /** Branding beside the folio, on the left or the right, cut short so it never runs into the page number. */
  /** The contents as bookmarks, for the side panel of a PDF reader. */
  private bookmarks() {
    const { outline } = this.real as unknown as { outline: { add: (parent: unknown, title: string, o: { pageNumber: number }) => unknown } };
    let chapter: unknown = null;
    for (const e of this.toc) {
      const item = outline.add(e.level === 1 ? null : chapter, printable(e.title), { pageNumber: e.page });
      if (e.level === 1) chapter = item;
    }
  }

  private footLine(full: string, y: number, right: boolean) {
    if (!full.trim()) return;
    const room = PAGE.w / 2 - 26 - MARGIN.left;
    const o = { font: F.sans, size: 6.4, color: C.muted } as const;
    let [text = '', ...rest] = this.wrap(full.trim(), room, o.font, o.size);
    if (rest.length) {
      while (text.length > 1 && this.width(`${text}...`, o.font, o.size) > room) text = text.slice(0, -1);
      text = `${text.trimEnd()}...`;
    }
    if (right) this.line(text, PAGE.w - MARGIN.right, y, { ...o, align: 'right' });
    else this.line(text, MARGIN.left, y, o);
  }

  /** Running headers and folios, drawn once the page count is known. */
  finish(skipFolioOn: number[] = []) {
    this.bookmarks();
    const n = this.page;
    for (let p = 1; p <= n; p++) {
      const kind = this.pageKinds[p - 1];
      if (kind === 'cover' || skipFolioOn.includes(p)) continue;
      const night = kind === 'night';
      this.pdf.setPage(p);
      if (kind === 'interior') {
        const top = 41;
        this.line(this.owner.toUpperCase(), MARGIN.left, top, { font: F.sansBold, size: 6.4, color: C.muted, charSpace: 1.3 });
        this.line((this.running[p - 1] || '').toUpperCase(), PAGE.w - MARGIN.right, top, { font: F.sansBold, size: 6.4, color: C.gold, charSpace: 1.3, align: 'right' });
      }
      if (kind !== 'full') {
        const fy = PAGE.h - 47;
        const dot = night ? C.goldLight : C.goldMid;
        this.diamond(PAGE.w / 2 - 17, fy + 5, 1.6, dot);
        this.diamond(PAGE.w / 2 + 17, fy + 5, 1.6, dot);
        this.line(String(p), PAGE.w / 2, fy, { font: F.serifBold, size: 11.5, color: night ? C.goldLight : C.ink, align: 'center' });
        if (this.footer && !night) {
          this.footLine(this.footer[0], fy + 2, false);
          this.footLine(this.footer[1], fy + 2, true);
        }
      }
    }
  }
}
