import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { SceneName } from '../data/art';
import { PageBar, PageHero, PictureTabs } from '../components/PageHead';
import { DisplaySettings } from '../components/DisplaySettings';
import { GlossaryList } from './GlossaryList';

const Primer = lazy(() => import('./Primer').then((m) => ({ default: m.Primer })));
const Quiz = lazy(() => import('./Quiz').then((m) => ({ default: m.Quiz })));
const RuleBuilder = lazy(() => import('./RuleBuilder').then((m) => ({ default: m.RuleBuilder })));

type Tab = 'primer' | 'glossary' | 'quiz' | 'builder';
const TABS: { id: Tab; label: string; scene: SceneName; title: string; blurb: string }[] = [
  { id: 'primer', label: 'Primer', scene: 'wheel', title: 'Read a chart in seven steps', blurb: 'Read a chart in the order an astrologer does: the lagna, the houses, the Moon, the grahas, the yogas and the dashas.' },
  { id: 'glossary', label: 'Glossary', scene: 'lotus', title: 'The words of Jyotisha', blurb: 'Every Sanskrit term the readings use, with IAST and Devanagari spellings.' },
  { id: 'quiz', label: 'Spot the yoga', scene: 'yoga', title: 'Spot the yoga', blurb: 'A real chart and four yogas. Find the one that forms, then see why.' },
  { id: 'builder', label: 'Rule builder', scene: 'varga', title: 'Write your own yoga', blurb: 'Write your own yoga as conditions, test it on charts and export it as TypeScript.' },
];
const tabFromHash = (): Tab => {
  const h = location.hash.replace('#', '').split('&')[0];
  return TABS.find((t) => t.id === h)?.id ?? 'primer';
};

export default function LearnApp() {
  const [tab, setTab] = useState<Tab>(tabFromHash);
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    const on = () => setTab(tabFromHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const go = (t: Tab) => { history.replaceState(null, '', `#${t}`); setTab(t); };
  const current = TABS.find((t) => t.id === tab)!;

  return (
    <div className="app learn-app">
      <a className="skip-link" href="#learn-main">Skip to the lesson</a>
      <PageBar>
        <DisplaySettings showChartTable />
        <a className="btn-ghost" href={`${import.meta.env.BASE_URL}app/`}>Birth chart</a>
      </PageBar>
      <PageHero scene={current.scene} eyebrow="Learn to read a chart" title={current.title}>{current.blurb}</PageHero>
      <PictureTabs tabs={TABS} value={tab} onChange={go} label="Lessons" idPrefix="learn-tab" controls="learn-main" />

      <main id="learn-main" ref={main} role="tabpanel" aria-labelledby={`learn-tab-${tab}`} tabIndex={-1}>
        <Suspense fallback={<div className="card tools-loading">Loading…</div>}>
          {tab === 'primer' && <Primer />}
          {tab === 'glossary' && <GlossaryList />}
          {tab === 'quiz' && <Quiz />}
          {tab === 'builder' && <RuleBuilder />}
        </Suspense>
      </main>

      <footer className="foot muted">
        <p>Astrology is a traditional practice, not a science. These lessons teach how the classical method works; nothing here is medical, legal or financial advice. Everything is calculated in your browser.</p>
      </footer>
    </div>
  );
}
