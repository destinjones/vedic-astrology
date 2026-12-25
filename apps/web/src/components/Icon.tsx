/** The app's own icons: thin lines in a 24 x 24 box, in the colour of the text beside them. */
const ICONS = {
  you: 'M12 11.2a3.7 3.7 0 1 0 0-7.4 3.7 3.7 0 0 0 0 7.4ZM4.6 20.4c.7-4.2 3.6-6.6 7.4-6.6s6.7 2.4 7.4 6.6',
  chart: 'M4 4h16v16H4ZM4 4l16 16M20 4 4 20M12 4l8 8-8 8-8-8Z',
  play: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM16.6 9.2c3-.6 5 0 5.2 1.3.4 2-3.9 5-9.3 6.2s-10.1.2-10.4-1.7c-.2-1.4 1.9-3.2 5.1-4.6',
  timing: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM12 7.3V12l3.3 2.2',
  deeper: 'M12 4.5c3 3.6 3 8.7 0 13-3-4.3-3-9.4 0-13ZM12 17.5c-4.8.2-8.3-2.4-9.2-7 2-.4 3.9 0 5.6 1M12 17.5c4.8.2 8.3-2.4 9.2-7-2-.4-3.9 0-5.6 1M6 20.5h12',
  all: 'M8.5 6H20M8.5 12H20M8.5 18H20M4 6h.01M4 12h.01M4 18h.01',
  search: 'M10.8 17.6a6.8 6.8 0 1 0 0-13.6 6.8 6.8 0 0 0 0 13.6ZM20.3 20.3l-4.6-4.6',
  globe: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM3.7 12h16.6M12 3.5c5 4.8 5 12.2 0 17-5-4.8-5-12.2 0-17Z',
  star: 'm12 3.8 2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8Z',
  link: 'M10 14.3a4 4 0 0 0 5.9.3l2.9-2.9a4.1 4.1 0 0 0-5.8-5.8l-1.5 1.5M14 9.7a4 4 0 0 0-5.9-.3l-2.9 2.9a4.1 4.1 0 0 0 5.8 5.8l1.5-1.5',
  edit: 'M4 20l1-4.3L16.2 4.5a2 2 0 0 1 2.8 0l.5.5a2 2 0 0 1 0 2.8L8.3 19ZM14 6.7l3.3 3.3',
  folder: 'M3.5 18.5v-12h6l2 2.5h9v9.5Z',
  download: 'M12 4v11M7.5 11 12 15.5 16.5 11M4.5 19.5h15',
  screen: 'M3.5 5h17v11.5h-17ZM9 20h6M12 16.5V20M10.3 8.3v4.9l4-2.45Z',
  compass: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM15.6 8.4l-2 5.2-5.2 2 2-5.2Z',
  people: 'M9 11.5a3.4 3.4 0 1 0 0-6.8 3.4 3.4 0 0 0 0 6.8ZM2.8 19.5c.5-3.6 2.9-5.6 6.2-5.6s5.7 2 6.2 5.6M15.5 5a3.2 3.2 0 0 1 0 6.2M17.6 14.2c2 .7 3.3 2.5 3.6 5.3',
  sound: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5ZM15.3 9a4.3 4.3 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11',
  grid: 'M4 4h7v9H4ZM13.5 4H20v5h-6.5ZM13.5 11.5H20V20h-6.5ZM4 15.5h7V20H4Z',
  talk: 'M4 5h16v11h-8l-4.5 4v-4H4Z',
  pin: 'M12 21c4-4.6 6.2-8.1 6.2-11a6.2 6.2 0 1 0-12.4 0c0 2.9 2.2 6.4 6.2 11ZM12 12a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4Z',
  export: 'M12 15V4M7.8 8 12 3.8 16.2 8M5 12.5v7.5h14v-7.5',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  down: 'm6 9.5 6 6 6-6',
  next: 'M5 12h13.5M13 6.5l5.5 5.5-5.5 5.5',
  sun: 'M12 16.3a4.3 4.3 0 1 0 0-8.6 4.3 4.3 0 0 0 0 8.6ZM12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M18.5 5.5l-1.4 1.4M6.9 17.1l-1.4 1.4',
  check: 'm5 12.5 4.7 4.7L19.3 7.5',
  lock: 'M6 11h12v9H6ZM8.5 11V7.8a3.5 3.5 0 0 1 7 0V11M12 14.6v1.9',
  unlock: 'M6 11h12v9H6ZM8.5 11V7.8a3.5 3.5 0 0 1 6.8-1.2M12 14.6v1.9',
  start: 'M8 5.6v12.8L18.4 12Z',
  pause: 'M8.6 6v12M15.4 6v12',
  back: 'M18 6.2v11.6L9 12ZM6 6.2v11.6',
  forward: 'M6 6.2v11.6L15 12ZM18 6.2v11.6',
} as const;

export type IconName = keyof typeof ICONS;

/** Drawn as filled shapes; the rest are outlines. */
const SOLID = new Set<IconName>(['start', 'back', 'forward']);

export function Icon({ name, size }: { name: IconName; size?: number }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden>
      <path d={ICONS[name]} fill={SOLID.has(name) ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={name === 'chart' ? 1.4 : name === 'pause' ? 3 : 1.7} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
