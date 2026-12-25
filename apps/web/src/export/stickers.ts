/**
 * Graha sticker pack made from the painted portraits in assets/3d/grahas:
 * each graha as a round badge with a gold rim and a white die-cut border on a
 * transparent 512×512 canvas, the size WhatsApp and Telegram stickers expect.
 */
import type { PlanetId } from '../types/chart';
import { grahaArt } from '../data/art';
import { PLANET_BY_ID } from '../data/constants';
import { canvasBlob, loadImage } from './raster';
import { zip, type ZipEntry } from './zip';

export const STICKER_ORDER: PlanetId[] = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'rahu', 'ketu'];

/** Devanagari names, written on the sticker under the Latin one. */
const DEVANAGARI: Record<PlanetId, string> = {
  sun: 'सूर्य', moon: 'चन्द्र', mars: 'मङ्गल', mercury: 'बुध', jupiter: 'गुरु', venus: 'शुक्र', saturn: 'शनि', rahu: 'राहु', ketu: 'केतु',
};

export interface StickerOptions {
  /** Write the graha's name across the foot of the sticker. */
  label: boolean;
  size?: number;
}

/** How much of each portrait shows: coronas, rings and tails need more room than a bare globe. */
const ZOOM: Record<PlanetId, number> = { sun: 1.2, moon: 0.94, mars: 0.94, mercury: 0.94, jupiter: 0.92, venus: 0.94, saturn: 0.97, rahu: 1.22, ketu: 1.16 };

/** One sticker on a canvas: the graha on a round night with a gold rim, its name on a plaque across the foot. */
export async function drawSticker(id: PlanetId, o: StickerOptions, canvas = document.createElement('canvas')): Promise<HTMLCanvasElement> {
  const N = o.size ?? 512;
  const img = await loadImage(grahaArt(id).image);
  await document.fonts?.ready;
  canvas.width = N;
  canvas.height = N;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, N, N);
  // drawn in a box 512 wide, whatever the size asked for
  ctx.scale(N / 512, N / 512);
  const [x, y, r] = o.label ? [256, 232, 222] : [256, 254, 244];
  const disc = (radius: number) => { ctx.beginPath(); ctx.arc(x, y, radius, 0, 7); };
  const gold = (from: number, to: number) => {
    const g = ctx.createLinearGradient(0, from, 0, to);
    for (const [at, colour] of [[0, '#fff0b8'], [0.35, '#e0a63c'], [0.6, '#a86c1c'], [0.8, '#f3cb6d'], [1, '#8a5514']] as const) g.addColorStop(at, colour);
    return g;
  };
  const plaque = (grow: number) => { ctx.beginPath(); ctx.roundRect(256 - 150 - grow, 400 - grow, 300 + 2 * grow, 88 + 2 * grow, 44 + grow); };

  // the white die-cut edge, with a soft shadow under it
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.3)';
  ctx.shadowBlur = (9 * N) / 512;
  ctx.shadowOffsetY = (3 * N) / 512;
  ctx.fillStyle = '#ffffff';
  disc(r);
  ctx.fill();
  if (o.label) { plaque(12); ctx.fill(); }
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  disc(r);
  ctx.fill();

  ctx.fillStyle = gold(y - r, y + r);
  disc(r - 11);
  ctx.fill();
  ctx.save();
  disc(r - 23);
  ctx.clip();
  const night = ctx.createRadialGradient(x, y - 30, 20, x, y, r);
  night.addColorStop(0, '#41288a');
  night.addColorStop(0.6, '#1a0f4c');
  night.addColorStop(1, '#0a0526');
  ctx.fillStyle = night;
  ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 46; i++) {
    const a = i * 2.39996, d = (r - 24) * Math.sqrt((i + 0.5) / 46);
    ctx.globalAlpha = 0.25 + 0.6 * ((i * 7) % 10) / 10;
    ctx.beginPath();
    ctx.arc(x + d * Math.cos(a), y + d * Math.sin(a), 0.8 + ((i * 3) % 5) * 0.28, 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const art = 2 * (r - 23) * ZOOM[id];
  ctx.drawImage(img, x - art / 2, y - art / 2, art, art);
  ctx.restore();
  ctx.strokeStyle = 'rgba(60, 28, 4, 0.55)';
  ctx.lineWidth = 2;
  disc(r - 23);
  ctx.stroke();

  if (o.label) {
    ctx.fillStyle = '#ffffff';
    plaque(12);
    ctx.fill();
    ctx.fillStyle = gold(400, 488);
    plaque(1);
    ctx.fill();
    ctx.fillStyle = '#1a0f4c';
    plaque(-6);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#fff6e2';
    ctx.font = `700 50px 'Cormorant Garamond', Georgia, serif`;
    ctx.fillText(PLANET_BY_ID[id].sanskrit, 256, 446);
    ctx.fillStyle = '#ffd98c';
    ctx.font = `600 22px 'Noto Sans Devanagari', 'Nirmala UI', 'Kohinoor Devanagari', sans-serif`;
    ctx.fillText(DEVANAGARI[id], 256, 472);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return canvas;
}

/** True when this browser can write WebP (Chrome, Edge, Firefox; not Safari). */
export function canEncodeWebp(): boolean {
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    return c.toDataURL('image/webp').startsWith('data:image/webp');
  } catch {
    return false;
  }
}

/** Smallest WebP under the 100 KB that WhatsApp allows per sticker. */
async function webpUnder(canvas: HTMLCanvasElement, limit = 100_000): Promise<Blob> {
  let q = 0.9;
  let b = await canvasBlob(canvas, 'image/webp', q);
  while (b.size > limit && q > 0.35) { q -= 0.1; b = await canvasBlob(canvas, 'image/webp', q); }
  return b;
}

const README = `Graha sticker pack — Jyotisha Explorer

Nine grahas painted for Jyotisha Explorer, as 512×512 stickers with
transparent backgrounds.

  png/   PNG files, for Telegram, Signal, iMessage and anything else
  webp/  WebP files under 100 KB each, the format WhatsApp uses
  tray.png  a 96×96 icon for the pack

Telegram: message @Stickers, send /newpack, then send each file from png/
          as a document (not as a photo).
WhatsApp: WhatsApp only imports packs through a sticker app. Open a sticker
          maker app, create a pack and add the files from webp/.
Signal:   Signal Desktop > File > Create/upload sticker pack, add the PNGs.

The artwork is part of Jyotisha Explorer and shared under the same licence
as the project (AGPL-3.0-or-later). Source: https://github.com/destinjones/vedic-astrology
`;

/** Every sticker in one .zip, with PNG and (where the browser can) WebP copies. */
export async function stickerPack(o: StickerOptions, onProgress?: (done: number, total: number) => void): Promise<Blob> {
  const entries: ZipEntry[] = [];
  const webp = canEncodeWebp();
  const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());
  for (const [i, id] of STICKER_ORDER.entries()) {
    const c = await drawSticker(id, o);
    const slug = PLANET_BY_ID[id].sanskrit.toLowerCase();
    const n = String(i + 1).padStart(2, '0');
    entries.push({ name: `png/${n}-${slug}.png`, data: await bytes(await canvasBlob(c)) });
    if (webp) entries.push({ name: `webp/${n}-${slug}.webp`, data: await bytes(await webpUnder(c)) });
    if (id === 'sun') {
      const tray = document.createElement('canvas');
      tray.width = tray.height = 96;
      tray.getContext('2d')!.drawImage(c, 0, 0, 96, 96);
      entries.push({ name: 'tray.png', data: await bytes(await canvasBlob(tray)) });
    }
    onProgress?.(i + 1, STICKER_ORDER.length);
  }
  entries.push({ name: 'README.txt', data: new TextEncoder().encode(webp ? README : README.replace(/\n {2}webp\/.*\n/, '\n')) });
  return new Blob([zip(entries) as BlobPart], { type: 'application/zip' });
}
