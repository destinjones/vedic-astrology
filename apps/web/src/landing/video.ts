// The landing page's hero video.
import { reducedMotion } from '../lib/display';

const reduce = reducedMotion();

// The hero reel plays muted on a loop once the page has loaded, unless the visitor asked for less
// motion or less data; then it waits for a press of play. It never holds up the first paint.
const reel = document.querySelector<HTMLVideoElement>('#promo');
const reelToggle = document.querySelector<HTMLButtonElement>('#promo-toggle');
if (reel && reelToggle) {
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
  const show = (playing: boolean) => { reelToggle.textContent = playing ? 'Pause video' : 'Play video'; };
  reelToggle.hidden = false;
  show(false);
  reelToggle.addEventListener('click', () => { if (reel.paused) void reel.play(); else reel.pause(); });
  reel.addEventListener('play', () => show(true));
  reel.addEventListener('pause', () => show(false));
  if (!reduce && !saveData) {
    const start = () => { reel.preload = 'auto'; void reel.play().catch(() => show(false)); };
    if (document.readyState === 'complete') setTimeout(start, 300); else addEventListener('load', () => setTimeout(start, 300), { once: true });
  }
}
