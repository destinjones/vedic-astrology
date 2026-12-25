import { useEffect, useState } from 'react';
import type { KootaResult, ManglikComparison, ManglikSide, MatchPerson, MatchResult, PoruthamResult } from '@vedic/interpretations';
import type { JaiminiMatch } from '@vedic/jaimini';
import type { Engine, MuhurtaNatal } from '@vedic/engine';
import type { BirthInput } from '../types/chart';
import { readLastChart, readVisit, writeVisit } from '../lib/lastChart';
import { BirthForm } from '../components/BirthForm';
import { computeChart } from '../engine';
import { grahaArt } from '../data/art';
import { CardScene, Medal } from '../components/Orb';
import { JaiminiPanel, PoruthamPanel, TraditionsCard, WeddingDates } from './Traditions';
import { TrustFooter } from '../trust/TrustFooter';
import { PageBar, PageHero } from '../components/PageHead';

type Seat = 'a' | 'b';

const SAMPLE: Record<Seat, BirthInput> = {
  a: { name: 'Arjun', date: '1990-08-15', time: '06:30', place: 'New Delhi, India', latitude: 28.6139, longitude: 77.209, timezone: 'Asia/Kolkata', ayanamsa: 'lahiri' },
  b: { name: 'Meera', date: '1992-03-02', time: '18:10', place: 'Mumbai, India', latitude: 19.076, longitude: 72.8777, timezone: 'Asia/Kolkata', ayanamsa: 'lahiri' },
};
const BLANK: BirthInput = { name: '', date: '', time: '', place: '', latitude: NaN, longitude: NaN, timezone: '', ayanamsa: 'lahiri' };

const STORE_KEY = 'vedic.match';

function loadPeople(): Record<Seat, BirthInput | null> {
  try {
    const v = readVisit(STORE_KEY) as Partial<Record<Seat, BirthInput | null>> | null;
    if (v) return { a: v.a ?? null, b: v.b ?? null };
    const last = readLastChart() as BirthInput | null;
    if (last) return { a: last, b: null };
  } catch { /* storage unavailable */ }
  return { a: null, b: null };
}

interface Extra {
  porutham: PoruthamResult;
  jaimini: JaiminiMatch;
  engine: Engine;
  natals: [MuhurtaNatal, MuhurtaNatal];
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const label = (p: BirthInput | null, seat: Seat) => p?.name?.trim() || (seat === 'a' ? 'Partner 1' : 'Partner 2');

export default function MatchApp() {
  const [people, setPeople] = useState(loadPeople);
  const [editing, setEditing] = useState<Seat | null>(() => (loadPeople().a ? (loadPeople().b ? null : 'b') : 'a'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MatchResult | null>(null);
  const [extra, setExtra] = useState<Extra | null>(null);

  useEffect(() => {
    writeVisit(STORE_KEY, people);
  }, [people]);

  const match = async (p: Record<Seat, BirthInput | null>) => {
    if (!p.a || !p.b) return;
    setBusy(true);
    setError(null);
    try {
      const [ca, cb, lib, jl] = await Promise.all([computeChart(p.a), computeChart(p.b), import('@vedic/interpretations'), import('@vedic/jaimini')]);
      if (!ca.engineContext || !cb.engineContext) throw new Error('The ephemeris engine did not load, so the Moon positions are not exact enough to match. Please reload and try again.');
      const A = lib.fromEngineChart(ca.engineContext.chart), B = lib.fromEngineChart(cb.engineContext.chart);
      const ec = ca.engineContext.chart, ecb = cb.engineContext.chart;
      const names = { a: label(p.a, 'a'), b: label(p.b, 'b') };
      setResult(lib.matchCharts(A, B));
      setExtra({
        porutham: lib.porutham(A, B),
        jaimini: jl.jaiminiMatch(jl.inputFromChart(ec), jl.inputFromChart(ecb), names),
        engine: ca.engineContext.engine,
        natals: [
          { label: names.a, moonNakshatra: ec.planets.moon.nakshatra, moonSign: ec.planets.moon.sign, lagnaSign: ec.ascendant.sign },
          { label: names.b, moonNakshatra: ecb.planets.moon.nakshatra, moonSign: ecb.planets.moon.sign, lagnaSign: ecb.ascendant.sign },
        ],
      });
      requestAnimationFrame(() => document.getElementById('result')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setResult(null);
      setExtra(null);
    } finally {
      setBusy(false);
    }
  };

  // /match/#sample runs the sample couple straight away
  useEffect(() => {
    if (location.hash === '#sample') { setPeople(SAMPLE); setEditing(null); void match(SAMPLE); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = (seat: Seat, input: BirthInput) => {
    const next = { ...people, [seat]: input };
    setPeople(next);
    setResult(null);
    const other: Seat = seat === 'a' ? 'b' : 'a';
    if (!next[other]) setEditing(other);
    else { setEditing(null); void match(next); }
  };
  const swap = () => {
    const next = { a: people.b, b: people.a };
    setPeople(next);
    setEditing(null);
    if (result) void match(next);
  };
  const sample = () => { setPeople(SAMPLE); setEditing(null); void match(SAMPLE); };

  return (
    <div className="app match-app">
      <PageBar><a className="btn-ghost" href={`${import.meta.env.BASE_URL}app/`}>Birth chart</a></PageBar>
      <PageHero scene="yoga" eyebrow="Ashtakoota guna milan" title="Will you be good together?">
        Kundali matching reads both Moons through the eight classical kootas, thirty-six gunas in all, and explains every score.
        Then it compares Mars in both charts for Manglik dosha, reads the South Indian poruthams and the Jaimini marriage points,
        and finds wedding dates that suit you both.
      </PageHero>

      <section className="match-people">
        {(['a', 'b'] as Seat[]).map((seat) => (
          <div key={seat} className={`card person-card ${editing === seat ? 'is-editing' : ''}`}>
            <div className="card-head">
              <h3>{label(people[seat], seat)}</h3>
              <span className="seat-tag">{seat === 'a' ? 'groom’s seat' : 'bride’s seat'}</span>
            </div>
            {editing === seat ? (
              <BirthForm
                key={seat + (people[seat]?.date ?? '')}
                initial={people[seat] ?? BLANK}
                busy={busy}
                submitLabel={people[seat === 'a' ? 'b' : 'a'] ? 'Save and match' : `Save ${seat === 'a' ? 'partner 1' : 'partner 2'}`}
                onSubmit={(i) => save(seat, i)}
              />
            ) : people[seat] ? (
              <div className="person-summary">
                <p><b>{people[seat]!.date}</b> at <b>{people[seat]!.time}</b></p>
                <p className="muted">{people[seat]!.place || `${people[seat]!.latitude}, ${people[seat]!.longitude}`}</p>
                {result && <PersonMoon r={result} seat={seat} />}
                <button className="btn-ghost" onClick={() => setEditing(seat)}>Edit</button>
              </div>
            ) : (
              <div className="person-summary">
                <p className="muted">No birth details yet.</p>
                <button className="btn-ghost" onClick={() => setEditing(seat)}>Add birth details</button>
              </div>
            )}
          </div>
        ))}
      </section>

      <div className="match-actions">
        <button className="btn-primary" disabled={busy || !people.a || !people.b} onClick={() => match(people)}>
          {busy ? 'Matching…' : 'Match these charts'}
        </button>
        <button className="btn-ghost" disabled={busy || !people.a || !people.b} onClick={swap} title="The classical tables seat one person as groom and one as bride">Swap seats</button>
        <button className="btn-ghost" disabled={busy} onClick={sample}>Try a sample couple</button>
      </div>
      {error && <p className="form-error match-error" role="alert">{error}</p>}

      {result && <Result r={result} extra={extra} place={people.b} names={{ a: label(people.a, 'a'), b: label(people.b, 'b') }} />}

      <footer className="foot muted">
        <p>Sidereal zodiac · {people.a?.ayanamsa ?? 'lahiri'} ayanamsa · North Indian Ashtakoota tables</p>
        <p>Matching is a traditional practice, not a science, and a score cannot tell you whether a relationship will work. Use it for reflection and conversation, never as the only reason for a decision.</p>
        <p>Both sets of birth details stay in this browser. Free software under <a href="https://github.com/destinjones/vedic-astrology/blob/main/LICENSE">AGPL-3.0</a>: <a href="https://github.com/destinjones/vedic-astrology">get the source</a>.</p>
        <TrustFooter />
      </footer>
    </div>
  );
}

function PersonMoon({ r, seat }: { r: MatchResult; seat: Seat }) {
  const p = r[seat];
  return (
    <dl className="moon-facts">
      <div className="has-medal"><Medal sign={p.moonSign} size={54} /><dt>Moon sign</dt><dd>{p.moonSignName}</dd></div>
      <div className="has-medal"><Medal star={p.nakshatra} size={54} /><dt>Birth star</dt><dd>{p.nakshatraName} {p.pada}</dd></div>
      <div><dt>Gana</dt><dd>{p.gana}</dd></div>
      <div><dt>Nadi</dt><dd>{p.nadi}</dd></div>
      <div><dt>Yoni</dt><dd>{p.yoni}</dd></div>
      <div><dt>Varna</dt><dd>{p.varna}</dd></div>
    </dl>
  );
}

/** One of the two in the picture above the score: the medallion of their birth star. */
function Partner({ p, name }: { p: MatchPerson; name: string }) {
  return (
    <figure className="couple-one">
      <Medal star={p.nakshatra} size={148} />
      <figcaption><b>{name}</b><span>{p.nakshatraName} · {p.moonSignName}</span></figcaption>
    </figure>
  );
}

const BAND_TONE: Record<MatchResult['band'], string> = { excellent: 'good', very_good: 'good', acceptable: 'mid', not_recommended: 'bad' };

function Result({ r, extra, place, names }: { r: MatchResult; extra: Extra | null; place: BirthInput | null; names: Record<Seat, string> }) {
  const tone = BAND_TONE[r.band];
  return (
    <main id="result" className="match-result">
      <section className={`card score-card tone-${tone}`}>
        <CardScene name="yoga" wide />
        <div className="couple">
          <Partner p={r.a} name={names.a} />
          <ScoreDial total={r.total} adjusted={r.adjustedTotal} tone={tone} />
          <Partner p={r.b} name={names.b} />
        </div>
        <div className="score-copy">
          <h2>{r.bandLabel}</h2>
          <p>{r.summary}</p>
          <div className="band-scale" aria-hidden>
            {[['0–17', 'bad', r.total < 18], ['18–24', 'mid', r.total >= 18 && r.total < 25], ['25–32', 'good', r.total >= 25 && r.total < 33], ['33–36', 'good', r.total >= 33]].map(([t, c, on]) => (
              <span key={t as string} className={`band-step tone-${c} ${on ? 'is-on' : ''}`}>{t as string}</span>
            ))}
          </div>
        </div>
      </section>

      {extra && <TraditionsCard r={r} p={extra.porutham} j={extra.jaimini} />}

      <section className="card" id="kootas">
        <div className="card-head">
          <h3>The eight kootas</h3>
          <span className="muted">click any koota for what it means and why you scored it</span>
        </div>
        <div className="koota-list">
          {r.kootas.map((k) => <KootaRow key={k.id} k={k} names={names} />)}
        </div>
      </section>

      {r.doshas.length > 0 && (
        <section className="card">
          <div className="card-head"><h3>Koota doshas</h3><span className="muted">and the classical exceptions</span></div>
          <div className="dosha-grid">
            {r.doshas.map((d) => (
              <article key={d.id} className={`dosha-card ${d.cancelled ? 'is-cancelled' : 'is-active'}`}>
                <header>
                  <h4>{d.name}</h4>
                  <span className={`chip ${d.cancelled ? 'chip-good' : 'chip-bad'}`}>{d.cancelled ? 'cancelled' : 'active'}</span>
                </header>
                {d.cancellations.length > 0 ? (
                  <ul>{d.cancellations.map((c) => <li key={c}>{c[0].toUpperCase() + c.slice(1)}.</li>)}</ul>
                ) : (
                  <p className="muted">None of the classical exceptions apply to this pair.</p>
                )}
                <p className="dosha-note">{d.note}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      <ManglikPanel m={r.manglik} names={names} />

      {extra && <PoruthamPanel p={extra.porutham} names={names} />}
      {extra && <JaiminiPanel j={extra.jaimini} names={names} />}
      {extra && place && (
        <WeddingDates engine={extra.engine} natals={extra.natals} place={{ name: place.place, latitude: place.latitude, longitude: place.longitude, timezone: place.timezone }} />
      )}

      <section className="card notes-card">
        <h3>Reading the score wisely</h3>
        <ul>{r.notes.map((n) => <li key={n}>{n}</li>)}</ul>
      </section>
    </main>
  );
}

function ScoreDial({ total, adjusted, tone }: { total: number; adjusted: number; tone: string }) {
  const R = 78, C = 2 * Math.PI * R;
  const frac = total / 36;
  const adj = adjusted / 36;
  return (
    <div className="score-dial">
      <svg viewBox="0 0 200 200" role="img" aria-label={`${fmt(total)} of 36 gunas`}>
        <defs>
          <linearGradient id="dial-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffe9b4" />
            <stop offset="1" stopColor={`var(--${tone})`} />
          </linearGradient>
          <radialGradient id="dial-face"><stop offset="0" stopColor="#2c2262" /><stop offset="1" stopColor="#120d36" /></radialGradient>
        </defs>
        <circle cx="100" cy="100" r={R - 7} fill="url(#dial-face)" />
        <circle cx="100" cy="100" r={R} className="dial-track" />
        {adjusted > total && (
          <circle cx="100" cy="100" r={R} className="dial-adjusted" strokeDasharray={`${C * adj} ${C}`} transform="rotate(-90 100 100)" />
        )}
        <circle cx="100" cy="100" r={R} className="dial-fill" stroke="url(#dial-grad)" strokeDasharray={`${C * frac} ${C}`} transform="rotate(-90 100 100)" />
        {Array.from({ length: 36 }, (_, i) => {
          const a = (i / 36) * 2 * Math.PI - Math.PI / 2;
          const r1 = R + 12, r2 = R + (i % 9 === 0 ? 20 : 16);
          return <line key={i} x1={100 + r1 * Math.cos(a)} y1={100 + r1 * Math.sin(a)} x2={100 + r2 * Math.cos(a)} y2={100 + r2 * Math.sin(a)} className={i < total ? 'dial-tick on' : 'dial-tick'} />;
        })}
        <text x="100" y="98" className="dial-num">{fmt(total)}</text>
        <text x="100" y="124" className="dial-sub">of 36 gunas</text>
      </svg>
      {adjusted > total && <p className="dial-adj">{fmt(adjusted)} with cancellations counted</p>}
    </div>
  );
}

/** A small line drawing for each koota: steps, a magnet, a star, a paw, two friends, a flame, a wheel, a pulse. */
const KOOTA_ICON: Record<KootaResult['id'], string> = {
  varna: 'M3 20h4.5v-4.5H12v-4.5h4.5V6.5H21M3 20h18V6.5',
  vashya: 'M6 4v8a6 6 0 0 0 12 0V4M6 4h4v8a2 2 0 0 0 4 0V4h4M6 8h4M14 8h4',
  tara: 'M12 3c.7 5.4 3.6 8.3 9 9-5.4.7-8.3 3.6-9 9-.7-5.4-3.6-8.3-9-9 5.4-.7 8.3-3.6 9-9Z',
  yoni: 'M12 12.5c2.8 0 5 2.4 5 4.7 0 1.8-1.3 2.8-2.7 2.8-1 0-1.5-.5-2.3-.5s-1.3.5-2.3.5C8.3 20 7 19 7 17.2c0-2.3 2.2-4.7 5-4.7ZM5.2 12.8a1.5 2 0 1 0 0-4 1.5 2 0 0 0 0 4ZM9.3 8.6a1.5 2.1 0 1 0 0-4.2 1.5 2.1 0 0 0 0 4.2ZM14.7 8.6a1.5 2.1 0 1 0 0-4.2 1.5 2.1 0 0 0 0 4.2ZM18.8 12.8a1.5 2 0 1 0 0-4 1.5 2 0 0 0 0 4Z',
  graha_maitri: 'M9 17a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11ZM15 18a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11Z',
  gana: 'M12 3c.5 3.5 5.5 5.5 5.5 11a5.5 5.5 0 0 1-11 0c0-2 .9-3.5 2-4.5.2 1.5.8 2.3 1.7 2.8C10 9 10.5 5.5 12 3Z',
  bhakoot: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM12 3v6M12 15v6M3 12h6M15 12h6M5.6 5.6l4.3 4.3M14.1 14.1l4.3 4.3M18.4 5.6l-4.3 4.3M9.9 14.1l-4.3 4.3',
  nadi: 'M2.5 12.5H7l2-6 4 12 2.5-8.5 1.5 2.5h4.5',
};

function KootaRow({ k, names }: { k: KootaResult; names: Record<Seat, string> }) {
  const pct = (k.points / k.max) * 100;
  const tone = k.quality === 'full' || k.quality === 'good' ? 'good' : k.quality === 'partial' ? 'mid' : 'bad';
  return (
    <details className={`koota tone-${tone}`}>
      <summary>
        <svg className="koota-icon" viewBox="0 0 24 24" aria-hidden><path d={KOOTA_ICON[k.id]} /></svg>
        <span className="koota-name">
          <b>{k.name}</b>
          <small>{k.gloss}</small>
        </span>
        <span className="koota-pair" aria-hidden>{k.values.a}<i />{k.values.b}</span>
        <span className="koota-bar" aria-hidden>
          {Array.from({ length: k.max }, (_, i) => (
            <span key={i} className="koota-seg" style={{ '--fill': `${Math.max(0, Math.min(1, k.points - i)) * 100}%` } as React.CSSProperties} />
          ))}
        </span>
        <span className="koota-pts mono" aria-label={`${fmt(k.points)} of ${k.max}`}>
          <b>{fmt(k.points)}</b>/{k.max}
        </span>
        <span className="sr-only">{Math.round(pct)}%</span>
      </summary>
      <div className="koota-body">
        <div className="koota-values">
          <div><small>{names.a}</small><b>{k.values.a}</b></div>
          <span aria-hidden>⟷</span>
          <div><small>{names.b}</small><b>{k.values.b}</b></div>
        </div>
        <p className="koota-explain">{k.explanation}</p>
        {k.dosha && (
          <p className={`koota-dosha ${k.dosha.cancelled ? 'is-cancelled' : ''}`}>
            <b>{k.dosha.name}</b> {k.dosha.cancelled ? `is cancelled: ${k.dosha.cancellations.join('; ')}.` : 'is active, with no classical exception for this pair.'}
          </p>
        )}
        <h4>About {k.name}</h4>
        <p className="muted">{k.about}</p>
        <p className="koota-area">Governs {k.area}.</p>
      </div>
    </details>
  );
}

const STATUS_TONE: Record<ManglikComparison['status'], string> = { neither: 'good', both: 'good', balanced: 'mid', mismatch: 'bad' };

function ManglikPanel({ m, names }: { m: ManglikComparison; names: Record<Seat, string> }) {
  const tone = STATUS_TONE[m.status];
  return (
    <section className="card manglik-card">
      <div className="card-head">
        <h3>Manglik comparison</h3>
        <span className={`chip chip-${tone}`}>{m.status === 'neither' ? 'no dosha' : m.status === 'both' ? 'matched' : m.status}</span>
      </div>
      <div className="manglik-head">
        <img src={grahaArt('mars').image} alt="Mangala, Mars" className="manglik-art" loading="lazy" />
        <div>
          <h4>{m.headline}</h4>
          <p>{m.summary}</p>
        </div>
      </div>
      <div className="manglik-sides">
        <ManglikColumn side={m.a} name={names.a} />
        <ManglikColumn side={m.b} name={names.b} />
      </div>
      <p className="muted manglik-rule">Manglik houses are the 1st, 2nd, 4th, 7th, 8th and 12th, counted from the ascendant, the Moon and Venus. A malefic (Mars, Saturn, Rahu or Ketu) in the same houses of the partner’s chart balances the dosha.</p>
    </section>
  );
}

function ManglikColumn({ side, name }: { side: ManglikSide; name: string }) {
  const H = [1, 2, 4, 7, 8, 12];
  const cell = (label: string, h: number) => (
    <div className={`mars-from ${H.includes(h) ? 'is-hit' : ''}`}>
      <small>from {label}</small>
      <b>{h}</b>
    </div>
  );
  const verdict = side.manglik ? (side.dosha.severity === 'high' ? 'Manglik (strong)' : side.dosha.severity === 'moderate' ? 'Manglik' : 'Mildly Manglik') : side.marsInManglikHouse ? 'Cancelled in own chart' : 'Not Manglik';
  return (
    <div className="manglik-col">
      <header>
        <b>{name}</b>
        <span className={`chip ${side.manglik ? 'chip-bad' : side.marsInManglikHouse ? 'chip-mid' : 'chip-good'}`}>{verdict}</span>
      </header>
      <p className="muted small">Mars’ house</p>
      <div className="mars-grid">
        {cell('lagna', side.marsFrom.ascendant)}
        {cell('Moon', side.marsFrom.moon)}
        {cell('Venus', side.marsFrom.venus)}
      </div>
      <p className="small">{side.dosha.reason}</p>
      {side.dosha.cancellations.length > 0 && (
        <>
          <p className="muted small">Cancellations in this chart</p>
          <ul className="small">{side.dosha.cancellations.map((c) => <li key={c}>{c}</li>)}</ul>
        </>
      )}
      {side.balancingMalefics.length > 0 && (
        <>
          <p className="muted small">Malefics that can balance a Manglik partner</p>
          <ul className="small">{side.balancingMalefics.map((c) => <li key={c}>{c}</li>)}</ul>
        </>
      )}
    </div>
  );
}
