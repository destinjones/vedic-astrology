import { CHAPTERS, type ChapterView } from '../lib/chapters';
import { useI18n } from '../i18n';
import './chapters.css';

const ICONS: Record<ChapterView, string> = { you: '✦', chart: '◈', play: '◉', timing: '◷', deeper: '❖', all: '≡' };

export function ChapterNav({ value, onChange }: { value: ChapterView; onChange: (c: ChapterView) => void }) {
  const { t } = useI18n();
  return (
    <nav className="chapter-nav" aria-label={t('chapters.label')}>
      {([...CHAPTERS, 'all'] as ChapterView[]).map((c) => (
        <button key={c} type="button" data-go={c} className={c === value ? 'is-active' : ''} aria-current={c === value ? 'page' : undefined} onClick={() => onChange(c)}>
          <span aria-hidden>{ICONS[c]}</span>
          {t(`chapters.${c}`)}
        </button>
      ))}
    </nav>
  );
}
