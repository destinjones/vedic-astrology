import { describe, expect, it } from 'vitest';
import { LOCALE_CODES } from '@vedic/i18n';
import en from '../src/i18n/messages/en';

type Tree = { [k: string]: string | Tree };
const isPlural = (v: unknown): v is Record<string, string> =>
  !!v && typeof v === 'object' && typeof (v as Record<string, unknown>).other === 'string';

/** Every message key, with a plural group ({ one, other, ... }) counted as one key. */
function keys(tree: Tree, prefix = ''): Map<string, unknown> {
  const out = new Map<string, unknown>();
  for (const [k, v] of Object.entries(tree)) {
    if (typeof v === 'string' || isPlural(v)) out.set(prefix + k, v);
    else for (const [kk, vv] of keys(v, `${prefix}${k}.`)) out.set(kk, vv);
  }
  return out;
}
const placeholders = (v: unknown) =>
  [...new Set([...(isPlural(v) ? v.other : String(v)).matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();

const english = keys(en as unknown as Tree);
const others = LOCALE_CODES.filter((c) => c !== 'en');

describe('interface translations', () => {
  it.each(others)('%s translates every interface string, using only {placeholders} the English text fills in', async (code) => {
    const mod = await import(`../src/i18n/messages/${code}.ts`);
    const local = keys((mod.default ?? Object.values(mod)[0]) as Tree);
    const missing = [...english.keys()].filter((k) => !local.has(k));
    expect(missing, `${code} falls back to English for these`).toEqual([]);
    // A translation may write a value out (Spanish says "español" instead of {language}), but a
    // placeholder the English text does not fill would show up on the page as literal {braces}.
    const unknown = [...english].filter(([k, v]) => local.has(k) && placeholders(local.get(k)).some((p) => !placeholders(v).includes(p))).map(([k]) => k);
    expect(unknown, `${code} uses {placeholders} that are never filled in for these`).toEqual([]);
  });
});
