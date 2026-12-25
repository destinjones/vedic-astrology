// Refuses to publish a broken site. Serves the built site under the Pages path and
// checks in a real browser that the engine, art, readings and timeline all load.
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { serveDist, BASE } from './serve-dist.mjs';
import { checkA11y } from './a11y.mjs';

const { url, close } = await serveDist();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  ...(process.env.PW_CHROMIUM_PATH && { executablePath: process.env.PW_CHROMIUM_PATH }),
});
const problems = [];

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  // The optional visit counter (built in when VITE_GOATCOUNTER is set) is answered here, so the check never counts itself.
  const COUNTER = /^https:\/\/[a-z0-9-]+\.goatcounter\.com\//;
  await page.route(COUNTER, (r) => r.fulfill({ status: 204 }));
  const offsite = new Set();
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });
  page.on('request', (r) => { if (!r.url().startsWith(url) && !r.url().startsWith('data:') && !r.url().startsWith('blob:') && !COUNTER.test(r.url())) offsite.add(r.url()); });

  await page.goto(`${url}${BASE}`, { waitUntil: 'networkidle' });
  if (!(await page.locator('h1').innerText()).includes('read for your life')) problems.push('landing page: headline missing');
  const emptyAlt = await page.evaluate(() => [...document.querySelectorAll('.graha-row img, .hero-art img')].filter((i) => !i.alt.trim()).length);
  if (emptyAlt) problems.push(`landing page: ${emptyAlt} graha images have no alt text`);
  const brokenImages = await page.evaluate(() => [...document.images].filter((i) => i.loading !== 'lazy' && !i.naturalWidth).map((i) => i.src));
  brokenImages.forEach((s) => problems.push(`broken image: ${s}`));
  if (offsite.size) problems.push(`landing page called other sites: ${[...offsite].join(', ')}`);

  // the other pages render (a page error is recorded by the handler above)
  for (const p of ['compare/', 'match/', 'family/', 'tools/', 'check/', 'study/', 'intake/']) {
    await page.goto(`${url}${BASE}${p}`, { waitUntil: 'networkidle' });
    // the page draws after its scripts run, which can be a moment after the network goes quiet
    const drawn = await page.waitForFunction(() => document.querySelector('#root')?.innerText.trim(), null, { timeout: 30000 }).then(() => true, () => false);
    if (!drawn) problems.push(`${p}: page is blank`);
  }
  if ((await page.goto(`${url}${BASE}match/`, { waitUntil: 'networkidle' }), await page.locator('h1').count()) !== 1) problems.push('match/: expected exactly one h1');

  // the static learn pages: built, styled, listed in their sitemap, and linked to each other
  const sitemap = await (await fetch(`${url}${BASE}learn/sitemap.xml`)).text();
  const learnUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  if (learnUrls.length < 300) problems.push(`learn sitemap lists only ${learnUrls.length} pages`);
  for (const p of ['learn/', 'learn/nakshatras/ashwini/', 'learn/planets/saturn/in-7th-house/', 'learn/yogas/gaja-kesari/', 'learn/glossary/']) {
    await page.goto(`${url}${BASE}${p}`, { waitUntil: 'networkidle' });
    if ((await page.locator('h1').count()) !== 1) problems.push(`${p}: expected exactly one h1`);
    if ((await page.evaluate(() => getComputedStyle(document.body).backgroundColor)) === 'rgba(0, 0, 0, 0)') problems.push(`${p}: stylesheet did not load`);
  }
  const terms = await page.locator('.gloss > div').count();
  if (terms < 200) problems.push(`glossary has only ${terms} terms`);
  // the trust pages are static HTML and must not call any other site
  for (const [p, h] of [['privacy/', 'Privacy'], ['how-it-works/', 'How it works']]) {
    offsite.clear();
    await page.goto(`${url}${BASE}${p}`, { waitUntil: 'networkidle' });
    if (!(await page.locator('h1').innerText()).includes(h)) problems.push(`${p}: headline missing`);
    if (!(await page.locator('[data-build]').innerText()).includes('Swiss Ephemeris')) problems.push(`${p}: build line missing`);
    if (offsite.size) problems.push(`${p} called other sites: ${[...offsite].join(', ')}`);
  }

  await page.goto(`${url}${BASE}credits/`, { waitUntil: 'networkidle' });
  if (!(await page.locator('#people li').count())) problems.push('credits: contributor list is empty');
  await page.goto(`${url}${BASE}docs/engine/`, { waitUntil: 'networkidle' });
  if (!(await page.title()).includes('@vedic/engine')) problems.push('engine API reference is missing from the build');

  await page.goto(`${url}${BASE}app/#sample`);
  await page.waitForSelector('.summary-strip', { timeout: 60000 });
  // the first page of a chart: plain words, tappable planets, and a link into the full reading
  await page.waitForSelector('#overview .ov-sign', { timeout: 60000 });
  await page.locator('.ov-orb', { hasText: 'Saturn' }).click();
  if (!(await page.locator('.ov-story').innerText()).includes('Your teacher')) problems.push('overview: tapping Saturn did not tell its story');
  await page.locator('.ov-story button').click();
  await page.locator('#details', { hasText: 'Saturn' }).waitFor({ state: 'visible', timeout: 30000 }).catch(() => problems.push('overview: "Read the full reading" did not open the chart chapter'));
  await page.locator('.chapter-nav [data-go=play]').click();
  for (let i = 0; i < 5; i++) {
    await page.locator('#quiz .quiz-options button').first().click();
    await page.locator('#quiz .quiz-foot button').click();
  }
  if (!(await page.locator('#quiz .quiz-end').count())) problems.push('quiz: no score after five questions');
  // the rest of the check reads every section, so put all the chapters on one page
  await page.locator('.chapter-nav [data-go=all]').click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForSelector('#yogas', { timeout: 60000 });
  if (await page.locator('.preview-banner').count()) problems.push('app fell back to the preview calculator: the Swiss Ephemeris did not load');
  const lagna = await page.locator('.summary-item').first().innerText();
  if (!lagna.includes('Leo')) problems.push(`sample chart lagna should be Leo, got: ${lagna}`);

  // the chart works from the keyboard: one Tab stop, arrows move between houses, Enter opens one
  await page.focus('#chart [data-house="1"]');
  await page.keyboard.press('PageDown');
  await page.keyboard.press('Enter');
  const opened = await page.evaluate(() => document.activeElement?.getAttribute('data-house'));
  if (opened !== '2') problems.push(`chart keyboard: Page Down from the 1st house should focus the 2nd, got ${opened}`);
  if (!(await page.locator('#details', { hasText: '2nd house' }).count())) problems.push('chart keyboard: Enter did not open the 2nd house');

  // panchanga, planet condition and the bhava chalit switch
  const panch = await page.locator('#panchanga').innerText();
  if (!/tithi/i.test(panch) || !/nakshatra/i.test(panch)) problems.push('panchanga card missing its limbs');
  if (!(await page.locator('#condition .planet-table tbody tr').count())) problems.push('planet condition table is empty');
  await page.locator('.chalit button', { hasText: 'Sripati' }).click();
  await page.waitForSelector('.chalit-note', { timeout: 10000 });
  await page.locator('.chalit button', { hasText: 'Rashi' }).click();
  await page.locator('#junctions').scrollIntoViewIfNeeded();
  await page.waitForSelector('#junctions .dt-table', { timeout: 60000 });

  // personal features: today brief, Sade Sati countdown, rarity, the birth-time slider, story, ayanamsa diff, calendar feeds
  await page.waitForSelector('#today .fy-tiles', { timeout: 60000 }).catch(() => problems.push('today brief did not appear'));
  if (!/\d/.test(await page.locator('#sade-sati .fy-count b').innerText().catch(() => ''))) problems.push('Sade Sati countdown shows no number');
  await page.waitForSelector('#rarity .fy-count b', { timeout: 60000 }).catch(() => problems.push('rarity percentile did not appear'));
  const reach = async (sel) => {
    // Sweep down from the top: the section may sit above where the last step left the page.
    // Two frames after each step, so sections that mount when scrolled near (IntersectionObserver)
    // see every position even when a software GPU draws only a few frames a second.
    if (!(await page.locator(sel).count())) await page.evaluate(() => window.scrollTo(0, 0));
    for (let i = 0; i < 150 && !(await page.locator(sel).count()); i++) {
      // scroll the window itself: a wheel over a scrollable panel would scroll only that panel
      await page.evaluate(() => new Promise((r) => { window.scrollBy(0, 600); requestAnimationFrame(() => requestAnimationFrame(r)); }));
    }
    return page.locator(sel).first().scrollIntoViewIfNeeded().then(() => true, () => false);
  };
  if (await reach('#birth-time input[type=range]')) {
    const lagnaBefore = await page.locator('#birth-time .bts-facts li').first().innerText();
    await page.locator('#birth-time input[type=range]').focus();
    await page.keyboard.press('End'); // three hours later: a new sign has risen
    await page.waitForSelector('#birth-time .bts-facts li.is-moved', { timeout: 10000 }).catch(() => problems.push('birth-time slider: nothing moved three hours later'));
    if ((await page.locator('#birth-time .bts-facts li').first().innerText()) === lagnaBefore) problems.push('birth-time slider: the lagna did not change');
    await page.keyboard.press('Home');
  } else problems.push('birth-time slider missing');
  if (!(await reach('#story .story-ch'))) problems.push('chart story missing');
  else if (!(await page.locator('#story h4').first().innerText()).includes('Leo')) problems.push('chart story: first chapter should be about Leo rising');
  await page.locator('#yogas .yd-beginner input').check();
  if (await page.locator('#yogas .yd-grid > div').count() > 5) problems.push('beginner view shows more than five findings');
  await page.locator('#yogas .yd-beginner input').uncheck();
  if (!(await reach('#ayanamsa-diff .ayd-table'))) problems.push('ayanamsa diff missing');
  else if ((await page.locator('#ayanamsa-diff .ayd-table tbody tr').count()) !== 11) problems.push('ayanamsa diff: expected 10 bodies and the dasha row');
  for (const f of ['feeds/index.json', 'feeds/panchanga-new-delhi.ics']) {
    const r = await page.request.get(`${url}${BASE}${f}`);
    if (!r.ok()) problems.push(`${f}: ${r.status()}`);
    else if (f.endsWith('.ics') && !(await r.text()).startsWith('BEGIN:VCALENDAR')) problems.push(`${f} is not a calendar`);
  }

  await page.locator('#jaimini').scrollIntoViewIfNeeded();
  await page.waitForSelector('#jaimini .jm-karakas', { timeout: 60000 });
  if ((await page.locator('#jaimini .jm-karakas tbody tr').count()) !== 8) problems.push('Jaimini: expected 8 chara karakas');
  if (!(await page.locator('#jaimini .dasha-seg').count())) problems.push('Jaimini: chara dasha timeline is empty');

  await page.locator('#remedies').scrollIntoViewIfNeeded();
  await page.waitForSelector('#remedies .rm-ishta h4', { timeout: 60000 });
  if (!(await page.locator('#remedies .rm-sources li').count())) problems.push('Remedies: source list is empty');

  await page.locator('#timing').scrollIntoViewIfNeeded();
  await page.waitForSelector('#timing .vt-card', { timeout: 60000 });
  await page.fill('#vt-transit-search input[type=search]', 'Next Jupiter return');
  await page.click('#vt-transit-search .vt-ask button');
  await page.waitForSelector('#vt-transit-search .vt-results .vt-item', { timeout: 30000 }).catch(() => problems.push('transit search returned no results'));
  await page.locator('#events').scrollIntoViewIfNeeded();
  await page.waitForSelector('#events .ev-form', { timeout: 60000 });
  await page.locator('.sky-card').scrollIntoViewIfNeeded();
  await page.waitForSelector('.sky-card canvas', { timeout: 60000 });
  await page.waitForTimeout(1500);

  // keyboard: a number key switches the divisional chart, and the quick switcher finds and opens one
  // back at the chart, so the 3D view pauses (it only animates on screen, and without a GPU it is slow)
  // jump there without waiting for frames: with the 3D view on screen a software GPU can drop to a couple of
  // frames a second, too slow for Playwright's stable-element wait
  await page.evaluate(() => window.scrollTo(0, document.getElementById('chart').getBoundingClientRect().top + window.scrollY - 20));
  // drop focus from any field so the keys below reach the page; a click here would wait for steady frames too
  await page.evaluate(() => document.activeElement?.blur());
  // the chart re-renders after each switch, which can take a while on a slow machine, so wait for the caption
  const captionShows = (name) => page.locator('.varga-caption', { hasText: name }).waitFor({ timeout: 15000 }).then(() => true, () => false);
  await page.keyboard.press('9');
  if (!(await captionShows('Navamsha'))) problems.push('keyboard: 9 did not open the Navamsha');
  await page.keyboard.press('ControlOrMeta+k');
  await page.locator('.qs-input').fill('dashamsha');
  // wait for the list to filter before choosing, so a slow machine does not pick the old top result
  await page.locator('.qs-list [role=option]').first().filter({ hasText: 'Dashamsha' }).waitFor({ timeout: 10000 }).catch(() => {});
  await page.keyboard.press('Enter');
  if (!(await captionShows('Dashamsha'))) problems.push('quick switch: "dashamsha" + Enter did not open the D10');
  // scrolled from inside the page for the same reason: scrollIntoViewIfNeeded waits for steady frames, and timed out on CI
  await page.locator('#varshaphal').evaluate((el) => el.scrollIntoView());
  await page.waitForSelector('#varshaphal .vp-moment', { timeout: 60000 });
  const yearStart = await page.locator('#varshaphal .vp-moment').innerText();
  if (!/\d{2}:\d{2}:\d{2}/.test(yearStart)) problems.push(`annual chart: no return time to the second, got: ${yearStart}`);
  // the PDF report is generated in the browser; make sure it downloads and is a real PDF
  await page.getByRole('button', { name: /^Download ▾|^Download$/ }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 180000 }),
    page.getByRole('button', { name: 'Download PDF report' }).click(),
  ]);
  const pdfPath = await download.path();
  const pdf = readFileSync(pdfPath);
  if (pdf.subarray(0, 5).toString() !== '%PDF-') problems.push('PDF report: download is not a PDF');
  else if (pdf.length < 300_000) problems.push(`PDF report: suspiciously small (${pdf.length} bytes)`);

  // the Life Chart Book: a separate, longer book from its own editor
  await page.getByRole('button', { name: 'Life Chart Book' }).click();
  const [bookDl] = await Promise.all([
    page.waitForEvent('download', { timeout: 300000 }),
    page.locator('.book-dialog').getByRole('button', { name: /^Export/ }).click(),
  ]);
  const book = readFileSync(await bookDl.path());
  const bookPages = (book.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;
  if (book.subarray(0, 5).toString() !== '%PDF-') problems.push('Life Chart Book: download is not a PDF');
  else if (bookPages < 60) problems.push(`Life Chart Book: only ${bookPages} pages`);
  await page.locator('.book-dialog').getByRole('button', { name: 'Close' }).click();

  // chart export: a note pinned to the chart goes into the PNG and SVG
  await page.locator('#chart').scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: /Notes/ }).click();
  await page.locator('.annot-form textarea').fill('Smoke test note');
  await page.getByRole('button', { name: 'Add note' }).click();
  if ((await page.locator('#chart .annot-pin').count()) !== 1) problems.push('chart notes: the pin did not appear on the chart');
  await page.locator('#chart').getByRole('button', { name: 'Export', exact: true }).click();
  const [png] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.locator('.export-dialog').getByRole('button', { name: 'Download PNG' }).click()]);
  const pngBytes = readFileSync(await png.path());
  if (pngBytes.subarray(1, 4).toString() !== 'PNG' || pngBytes.length < 50_000) problems.push(`chart export: PNG looks wrong (${pngBytes.length} bytes)`);
  const [svg] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.locator('.export-dialog').getByRole('button', { name: 'Download SVG' }).click()]);
  const svgText = readFileSync(await svg.path(), 'utf8');
  if (!svgText.startsWith('<svg') || !svgText.includes('Smoke test note')) problems.push('chart export: SVG is missing or lacks the note');
  await page.getByRole('tab', { name: 'Stickers' }).click();
  const [zip] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.getByRole('button', { name: /sticker pack/ }).click()]);
  const zipBytes = readFileSync(await zip.path());
  if (zipBytes.readUInt32LE(0) !== 0x04034b50 || zipBytes.length < 300_000) problems.push(`sticker pack: not a zip of stickers (${zipBytes.length} bytes)`);
  await page.keyboard.press('Escape');

  const away = [...offsite];
  if (away.length) problems.push(`opening a chart called other sites: ${away.join(', ')}`);

  // Saved charts and share links: save the open chart, then reopen it from its link in a fresh browser.
  await page.getByRole('button', { name: /Save$/ }).click();
  await page.locator('.pop input').fill('Smoke test');
  await page.locator('.pop').getByRole('button', { name: 'Save chart' }).click();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('vedic.profiles.v1') ?? '[]'));
  if (stored.length !== 1 || stored[0].label !== 'Smoke test') problems.push('saving a chart did not store it in the browser');
  await page.getByRole('button', { name: 'Share link' }).click();
  const link = await page.locator('.pop input[readonly]').inputValue();
  if (!link.includes(`${BASE}app/#`) || !link.includes('d=')) problems.push(`share link looks wrong: ${link}`);
  const fresh = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  fresh.on('pageerror', (e) => problems.push(`share link page error: ${e.message}`));
  await fresh.goto(link);
  await fresh.waitForSelector('.summary-strip', { timeout: 60000 });
  const sharedLagna = await fresh.locator('.summary-item').first().innerText();
  if (!sharedLagna.includes('Leo')) problems.push(`share link should reopen the Leo lagna sample, got: ${sharedLagna}`);

  // the embed widget works out a chart on its own, and famous charts have link-preview pages
  const embed = await browser.newPage({ viewport: { width: 420, height: 560 } });
  embed.on('pageerror', (e) => problems.push(`embed page error: ${e.message}`));
  await embed.goto(`${link.replace('/app/#', '/embed/#')}&s=south`);
  await embed.waitForSelector('body[data-ready=true] #embed svg', { timeout: 60000 }).catch(() => problems.push('embed widget: no chart drawn'));
  const ogPage = await (await fetch(`${url}${BASE}c/indira-gandhi/`)).text();
  const ogImage = /property="og:image" content="[^"]*\/og\/indira-gandhi\.jpg"/.test(ogPage);
  if (!ogImage) problems.push('link preview page: /c/indira-gandhi/ has no og:image');
  const ogJpg = await fetch(`${url}${BASE}og/indira-gandhi.jpg`);
  if (!ogJpg.ok) problems.push('link preview image og/indira-gandhi.jpg is missing');
  // axe-core on every page, with every section of the chart opened (see tools/a11y.mjs)
  await Promise.all([page, fresh, embed].map((p) => p.close())); // an open chart would compete with it for the processor
  problems.push(...(await checkA11y(browser, url, BASE)).problems);
} catch (e) {
  // a step that throws still reports what went wrong before it
  // name the step, so a timeout in CI can be traced without a rerun
  const at = e.stack?.match(/tools\/(\w+\.mjs:\d+)/)?.[1];
  problems.push(`stopped${at ? ` at tools/${at}` : ''}: ${e.message.split('\n')[0]}`);
} finally {
  await browser.close();
  await close();
}

if (problems.length) {
  console.error(`Site check failed:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log('Site check passed: landing page, engine, readings, panchanga, bhava chalit, planet condition, dasha junctions, Jaimini, remedies, timeline, transit search, event checker, sky view, keyboard, annual chart, PDF report, Life Chart Book, chart notes and export, sticker pack, saved charts, share links, embed widget, link previews, study and learn pages, accessibility and the personal features (today brief, Sade Sati, birth-time slider, story, beginner view, ayanamsa diff, calendar feeds) all work.');
