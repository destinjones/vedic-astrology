import type { PlanetId } from '../types/chart';
import manifest from '../../../../assets/3d/manifest.json';

/**
 * The app's artwork from assets/3d (served at /cosmos/ by vite.config.ts).
 * Conventions (manifest.conventions): 0° sidereal Aries at 3 o'clock,
 * longitude increasing counter-clockwise; three.js position is
 * (r·cos(lon), h, −r·sin(lon)).
 */
export const COSMOS_BASE = `${import.meta.env.BASE_URL}cosmos/`;
export const cosmos = (path: string) => COSMOS_BASE + path;

const GRAHA_SLUG: Record<PlanetId, string> = {
  sun: 'surya', moon: 'chandra', mars: 'mangala', mercury: 'budha', jupiter: 'guru',
  venus: 'shukra', saturn: 'shani', rahu: 'rahu', ketu: 'ketu',
};

const grahaBySlug = Object.fromEntries(manifest.grahas.map((g) => [g.id, g]));

export interface GrahaArt {
  image: string;
  /** A small round picture on night, for charts, lists and timelines. */
  orb: string;
  /** A wide picture with the graha at the right and room for words at the left, and the same at half its width. */
  banner: string;
  bannerSmall: string;
  /** Colour and relief for a sphere in the 3D sky. */
  skin: string;
  relief?: string;
  glow: string;
}

export const grahaArt = (id: PlanetId): GrahaArt => {
  const g = grahaBySlug[GRAHA_SLUG[id]];
  return { image: cosmos(g.image.path), orb: cosmos(g.orb.path), banner: cosmos(g.banner.path), bannerSmall: cosmos(g.banner.small.path), skin: cosmos(g.skin.path), relief: g.relief && cosmos(g.relief.path), glow: g.glow };
};

/** sign 1–12 → medallion image; `small` is enough up to 80 px on a sharp screen */
export const rashiArt = (sign: number, small = false) => cosmos(manifest.rashis[sign - 1][small ? 'small' : 'image'].path);

/** nakshatra 1–27 → medallion image */
export const nakshatraArt = (num: number, small = false) => cosmos(manifest.nakshatras[num - 1][small ? 'small' : 'image'].path);

/** The painted pictures that open each chapter of the app and the reports. */
export type SceneName = keyof typeof manifest.scenes;
export const sceneArt = (name: SceneName, small = false) => cosmos((small ? manifest.scenes[name].small : manifest.scenes[name]).path);

export const ART = {
  wheelTop: cosmos(manifest.wheel.top.path),
  /** The same plate at the size a screen shows it. */
  wheelDisc: cosmos(manifest.wheel.disc.path),
  wheelHero: cosmos(manifest.wheel.hero.path),
  heroDesktop: cosmos(manifest.backgrounds.heroDesktop.path),
  heroMobile: cosmos(manifest.backgrounds.heroMobile.path),
  cosmosDesktop: cosmos(manifest.backgrounds.cosmosDesktop.path),
  cosmosMobile: cosmos(manifest.backgrounds.cosmosMobile.path),
  cover: cosmos(manifest.pages.cover.path),
  paper: cosmos(manifest.pages.paper.path),
  plate: cosmos(manifest.pages.plate.path),
  /** The night behind the first screen: wide over hills and a temple, or upright for a phone. */
  birth: cosmos(manifest.pages.birth.path),
  birthTall: cosmos(manifest.pages.birthTall.path),
  /** A plum nebula with room for words on it. */
  nebula: cosmos(manifest.pages.cover.path),
  radii: manifest.conventions.wheelRadii,
};

/** What the 3D sky is dressed in, besides the grahas' skins. */
export const SKY_ART = {
  night: cosmos(manifest.sky3d.sky.path),
  wheel: cosmos(manifest.sky3d.wheel.path),
  wheelRelief: cosmos(manifest.sky3d.wheelRelief.path),
  wheelMetal: cosmos(manifest.sky3d.wheelMetal.path),
  rings: cosmos(manifest.sky3d.rings.path),
};
