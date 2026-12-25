import type { ReportDoc } from '../doc';
import { C, F, MARGIN, PAGE } from '../theme';
import type { ReportContext } from '../types';
import type { Timeline } from '@vedic/timing';
import { paragraphs, type BookDraft } from './draft';

/** Everything a book chapter can draw from: the report's context plus the astrologer's draft. */
export interface BookContext extends ReportContext {
  draft: BookDraft;
  /** The astrologer's name, or '' when the book is not branded. */
  by: string;
  /** Chapter numeral by id, filled in as chapters are laid out (and known in advance for cross-references). */
  numerals: Record<string, string>;
  /** Timeline for the whole forecast span (the timing chapter gets a five-year slice of it). */
  forecast: Timeline | null;
  /** Works cited by the book's own chapters, gathered for the sources chapter. */
  cited: Map<string, string>;
}

/**
 * The embedded fonts are Latin subsets without the IAST accents (ā, ṣ, ṃ…).
 * Remedy texts quote Sanskrit in IAST, so fold those letters to plain ones rather than lose them.
 */
export const fold = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');

/** "Chapter IV" for a chapter that is in the book, or '' when it is not. */
export const see = (ctx: BookContext, id: string, words = 'see Chapter') => (ctx.numerals[id] ? `${words} ${ctx.numerals[id]}` : '');

/** The astrologer's note for a key, in their own voice: larger serif type on a card with their name. */
export function astrologerNote(doc: ReportDoc, ctx: BookContext, key: string, label?: string) {
  const paras = paragraphs(ctx.draft.notes[key]);
  if (!paras.length) return;
  doc.y += 4;
  doc.panel(() => {
    doc.label(label ?? (ctx.by ? `A note from ${ctx.by}` : 'Your astrologer\'s note'));
    paras.forEach((p, i) => doc.para(p, { font: F.serif, size: 12, leading: 1.46, color: C.ink, after: i < paras.length - 1 ? 7 : 0 }));
  }, { pad: 16, after: 14, edge: C.goldMid });
}

/** A page of ruled lines for the client's own notes. */
export function notesPage(doc: ReportDoc, title = 'Notes') {
  doc.plainPage();
  doc.line(title, PAGE.w / 2, MARGIN.top - 8, { font: F.serifItalic, size: 22, color: C.ink, align: 'center' });
  doc.ornament(PAGE.w / 2, MARGIN.top + 27, 34, C.goldMid);
  doc.stroke(C.rule, 0.5);
  for (let y = MARGIN.top + 54; y < PAGE.h - MARGIN.bottom; y += 24) doc.pdf.line(MARGIN.left, y, PAGE.w - MARGIN.right, y);
}

/** "Sources" line under a teaching section: the works it rests on, remembered for the sources chapter. */
export function sources(doc: ReportDoc, ctx: BookContext, refs: [string, string][]) {
  for (const [work, detail] of refs) if (!ctx.cited.has(work)) ctx.cited.set(work, detail);
  doc.para(`Sources: ${refs.map(([w, d]) => `${w}, ${d}`).join('; ')}.`, { size: 7.8, color: C.muted, after: 8 });
}

/** The big lesson heading used at the start of each "teaching" passage. */
export function lesson(doc: ReportDoc, title: string, kicker = 'The teaching') {
  doc.h2(title, { kicker, toc: true });
}

/** Paragraphs in the book's reading voice (larger serif than the report's body text), a touch smaller when that keeps them on the page. */
export function prose(doc: ReportDoc, texts: string[], o: { size?: number } = {}) {
  const base = o.size ?? 12.2;
  const set = (size: number) => { for (const t of texts) doc.para(t, { font: F.serif, size, leading: 1.47, color: C.body, after: 8 }); };
  // room for the line of sources that usually follows
  const fits = (size: number) => doc.height(() => set(size)) + 34 <= doc.room;
  set([base, base - 0.3, base - 0.6, base - 0.9].find(fits) ?? base);
}

/** Ruled lines for the reader's own words, down to the foot of the page. */
export function writeHere(doc: ReportDoc, label: string) {
  if (doc.room < 74) return;
  doc.y += 4;
  doc.label(label);
  doc.stroke(C.rule, 0.6);
  const foot = doc.y + doc.room - 4;
  for (let y = doc.y + 18; y <= foot; y += 23) doc.pdf.line(MARGIN.left, y, PAGE.w - MARGIN.right, y);
  doc.y = foot;
}
