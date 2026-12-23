import { useMemo, useState } from 'react';
import type { Chart, PlanetId } from '../types/chart';
import { useI18n } from '../i18n';
import { grahaArt } from '../data/art';
import { PLANETS } from '../data/constants';
import { HOUSE_AREA, ordinal, PLANET_ROLE } from '../lib/plain';
import './overview.css';

interface Question { ask: string; options: string[]; answer: number; why: string; planet: PlanetId }

/** A small seeded generator, so one chart always gets the same game for a given round. */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

function shuffle<T>(list: T[], next: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Five questions about this chart: where planets sit, and what planets and houses stand for. */
export function Quiz({ chart }: { chart: Chart }) {
  const { v } = useI18n();
  const [round, setRound] = useState(0);
  const [at, setAt] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [score, setScore] = useState(0);

  const questions = useMemo<Question[]>(() => {
    const next = rng(Math.round(chart.ascendant.longitude * 1000) + round * 7919);
    const make = (p: PlanetId, kind: number): Question => {
      const pos = chart.planets.find((x) => x.id === p)!;
      const name = v.planets[p].name;
      const pick = (right: string, pool: string[]) => {
        const options = shuffle([right, ...shuffle(pool.filter((x) => x !== right), next).slice(0, 3)], next);
        return { options, answer: options.indexOf(right) };
      };
      if (kind === 0) return { planet: p, ask: `Which sign is your ${name} in?`, ...pick(v.signs[pos.sign - 1], [...v.signs]), why: `Your ${name} is in ${v.signs[pos.sign - 1]}.` };
      if (kind === 1) return { planet: p, ask: `Which part of life does your ${name} light up?`, ...pick(HOUSE_AREA[pos.house - 1], HOUSE_AREA), why: `It sits in your ${ordinal(pos.house)} house: ${HOUSE_AREA[pos.house - 1]}.` };
      return { planet: p, ask: `What does ${name} stand for in any chart?`, ...pick(PLANET_ROLE[p].about, PLANETS.map((x) => PLANET_ROLE[x.id].about)), why: `${name} covers ${PLANET_ROLE[p].about}.` };
    };
    return shuffle(PLANETS.map((p) => p.id), next).slice(0, 5).map((p, i) => make(p, i % 3));
  }, [chart, round, v]);

  const q = questions[at];
  const finished = at >= questions.length;
  const restart = () => { setRound((r) => r + 1); setAt(0); setChosen(null); setScore(0); };

  return (
    <section className="card quiz" id="quiz">
      <div className="card-head"><h3>How well do you know your sky?</h3><span className="muted">{finished ? `${score} of ${questions.length}` : `question ${at + 1} of ${questions.length} · ${score} right`}</span></div>
      {finished ? (
        <div className="quiz-end" role="status">
          <div className={score >= 4 ? 'quiz-stars is-win' : 'quiz-stars'} aria-hidden>{'★'.repeat(score)}{'☆'.repeat(questions.length - score)}</div>
          <p className="ov-big">{score === 5 ? 'Perfect. You read your own chart like an astrologer.' : score >= 3 ? 'Nicely done. Your planets are becoming familiar.' : 'A fresh sky to learn. Tap around your planets and try again.'}</p>
          <button type="button" className="btn-primary" onClick={restart}>Play again</button>
        </div>
      ) : (
        <>
          <p className="quiz-ask">
            <img src={grahaArt(q.planet).image} alt="" width={56} height={56} />
            {q.ask}
          </p>
          <div className="quiz-options">
            {q.options.map((o, i) => (
              <button key={o} type="button" aria-pressed={chosen === i}
                className={chosen === null ? '' : i === q.answer ? 'is-right' : i === chosen ? 'is-wrong' : 'is-dim'}
                onClick={() => { if (chosen !== null) return; setChosen(i); if (i === q.answer) setScore((s) => s + 1); }}>
                {chosen !== null && i === q.answer ? '✓ ' : chosen === i ? '✕ ' : ''}{o}
              </button>
            ))}
          </div>
          <div className="quiz-foot" role="status">
            {chosen !== null && (
              <>
                <span>{chosen === q.answer ? 'Yes! ' : 'Not quite. '}{q.why}</span>
                <button type="button" className="btn-primary" onClick={() => { setAt(at + 1); setChosen(null); }}>{at + 1 === questions.length ? 'See my score' : 'Next'}</button>
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
