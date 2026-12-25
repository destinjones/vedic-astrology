// Records the moving pictures on the front page and in the README from a local production build.
//
//   npm run build:pages && npm run demos [explorer|timeline|sky|og]
//
// Writes apps/web/public/media/{explorer,timeline,sky}.webp, a still of each for people who
// ask for less motion, and og.jpg. Every frame is a real picture of the running app with the
// sample chart. The page's clock is stepped by hand, so a slow computer records the same clip.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveDist, BASE } from './serve-dist.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'apps/web/public/media');
mkdirSync(OUT, { recursive: true });
const only = process.argv[2];

const { url, close } = await serveDist();
const browser = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM_PATH || undefined,
  args: process.platform === 'win32'
    ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']
    : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

const u24 = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255];
const chunk = (name, body) => {
  const head = Buffer.alloc(8);
  head.write(name, 0, 'latin1');
  head.writeUInt32LE(body.length, 4);
  return Buffer.concat([head, body, Buffer.alloc(body.length & 1)]);
};

/** The picture itself out of a WebP file: the browser also writes a colour profile, which a frame may not hold. */
const picture = (file) => {
  for (let i = 12; i < file.length; i += 8 + file.readUInt32LE(i + 4) + (file.readUInt32LE(i + 4) & 1)) {
    if (file.toString('latin1', i, i + 4) === 'VP8 ') return file.subarray(i, i + 8 + file.readUInt32LE(i + 4) + (file.readUInt32LE(i + 4) & 1));
  }
  throw new Error('no picture in the frame');
};

/** An animated WebP. The browser does the encoding; each frame holds only the part of the picture that changed. */
class Recorder {
  constructor(size, quality = 0.8) { this.size = size; this.quality = quality; this.frames = []; }

  async open() {
    this.page = await browser.newPage();
    await this.page.evaluate(({ width, height }) => {
      const make = () => Object.assign(document.createElement('canvas'), { width, height }).getContext('2d', { alpha: false, willReadFrequently: true });
      const was = make(), now = make(), next = make();
      let first = true;
      const encode = async (ctx, x, y, w, h, q) => {
        const cut = document.createElement('canvas');
        cut.width = w; cut.height = h;
        cut.getContext('2d', { alpha: false }).drawImage(ctx.canvas, x, y, w, h, 0, 0, w, h);
        const url = cut.toDataURL('image/webp', q);
        return url.slice(url.indexOf(',') + 1);
      };
      /** Draws the picture over the last one at the given strength, and returns what changed. */
      window.addFrame = async (src, strength, quality) => {
        if (src) next.drawImage(await createImageBitmap(await (await fetch(src)).blob()), 0, 0);
        now.globalAlpha = 1;
        now.drawImage(was.canvas, 0, 0);
        now.globalAlpha = strength;
        now.drawImage(next.canvas, 0, 0);
        const a = (window.sent ??= make()).getImageData(0, 0, width, height).data, b = now.getImageData(0, 0, width, height).data;
        let x0 = width, y0 = height, x1 = -1, y1 = -1;
        for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i += 4) {
          if (first || Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 6) {
            if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
          }
        }
        if (strength === 1) was.drawImage(next.canvas, 0, 0);
        if (x1 < 0) return null;
        first = false;
        x0 &= ~1; y0 &= ~1; // the format places frames on even pixels
        const w = x1 - x0 + 1, h = y1 - y0 + 1;
        window.sent.drawImage(now.canvas, x0, y0, w, h, x0, y0, w, h);
        return { x: x0, y: y0, w, h, data: await encode(now, x0, y0, w, h, quality) };
      };
      window.still = (q) => encode(was, 0, 0, width, height, q);
    }, this.size);
    return this;
  }

  /** Adds one picture, gliding into it over a few steps, and holds it. */
  async add(png, hold, { glide = 0 } = {}) {
    let src = `data:image/png;base64,${png.toString('base64')}`;
    for (let k = 1; k <= glide + 1; k++) {
      // the steps of a glide go by too fast to need the full quality
      const f = await this.page.evaluate(([s, a, q]) => window.addFrame(s, a, q), [src, k / (glide + 1), k > glide ? this.quality : 0.45]);
      src = null;
      const ms = k > glide ? hold : 45;
      if (f) this.frames.push({ ...f, data: picture(Buffer.from(f.data, 'base64')), ms }); else if (this.frames.length) this.frames.at(-1).ms += ms;
    }
  }

  async still(name) {
    writeFileSync(join(OUT, `${name}-still.webp`), Buffer.from(await this.page.evaluate(() => window.still(0.84)), 'base64'));
  }

  async save(name) {
    const { width, height } = this.size;
    const parts = [
      chunk('VP8X', Buffer.from([2, 0, 0, 0, ...u24(width - 1), ...u24(height - 1)])),
      chunk('ANIM', Buffer.from([0, 0, 0, 255, 0, 0])), // loops for ever
      // 2: each frame replaces what was under it
      ...this.frames.map((f) => chunk('ANMF', Buffer.concat([Buffer.from([...u24(f.x / 2), ...u24(f.y / 2), ...u24(f.w - 1), ...u24(f.h - 1), ...u24(Math.round(f.ms)), 2]), f.data]))),
    ];
    const body = Buffer.concat([Buffer.from('WEBP', 'latin1'), ...parts]);
    const head = Buffer.alloc(8);
    head.write('RIFF', 0, 'latin1');
    head.writeUInt32LE(body.length, 4);
    writeFileSync(join(OUT, `${name}.webp`), Buffer.concat([head, body]));
    const seconds = this.frames.reduce((n, f) => n + f.ms, 0) / 1000;
    console.log(`${name}.webp: ${this.frames.length} frames, ${seconds.toFixed(1)} s, ${((body.length + 8) / 1e6).toFixed(2)} MB`);
    await this.page.close();
  }
}

/** The sample chart, open at one chapter, without the bars that would cover it. */
async function openSample(chapter, viewport, { stepped = false } = {}) {
  const context = await browser.newContext({ viewport, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.addInitScript(([c, hands]) => {
    try { localStorage.setItem('vedic.chapter', c); } catch { /* blocked */ }
    if (!hands) return;
    // a clock that moves only when it is told to, once the clip starts
    const real = { now: performance.now.bind(performance), raf: window.requestAnimationFrame.bind(window) };
    let at = null, id = 0;
    const waiting = new Map();
    performance.now = () => at ?? real.now();
    window.requestAnimationFrame = (f) => (at === null ? real.raf(f) : (waiting.set(++id, f), id));
    window.freeze = () => { at = real.now(); };
    window.tick = (ms) => { at += ms; const run = [...waiting.values()]; waiting.clear(); for (const f of run) f(at); };
  }, [chapter, stepped]);
  await page.goto(`${url}${BASE}app/#sample`);
  await page.waitForSelector('.summary-strip');
  await page.addStyleTag({ content: '.topbar, .chapter-nav { display: none !important; }' });
  return page;
}

/** Puts an element at the top of the picture. */
const frame = (page, selector, gap = 12) => page.evaluate(([s, g]) => {
  window.scrollTo(0, document.querySelector(s).getBoundingClientRect().top + scrollY - g);
}, [selector, gap]);

async function explorer() {
  const size = { width: 1200, height: 900 };
  const page = await openSample('chart', size);
  await page.waitForSelector('#chart .chart-svg');
  await frame(page, '#chart');
  await page.waitForTimeout(1500);
  const r = await new Recorder(size).open();
  const shot = async (hold) => { await page.mouse.move(2, 2); await page.waitForTimeout(700); await r.add(await page.screenshot(), hold, { glide: 4 }); };
  const planet = (name) => page.locator('#chart .chart-svg').getByRole('button', { name: new RegExp(`^${name}`) }).first().click({ force: true });
  await planet('Jupiter'); await shot(1900);
  await r.still('explorer');
  await planet('Saturn'); await shot(1900);
  await planet('Moon'); await shot(1900);
  await page.locator('#chart [data-house="7"]').click({ force: true }); await shot(1700);
  await page.locator('#chart').getByRole('tab', { name: 'D9', exact: true }).click(); await shot(1500);
  await page.locator('#chart').getByRole('radio', { name: 'South' }).click(); await shot(1500);
  await page.locator('#chart').getByRole('radio', { name: 'North' }).click();
  await page.locator('#chart').getByRole('tab', { name: 'D1', exact: true }).click();
  await planet('Jupiter'); await shot(300);
  await r.save('explorer');
  await page.context().close();
}

async function timeline() {
  const size = { width: 1200, height: 900 };
  const page = await openSample('timing', size);
  await page.locator('#timing').scrollIntoViewIfNeeded();
  await page.waitForSelector('#timing .vt-card');
  await page.evaluate(() => {
    const heading = [...document.querySelectorAll('#timing h2')].find((h) => h.textContent === 'Life weather');
    heading.closest('.vt-card').dataset.clip = '';
  });
  await frame(page, '[data-clip]');
  await page.waitForTimeout(1500);
  const r = await new Recorder(size).open();
  const shot = async (hold) => { await page.mouse.move(2, 2); await page.waitForTimeout(900); await r.add(await page.screenshot(), hold, { glide: 4 }); };
  const range = (label) => page.getByRole('button', { name: label, exact: true }).first().click();
  const window1 = () => page.locator('#timing aside .vt-item').first().click();
  await window1(); await frame(page, '[data-clip]'); await shot(2200);
  await r.still('timeline');
  for (const label of ['7 yrs', '20 yrs', 'Lifetime']) { await range(label); await shot(1500); }
  await page.locator('#timing .vt-dasha-seg', { hasText: 'Saturn' }).first().click(); await shot(2200);
  await page.locator('#timing .vt-dasha-seg', { hasText: 'Jupiter' }).first().click();
  await range('3 yrs'); await window1(); await frame(page, '[data-clip]'); await shot(300);
  await r.save('timeline');
  await page.context().close();
}

async function sky() {
  const page = await openSample('play', { width: 900, height: 780 }, { stepped: true });
  await page.locator('#sky').scrollIntoViewIfNeeded();
  await page.waitForSelector('#sky .sky-host canvas', { timeout: 60000 });
  await page.waitForFunction(() => document.querySelector('#sky .sky-label') && !document.querySelector('#sky .sky-overlay'), null, { timeout: 120000, polling: 300 });
  await frame(page, '#sky .sky-host', 0);
  await page.waitForTimeout(500);
  await page.evaluate(() => window.freeze());
  await page.waitForTimeout(200);
  const box = await page.locator('#sky .sky-host').boundingBox();
  const clip = { x: Math.ceil(box.x) + 1, y: Math.ceil(box.y) + 1, width: (Math.floor(box.width) - 3) & ~1, height: (Math.floor(box.height) - 3) & ~1 };
  const r = await new Recorder({ width: clip.width, height: clip.height }, 0.62).open();
  // drag it slowly to one side and back, so the end meets the beginning; from a corner, where no planet is in the way
  const STEPS = 54, MS = 110, from = { x: clip.x + 70, y: clip.y + clip.height - 40 };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 0; i < STEPS + 12; i++) {
    const a = (i / STEPS) * 2 * Math.PI;
    await page.mouse.move(from.x + Math.sin(a) * 38, from.y - (1 - Math.cos(a)) * 9);
    await page.evaluate((ms) => window.tick(ms), MS);
    if (i < 12) continue; // the first steps only get it moving
    await r.add(await page.screenshot({ clip }), MS);
    if (i === 12) await r.still('sky');
  }
  await page.mouse.up();
  await r.save('sky');
  await page.context().close();
}

async function og() {
  const page = await (await browser.newContext({ viewport: { width: 1200, height: 630 }, serviceWorkers: 'block' })).newPage();
  await page.goto(`${url}${BASE}`);
  // the front page's own picture and headline, with the name of the site over them and nothing to press
  await page.addStyleTag({ content: `.hero { min-height: 630px !important; } .nav-links, .cta-row, .promises { display: none !important; }
    .lede { max-width: 420px; font-size: 23px !important; line-height: 1.45 !important; }` });
  await page.evaluate(() => { document.querySelector('.lede').textContent = 'Every planet, period and year ahead, in plain words. Free, with no sign-up.'; });
  await page.waitForTimeout(800);
  writeFileSync(join(ROOT, 'apps/web/public/og.jpg'), await page.screenshot({ type: 'jpeg', quality: 86 }));
  await page.close();
}

try {
  const jobs = { explorer, timeline, sky, og };
  for (const [name, job] of Object.entries(jobs)) {
    if (!only || only === name) await job();
  }
} finally {
  await browser.close();
  await close();
}
