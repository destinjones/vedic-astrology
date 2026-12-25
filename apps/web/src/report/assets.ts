import type { PlanetId } from '../types/chart';
import { ART, grahaArt, nakshatraArt, rashiArt, sceneArt, type SceneName } from '../data/art';
import { C } from './theme';

/** An image ready for jsPDF: a JPEG data URL plus its pixel size and a stable alias so it is embedded once. */
export interface Img { data: string; w: number; h: number; alias: string }

function load(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load ${url}`));
    img.src = url;
  });
}

interface Prep {
  /** Size in pixels. The picture fills it, and what does not fit is cut off evenly. Without a height it keeps its shape. */
  w: number;
  h?: number;
  /** Background the transparent parts are flattened onto. */
  bg?: string;
  quality?: number;
  /** Rotate clockwise by this many degrees (round pictures). */
  rotate?: number;
  /** Darken the foot of the picture to night, so a title can sit on it: where it starts and where it is darkest, from 0 (top) to 1. */
  foot?: [number, number];
  /** How dark the foot gets, from 0 to 1. */
  deep?: number;
}

/**
 * Turn a webp from the art set into a JPEG, which jsPDF can embed as it is. JPEG has no
 * transparency, so the artwork is flattened onto the colour of whatever it sits on.
 */
async function prepare(url: string, alias: string, p: Prep): Promise<Img> {
  const img = await load(url);
  const { w } = p;
  const h = p.h ?? Math.round((w * img.naturalHeight) / img.naturalWidth);
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d')!;
  g.fillStyle = p.bg ?? C.night;
  g.fillRect(0, 0, w, h);
  g.imageSmoothingQuality = 'high';
  if (p.rotate) {
    g.translate(w / 2, h / 2);
    g.rotate((p.rotate * Math.PI) / 180);
    g.translate(-w / 2, -h / 2);
  }
  const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  g.drawImage(img, (w - img.naturalWidth * s) / 2, (h - img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s);
  if (p.foot) {
    const fade = g.createLinearGradient(0, h * p.foot[0], 0, h * p.foot[1]);
    for (let i = 0; i <= 8; i++) fade.addColorStop(i / 8, `rgba(8, 10, 34, ${(p.deep ?? 0.84) * (i / 8) ** 1.3})`);
    g.fillStyle = fade;
    g.fillRect(0, h * p.foot[0], w, h);
  }
  return { data: cv.toDataURL('image/jpeg', p.quality ?? 0.84), w, h, alias };
}

export interface ReportArt {
  /** Warm paper with a fine gold border, under every page. */
  paper: Img;
  /** The night sky of the cover and the dark pages. */
  sky: Img;
  /** The jewelled plate under the birth charts. */
  plate: Img;
  /** The gold wheel, turned so the ascendant sits at 9 o'clock. Draw it with `wheelWithPlanets`. */
  wheel: Img;
  /** The nine grahas as small round pictures. */
  orb: Record<PlanetId, Img>;
  /** The picture across the top of a chapter's first page. */
  scene: (name: SceneName) => Promise<Img>;
  /** The wide picture above a graha's own pages. */
  banner: (id: PlanetId) => Promise<Img>;
  /** Gold medallions. Draw them with `doc.medal`. */
  rashi: (sign: number) => Promise<Img>;
  nakshatra: (num: number) => Promise<Img>;
}

const IDS: PlanetId[] = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'rahu', 'ketu'];
const GOLD = '#B98A3A';
/** Pictures with detail all the way down, which need a darker foot for the title to read. */
const BUSY = new Set<SceneName>(['wheel', 'houses', 'varga', 'yoga']);

/** `ascendant` turns the wheel; without one (the year calendar) the wheel keeps Aries at 3 o'clock. */
export async function loadArt(ascendant = 180): Promise<ReportArt> {
  const memo = new Map<string, Promise<Img>>();
  const once = (alias: string, url: string, p: Prep) => { if (!memo.has(alias)) memo.set(alias, prepare(url, alias, p)); return memo.get(alias)!; };
  const [paper, sky, plate, wheel, ...orbs] = await Promise.all([
    prepare(ART.paper, 'paper', { w: 1100, quality: 0.8 }),
    prepare(ART.cover, 'sky', { w: 1100, quality: 0.8 }),
    prepare(ART.plate, 'plate', { w: 960, quality: 0.84 }),
    prepare(ART.wheelTop, 'wheel', { w: 1360, bg: GOLD, rotate: ascendant - 180 }),
    ...IDS.map((id) => prepare(grahaArt(id).orb, `orb-${id}`, { w: 176, quality: 0.86 })),
  ]);
  return {
    paper, sky, plate, wheel,
    orb: Object.fromEntries(IDS.map((id, i) => [id, orbs[i]])) as Record<PlanetId, Img>,
    scene: (name) => once(`scene-${name}`, sceneArt(name), { w: 1180, h: 772, quality: 0.8, ...(BUSY.has(name) ? { foot: [0.36, 0.7], deep: 0.95 } : { foot: [0.42, 0.8] }) }),
    banner: (id) => once(`banner-${id}`, grahaArt(id).banner, { w: 1180, h: 424, quality: 0.8 }),
    rashi: (s) => once(`rashi-${s}`, rashiArt(s), { w: 320, bg: GOLD }),
    nakshatra: (n) => once(`nak-${n}`, nakshatraArt(n), { w: 320, bg: GOLD }),
  };
}
