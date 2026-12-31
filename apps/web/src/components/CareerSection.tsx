import { useMemo } from 'react';
import type { Chart as EngineChart } from '@vedic/engine';
import { CAREER_FIELDS, careerMatch, type CareerMatch } from '@vedic/consult';
import { grahaArt } from '../data/art';
import { PLANET_BY_ID, signInfo } from '../data/constants';
import { Medal, Orb } from './Orb';
import './career.css';

const RANK = ['Your best match', 'Also strong', 'Worth a look'];

function Why({ match }: { match: CareerMatch }) {
  return (
    <details className="cm-why">
      <summary>Why {PLANET_BY_ID[match.planet].name}?</summary>
      <ul>{match.reasons.map((r) => <li key={r.text}>{r.text} <small className="muted">{r.source}</small></li>)}</ul>
      <p className="muted">The classical list for {PLANET_BY_ID[match.planet].name}: {CAREER_FIELDS[match.planet].classical}.</p>
    </details>
  );
}

/** Which kinds of work suit this chart: the grahas the livelihood rules point to. */
export default function CareerSection({ chart, onTiming }: { chart: EngineChart; onTiming: () => void }) {
  const r = useMemo(() => careerMatch(chart), [chart]);

  return (
    <div className="cm">
      <ol className="cm-matches">
        {r.best.map((m, i) => {
          const f = CAREER_FIELDS[m.planet];
          const art = grahaArt(m.planet);
          return (
            <li key={m.planet} className={`cm-match${i === 0 ? ' is-top' : ''}`} style={{ '--glow': art.glow } as React.CSSProperties}>
              {i === 0 && <img className="cm-art" src={art.banner} srcSet={`${art.bannerSmall} 800w, ${art.banner} 1600w`} sizes="(max-width: 760px) 100vw, 1320px" alt="" loading="lazy" decoding="async" />}
              <div className="cm-body">
                <div className="cm-title">
                  <Orb id={m.planet} size={i === 0 ? 64 : 48} />
                  <div>
                    <small>{RANK[i]} · {PLANET_BY_ID[m.planet].name}</small>
                    <h4>{f.title}</h4>
                  </div>
                </div>
                <p>{f.thrives}</p>
                <ul className="cm-jobs">{f.jobs.map((j) => <li key={j}>{j}</li>)}</ul>
                <Why match={m} />
              </div>
            </li>
          );
        })}
      </ol>

      <div className="cm-pair">
        <section aria-labelledby="cm-chart-title">
          <h4 id="cm-chart-title">How strongly your chart points to each</h4>
          <ul className="cm-bars">
            {r.ranked.map((m) => (
              <li key={m.planet} style={{ '--glow': grahaArt(m.planet).glow } as React.CSSProperties}>
                <Orb id={m.planet} size={26} />
                <span>{CAREER_FIELDS[m.planet].title}</span>
                <i aria-hidden="true"><i style={{ width: `${m.share}%` }} /></i>
                <b>{m.share}%</b>
              </li>
            ))}
          </ul>
          <p className="muted cm-note">Compared with your own best match, not with other people. A low bar does not mean you cannot do that work.</p>
        </section>

        <section className="cm-style" aria-labelledby="cm-style-title">
          <h4 id="cm-style-title">How you like to work</h4>
          <Medal sign={r.tenthSign} size={96} />
          <p className="cm-style-text">{r.workStyle}</p>
          <p className="muted">{signInfo(r.tenthSign).name} is on your 10th house, the house of work.{r.nodes.length > 0 && ` ${r.nodes.join(' and ')} sits there too, which often draws people to new, foreign or unusual lines of work.`}</p>
          <button type="button" className="btn-ghost" onClick={onTiming}>See when work may improve →</button>
        </section>
      </div>

      <p className="muted cm-note">
        A traditional reading to think with, not career advice. It follows Phaladeepika chapter 5, Brihat Jataka chapter 10, the Jaimini Amatyakaraka and the Dasamsa chart; how much each counts is this app's choice. Parts of it change within minutes of birth time.
      </p>
    </div>
  );
}
