// Records the landing-page promo from a local production build.
//
//   npm run build:pages && npm run videos
//
// Needs ffmpeg on the PATH. Writes to apps/web/public/media/:
//   promo.mp4, promo.jpg, promo.vtt
// Every frame is the real app running the sample chart; the captions are drawn over it while
// recording (tools/video/overlay.js).
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';
import { serveDist, BASE } from './serve-dist.mjs';
import { Capture, Director, vtt } from './video/director.mjs';
import { promo } from './video/promo.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'apps/web/public/media');
const SIZE = { width: 1280, height: 800 };
mkdirSync(OUT, { recursive: true });

const { url, close } = await serveDist();
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--hide-scrollbars'],
  ...(process.env.PW_CHROMIUM_PATH && { executablePath: process.env.PW_CHROMIUM_PATH }),
});

async function stage(name) {
  const context = await browser.newContext({ viewport: SIZE, deviceScaleFactor: 1, serviceWorkers: 'block', locale: 'en-US', timezoneId: 'Asia/Kolkata', reducedMotion: 'no-preference' });
  await Director.prepare(context);
  await context.addInitScript(() => { try { localStorage.setItem('vedic.chapter', 'all'); } catch { /* storage blocked */ } });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', (e) => console.error('page error:', e.message));
  const cap = new Capture(page, join(process.env.VIDEO_FRAMES ?? tmpdir(), `frames-${name}`), SIZE);
  const d = new Director(page, cap);
  d.base = `${url}${BASE}`;
  /** Opens a page with the capture paused, so loading never shows in the video. */
  d.open = async (path, ready) => {
    await cap.pause();
    await page.goto(`${d.base}${path}`);
    if (ready) await page.waitForSelector(ready, { timeout: 60000 });
    await page.evaluate(() => window.__dir.mount());
    await page.waitForTimeout(600);
    await cap.resume();
  };
  /** Runs a slow step with the capture paused. */
  d.offscreen = async (fn) => { await cap.pause(); try { await fn(); } finally { await cap.resume(); } };
  return { context, page, cap, d };
}

const mb = (f) => `${(statSync(f).size / 1e6).toFixed(1)} MB`;

async function recordPromo() {
  const { context, cap, d } = await stage('promo');
  await promo(d);
  d.finish();
  await cap.pause();
  const duration = cap.encode(join(OUT, 'promo.mp4'), { fps: 25, crf: 33, width: 1120, height: 700, tail: 0 });
  cap.poster(d.posterAt ?? 1, join(OUT, 'promo.jpg'), { width: 1120, height: 700 });
  writeFileSync(join(OUT, 'promo.vtt'), vtt(d.cues));
  console.log(`promo.mp4: ${Math.round(duration)} s, ${mb(join(OUT, 'promo.mp4'))}`);
  await context.close();
}

try {
  await recordPromo();
} finally {
  await browser.close();
  await close();
}
