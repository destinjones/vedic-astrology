/**
 * Plain-English shorthand for the "You" page and the quiz: what a sign, planet and house stand for in
 * the Vedic tradition, in everyday words. The full written readings live in @vedic/interpretations.
 */
import type { PlanetId } from '../types/chart';

/** Sign 1–12, as a few everyday traits. */
export const SIGN_TRAITS = [
  'direct, brave and quick to start', 'steady, sensual and patient', 'curious, talkative and quick-witted', 'caring, protective and sensitive',
  'warm, proud and generous', 'precise, helpful and practical', 'fair-minded, charming and sociable', 'intense, private and determined',
  'hopeful, frank and big-picture', 'ambitious, disciplined and realistic', 'independent, inventive and community-minded', 'gentle, imaginative and compassionate',
];

export const PLANET_ROLE: Record<PlanetId, { title: string; about: string }> = {
  sun: { title: 'Your spark', about: 'identity, confidence and how you lead' },
  moon: { title: 'Your heart', about: 'moods, needs and what feels like home' },
  mars: { title: 'Your fire', about: 'drive, courage and how you fight' },
  mercury: { title: 'Your voice', about: 'thinking, talking and learning' },
  jupiter: { title: 'Your luck', about: 'wisdom, growth and good fortune' },
  venus: { title: 'Your love', about: 'romance, beauty and pleasure' },
  saturn: { title: 'Your teacher', about: 'patience, duty and hard-won strength' },
  rahu: { title: 'Your hunger', about: 'ambition and the unfamiliar thing you chase' },
  ketu: { title: 'Your gift', about: 'instincts you already have and can let go of' },
};

/** House 1–12, as the part of life it covers. */
export const HOUSE_AREA = [
  'you and your body', 'money, family and speech', 'courage, siblings and effort', 'home, mother and inner peace',
  'creativity, romance and children', 'work routines, health and rivals', 'partnership and marriage', 'change, secrets and shared money',
  'luck, teachers and beliefs', 'career and reputation', 'friends, gains and hopes', 'rest, travel and letting go',
];

/** What a planet's own period (dasha) tends to be about. */
export const CHAPTER_THEME: Record<PlanetId, string> = {
  sun: 'stepping forward, recognition and finding your authority',
  moon: 'feelings, home, family and being nourished',
  mars: 'action, competition and building with energy',
  mercury: 'learning, business, communication and new skills',
  jupiter: 'growth, teachers, children and opportunities opening',
  venus: 'relationships, comfort, art and enjoying life',
  saturn: 'hard work, responsibility and results that last',
  rahu: 'big ambitions, new worlds and restless change',
  ketu: 'letting go, turning inward and clearing the decks',
};

export const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
