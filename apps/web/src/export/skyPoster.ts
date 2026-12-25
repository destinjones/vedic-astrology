/**
 * Print poster and phone wallpaper made from the 3D sky. SkyView renders the
 * scene at the size asked for (in tiles, so it can go past the GPU's limit);
 * this module lays the render out with the name, birth data and positions.
 */
import type { Chart, PlanetId } from '../types/chart';
import { NAKSHATRAS, PLANET_BY_ID, signInfo } from '../data/constants';
import { grahaArt, nakshatraArt, rashiArt } from '../data/art';
import { canvasBlob, loadImage } from './raster';

export interface SkyLabel { id: PlanetId | 'asc'; text: string; color: string; x: number; y: number }
export interface SkyRender { canvas: HTMLCanvasElement; labels: SkyLabel[] }
/** Renders the scene into a canvas of exactly this size, from the current view, with the camera pulled back to fit. */
export type SkyCapture = (width: number, height: number) => Promise<SkyRender>;

export type SkyFormat = 'a2-150' | 'a2-300' | 'iphone' | 'android' | 'desktop';

export const SKY_FORMATS: Record<SkyFormat, { width: number; height: number; label: string; kind: 'poster' | 'phone' | 'desktop' }> = {
  'a2-150': { width: 2480, height: 3508, label: 'A2 poster · 150 dpi (2480×3508)', kind: 'poster' },
  'a2-300': { width: 4961, height: 7016, label: 'A2 poster · 300 dpi, print shop (4961×7016)', kind: 'poster' },
  iphone: { width: 1290, height: 2796, label: 'iPhone lock screen (1290×2796)', kind: 'phone' },
  android: { width: 1080, height: 2400, label: 'Android lock screen (1080×2400)', kind: 'phone' },
  desktop: { width: 3840, height: 2160, label: 'Desktop wallpaper · 4K (3840×2160)', kind: 'desktop' },
};

const SERIF = "'Cormorant Garamond', Georgia, serif";
const SANS = "Inter, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

const [GOLD, INK, SOFT] = ['#ffdf9c', '#fff6e2', '#d9cfee'];
const night = (a: number) => `rgba(10, 5, 36, ${a})`;

function drawLabels(ctx: CanvasRenderingContext2D, labels: SkyLabel[], scale: number) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${Math.round(14 * scale)}px ${SANS}`;
  for (const l of labels) {
    const w = ctx.measureText(l.text).width + 20 * scale;
    const h = 24 * scale;
    ctx.fillStyle = night(0.78);
    ctx.beginPath();
    ctx.roundRect(l.x - w / 2, l.y - h / 2, w, h, h / 2);
    ctx.fill();
    ctx.strokeStyle = l.color;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = Math.max(1, 1.2 * scale);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = l.id === 'asc' ? '#ffe9bd' : '#ffffff';
    ctx.fillText(l.text, l.x, l.y + scale);
  }
  ctx.textBaseline = 'alphabetic';
}

/** Lays out the finished image for a format. */
export async function composeSky(chart: Chart, capture: SkyCapture, format: SkyFormat, o: { labels: boolean; hideName?: boolean }): Promise<HTMLCanvasElement> {
  const F = SKY_FORMATS[format];
  const W = F.width, H = F.height;
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const ctx = out.getContext('2d')!;
  await document.fonts?.ready;
  const name = (!o.hideName && chart.input.name?.trim()) || '';
  const asc = signInfo(chart.ascendant.sign);
  const moon = chart.planets.find((p) => p.id === 'moon')!;
  const star = NAKSHATRAS[moon.nakshatra - 1].name;
  ctx.fillStyle = night(1);
  ctx.fillRect(0, 0, W, H);

  /** Fades the picture into the night between two heights. */
  const fade = (from: number, to: number, a: number, b: number) => {
    const g = ctx.createLinearGradient(0, from, 0, to);
    g.addColorStop(0, night(a));
    g.addColorStop(1, night(b));
    ctx.fillStyle = g;
    ctx.fillRect(0, Math.min(from, to), W, Math.abs(to - from));
  };
  const write = (text: string, x: number, y: number, font: string, colour: string, spacing = 0) => {
    ctx.font = font;
    ctx.fillStyle = colour;
    ctx.letterSpacing = `${spacing}px`;
    ctx.fillText(text, x + spacing / 2, y);
    ctx.letterSpacing = '0px';
  };
  const picture = async (url: string, x: number, y: number, size: number) => ctx.drawImage(await loadImage(url), x - size / 2, y - size / 2, size, size);
  /** The three that name a chart, as medallions side by side. */
  const medals = async (y: number, s: number, gap: number, size: number) => {
    const three = [['Rising', asc.sanskrit, rashiArt(chart.ascendant.sign)], ['Moon', signInfo(moon.sign).sanskrit, rashiArt(moon.sign)], ['Birth star', star, nakshatraArt(moon.nakshatra)]];
    for (const [i, [label, value, art]] of three.entries()) {
      const x = W / 2 + (i - 1) * gap;
      await picture(art, x, y, size);
      write(label.toUpperCase(), x, y + size / 2 + 22 * s, `600 ${Math.round(11 * s)}px ${SANS}`, GOLD, 2 * s);
      write(value, x, y + size / 2 + 50 * s, `600 ${Math.round(27 * s)}px ${SERIF}`, INK);
    }
  };

  if (F.kind === 'poster') {
    const s = W / 1000;
    const artH = Math.round(H * 0.67);
    const art = await capture(W, artH);
    ctx.drawImage(art.canvas, 0, 0);
    if (o.labels) drawLabels(ctx, art.labels, s * 1.25);
    fade(artH - 230 * s, artH + 1, 0, 1);

    ctx.textAlign = 'center';
    const title = name || 'The sky at my birth';
    ctx.font = `600 100px ${SERIF}`;
    const size = Math.min(92 * s, (100 * 860 * s) / ctx.measureText(title).width);
    let y = artH + 14 * s;
    write(title, W / 2, y, `600 ${Math.round(size)}px ${SERIF}`, INK);
    y += 32 * s;
    ctx.strokeStyle = '#d9a650';
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath();
    for (const k of [-1, 1]) { ctx.moveTo(W / 2 + k * 24 * s, y); ctx.lineTo(W / 2 + k * 190 * s, y); }
    ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    for (const [dx, dy] of [[0, -9], [9, 0], [0, 9], [-9, 0]]) ctx.lineTo(W / 2 + dx * s, y + dy * s);
    ctx.fill();
    y += 38 * s;
    write(`${chart.input.date}  ·  ${chart.input.time.slice(0, 5)}  ·  ${chart.input.place}`, W / 2, y, `400 ${Math.round(19 * s)}px ${SANS}`, SOFT);
    y += 78 * s;
    await medals(y, s, 200 * s, 104 * s);
    y += 154 * s;
    for (const [i, p] of chart.planets.entries()) {
      const x = W / 2 + (i - (chart.planets.length - 1) / 2) * 98 * s;
      await picture(grahaArt(p.id).orb, x, y, 42 * s);
      ctx.strokeStyle = '#d6a04a';
      ctx.lineWidth = 1.5 * s;
      ctx.beginPath();
      ctx.arc(x, y, 21.5 * s, 0, 7);
      ctx.stroke();
      write(PLANET_BY_ID[p.id].name, x, y + 42 * s, `600 ${Math.round(14 * s)}px ${SANS}`, INK);
      write(`${signInfo(p.sign).short} ${Math.floor(p.degreeInSign)}°${p.retrograde && p.id !== 'rahu' && p.id !== 'ketu' ? ' R' : ''}`, x, y + 60 * s, `400 ${Math.round(13 * s)}px ${SANS}`, SOFT);
    }
    for (const [inset, width, colour] of [[20, 4, '#c08d3c'], [20, 1, '#ffe9b4'], [30, 1, '#a87b33']] as const) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width * s;
      ctx.strokeRect(inset * s, inset * s, W - 2 * inset * s, H - 2 * inset * s);
    }
    write('Sidereal positions, each graha at its own degree on the zodiac wheel  ·  Jyotisha Explorer', W / 2, H - 44 * s, `400 ${Math.round(11.5 * s)}px ${SANS}`, '#a898d0');
    return out;
  }

  if (F.kind === 'phone') {
    const s = W / 430;
    const art = await capture(W, H);
    ctx.drawImage(art.canvas, 0, 0);
    if (o.labels) drawLabels(ctx, art.labels, s * 0.75);
    // keep the clock legible: darken the top third, and the foot for the text
    fade(0, H * 0.34, 0.8, 0);
    fade(H * 0.7, H, 0, 0.92);
    ctx.textAlign = 'center';
    await medals(H - 196 * s, s * 0.8, 118 * s, 66 * s);
    write(name ? `${name}  ·  ${chart.input.date}` : chart.input.date, W / 2, H - 82 * s, `400 ${Math.round(11 * s)}px ${SANS}`, SOFT);
    return out;
  }

  // desktop wallpaper: full bleed, a small caption bottom-left
  const s = W / 1920;
  const art = await capture(W, H);
  ctx.drawImage(art.canvas, 0, 0);
  if (o.labels) drawLabels(ctx, art.labels, s * 1.2);
  fade(H * 0.86, H, 0, 0.7);
  ctx.textAlign = 'left';
  write(`${name ? name + ' · ' : ''}${asc.sanskrit} rising · Moon in ${signInfo(moon.sign).sanskrit} · ${star}`, 56 * s, H - 70 * s, `600 ${Math.round(32 * s)}px ${SERIF}`, GOLD);
  write(`${chart.input.date} · ${chart.input.time.slice(0, 5)} · ${chart.input.place}`, 56 * s, H - 40 * s, `400 ${Math.round(15 * s)}px ${SANS}`, SOFT);
  return out;
}

/** The poster as an A2 PDF (420×594 mm) with the image filling the page. */
export async function posterPdf(canvas: HTMLCanvasElement): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'mm', format: 'a2', orientation: 'portrait', compress: true });
  const jpeg = await canvasBlob(canvas, 'image/jpeg', 0.92);
  const bytes = new Uint8Array(await jpeg.arrayBuffer());
  pdf.addImage(bytes, 'JPEG', 0, 0, 420, 594);
  pdf.setProperties({ title: 'Birth sky poster', creator: 'Jyotisha Explorer' });
  return pdf.output('blob');
}
