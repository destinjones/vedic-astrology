import type { CSSProperties, KeyboardEvent, ReactNode } from 'react';
import { ART, sceneArt, type SceneName } from '../data/art';
import '../hero.css';

/** The painted night behind a page beside the main app, and the bar with the wheel across its top. */
export function PageBar({ children }: { children?: ReactNode }) {
  return (
    <>
      <div className="backdrop backdrop-cosmos" aria-hidden style={{ '--bg-desktop': `url("${ART.cosmosDesktop}")`, '--bg-mobile': `url("${ART.cosmosMobile}")` } as CSSProperties} />
      <div className="starfield" aria-hidden />
      <header className="topbar">
        <a className="brand" href={import.meta.env.BASE_URL}>
          <span className="brand-mark" aria-hidden />
          <p className="brand-title">Jyotisha Explorer</p>
        </a>
        <div className="topbar-actions">{children}</div>
      </header>
    </>
  );
}

/** The head of such a page: its title over a painting that comes in from the right. */
export function PageHero({ scene, eyebrow, title, children }: { scene: SceneName; eyebrow: string; title: string; children?: ReactNode }) {
  return (
    <section className="page-hero">
      <img key={scene} className="page-scene" src={sceneArt(scene)} srcSet={`${sceneArt(scene, true)} 800w, ${sceneArt(scene)} 1600w`} sizes="(max-width: 1320px) 100vw, 1290px" alt="" fetchPriority="high" />
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        {children && <div className="lede">{children}</div>}
      </div>
    </section>
  );
}

export interface PictureTab<T extends string> { id: T; label: string; scene: SceneName }

/** Tabs with a small picture of what each one opens. Arrow keys move between them. */
export function PictureTabs<T extends string>({ tabs, value, onChange, label, idPrefix, controls }: {
  tabs: readonly PictureTab<T>[]; value: T; onChange: (id: T) => void; label: string; idPrefix: string; controls?: string;
}) {
  const onKey = (e: KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const next = tabs[(i + d + tabs.length) % tabs.length];
    onChange(next.id);
    requestAnimationFrame(() => document.getElementById(`${idPrefix}-${next.id}`)?.focus());
  };
  return (
    <div className="picture-tabs" role="tablist" aria-label={label}>
      {tabs.map((t, i) => (
        <button key={t.id} id={`${idPrefix}-${t.id}`} type="button" role="tab" aria-selected={value === t.id} aria-controls={controls} tabIndex={value === t.id ? 0 : -1}
          className={value === t.id ? 'is-active' : ''} onClick={() => onChange(t.id)} onKeyDown={(e) => onKey(e, i)}>
          <img src={sceneArt(t.scene, true)} alt="" width={52} height={52} loading="lazy" decoding="async" />
          {t.label}
        </button>
      ))}
    </div>
  );
}
