import { useEffect, useMemo, useState } from 'react';
import { GLOSSARY } from '../data/glossary';
import { loadFont } from '../i18n/fonts';

/** Every term, searchable, with its IAST and Devanagari spellings. */
export function GlossaryList() {
  const [q, setQ] = useState('');
  useEffect(() => loadFont('devanagari'), []);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const sorted = [...GLOSSARY].sort((a, b) => a.term.localeCompare(b.term));
    if (!s) return sorted;
    return sorted.filter((g) => [g.term, g.iast, g.deva, g.def, ...(g.match ?? [])].some((x) => x.toLowerCase().includes(s)));
  }, [q]);
  return (
    <section className="card glossary-page" aria-labelledby="gl-title">
      <div className="card-head">
        <h2 id="gl-title" className="learn-h2">{list.length} term{list.length === 1 ? '' : 's'}</h2>
        <label className="gl-search">
          <span className="sr-only">Search the glossary</span>
          <input type="search" placeholder="Search: nakshatra, नवांश, exalted…" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>
      <p className="muted">The same words are underlined in the readings: hover, tap or focus one to see what it means. <span className="sr-only" aria-live="polite">{list.length} shown.</span></p>
      <dl className="gl-list">
        {list.map((g) => (
          <div key={g.id} id={`term-${g.id}`}>
            <dt>
              <b>{g.term}</b>
              <span className="gl-deva" lang="sa">{g.deva}</span>
              <span className="gl-iast" lang="sa-Latn">{g.iast}</span>
            </dt>
            <dd>
              {g.literal && <i>“{g.literal}.” </i>}
              {g.def}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
