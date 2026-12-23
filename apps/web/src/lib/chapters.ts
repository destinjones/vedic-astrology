/**
 * The open chart is split into chapters so it is not one very long page. Every section stays in the
 * page (hidden sections keep their ids), so anything that jumps to a section reveals its chapter first.
 */
export const CHAPTERS = ['you', 'chart', 'play', 'timing', 'deeper'] as const;
export type ChapterId = (typeof CHAPTERS)[number];
/** 'all' shows every chapter on one page, for printing and for people who prefer to scroll. */
export type ChapterView = ChapterId | 'all';

const KEY = 'vedic.chapter';

export function loadChapter(): ChapterView {
  try {
    const c = localStorage.getItem(KEY);
    if (c === 'all' || (CHAPTERS as readonly string[]).includes(c ?? '')) return c as ChapterView;
  } catch { /* storage blocked */ }
  return 'you';
}

export function storeChapter(c: ChapterView) {
  try { localStorage.setItem(KEY, c); } catch { /* storage blocked */ }
}

let show: ((id: ChapterId) => void) | null = null;

export function onReveal(fn: ((id: ChapterId) => void) | null) { show = fn; }

/** Opens the chapter that holds `el`, if it is in one that is hidden. */
export function reveal(el: Element) {
  const id = el.closest<HTMLElement>('[data-chapter]')?.dataset.chapter as ChapterId | undefined;
  if (id) show?.(id);
}
