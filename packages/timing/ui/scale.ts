/** Colour + formatting helpers for the timing UI. */
import type { Planet, Tone } from '../src/types';

/**
 * Diverging colour for a score from -100 to 100: supportive, neutral, demanding. It is mixed from the
 * page's own --good, --mid and --bad, so the dashboard follows whatever palette it sits in. `most` caps
 * the strength, for fills that carry a label.
 */
export function scoreColor(score: number, most = 1): string {
  const t = Math.round(Math.min(1, Math.abs(score) / 60) * most * 100);
  return `color-mix(in srgb, var(${score >= 0 ? '--good' : '--bad'}) ${t}%, var(--vt-mid))`;
}
/** The strongest fill a label stays readable on. */
export const LABELLED = 0.6;

/** One hue from faint to strong for counts (ashtakavarga), and the ink that reads on it. t is 0 to 1. */
export const seqColor = (t: number) => `color-mix(in srgb, var(--seq-hi) ${Math.round(Math.max(0, Math.min(1, t)) * 100)}%, var(--seq-lo))`;
/** Near the middle of the scale only this split keeps both inks above 4.5 to 1. */
export const seqInk = (t: number) => (t > 0.49 ? 'var(--seq-ink-hi)' : 'var(--seq-ink-lo)');

/** Fixed categorical slot per retrograding planet (entity, never rank). */
export const PLANET_COLOR: Partial<Record<Planet, string>> = {
  Mercury: 'var(--series-3)', Venus: 'var(--series-5)', Mars: 'var(--series-2)', Jupiter: 'var(--series-4)', Saturn: 'var(--series-1)',
};

export const TONE_LABEL: Record<Tone, { label: string; icon: string }> = {
  excellent: { label: 'Excellent', icon: '▲▲' },
  good: { label: 'Favourable', icon: '▲' },
  mixed: { label: 'Mixed', icon: '●' },
  challenging: { label: 'Challenging', icon: '▼' },
  difficult: { label: 'Difficult', icon: '▼▼' },
};

export const GLYPH: Record<Planet, string> = {
  Sun: '☉', Moon: '☽', Mars: '♂', Mercury: '☿', Jupiter: '♃', Venus: '♀', Saturn: '♄', Rahu: '☊', Ketu: '☋',
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const fmtDate = (d: Date | null | undefined) => (d ? `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}` : '—');
export const fmtMonth = (d: Date) => `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
export const fmtRange = (a: Date | null, b: Date | null) => `${fmtDate(a)} – ${fmtDate(b)}`;
export const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);
