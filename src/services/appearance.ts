/**
 * Little details that make each companion's face its own: some wear glasses,
 * some have freckles, some have a mole, and plenty have none of these.
 */
import type { CompanionIdentity, CompanionLook } from '../types';

export const GLASSES_STYLES: Array<NonNullable<CompanionLook['glasses']>> = ['round', 'rectangle', 'cat-eye', 'visor'];

/** Where a mole can sit, in face coordinates (500 x 360 drawing). */
const MOLE_SPOTS: Array<[number, number]> = [
  [300, 252], // right cheek, near the mouth
  [204, 258], // left cheek, near the mouth
  [288, 292], // below the lip, right
  [338, 214], // high on the right cheek
  [160, 214], // high on the left cheek
  [262, 118], // forehead, off centre
];

type Rand = () => number;

function seeded(seed: string): Rand {
  // Small, fast deterministic generator (mulberry32) seeded from a string hash.
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Picks a fresh random look. Roughly: 35% glasses, 35% freckles, 25% a mole. */
export function generateLook(rand: Rand = Math.random): CompanionLook {
  const glasses = rand() < 0.35 ? GLASSES_STYLES[Math.floor(rand() * GLASSES_STYLES.length)] : undefined;
  const freckles = rand() < 0.35;
  const moleSpot = rand() < 0.25 ? MOLE_SPOTS[Math.floor(rand() * MOLE_SPOTS.length)] : undefined;
  return {
    glasses,
    freckles,
    // Freckle pattern differs from companion to companion.
    freckleSeed: freckles ? Math.floor(rand() * 1e6) : undefined,
    mole: moleSpot ? { x: moleSpot[0], y: moleSpot[1] } : undefined,
  };
}

/**
 * The companion's look. Companions created before looks existed get one
 * derived from their id, so it stays the same every time the app opens.
 */
export function lookFor(identity: Pick<CompanionIdentity, 'id' | 'name' | 'persona'>): CompanionLook {
  return identity.persona?.look || generateLook(seeded(`${identity.id}:${identity.name}`));
}

/** Freckle dot positions for a seed: a soft scatter across both cheeks and the nose bridge. */
export function frecklePositions(seed = 1): Array<{ x: number; y: number; r: number }> {
  const rand = seeded(`freckles:${seed}`);
  const dots: Array<{ x: number; y: number; r: number }> = [];
  const cluster = (cx: number, cy: number, n: number, spreadX: number, spreadY: number) => {
    for (let i = 0; i < n; i++) {
      dots.push({
        x: cx + (rand() - 0.5) * spreadX,
        y: cy + (rand() - 0.5) * spreadY,
        r: 1.1 + rand() * 1.1,
      });
    }
  };
  const n = 7 + Math.floor(rand() * 4);
  cluster(172, 226, n, 46, 20);
  cluster(328, 226, n, 46, 20);
  cluster(250, 214, 3 + Math.floor(rand() * 2), 22, 8);
  return dots;
}

/** Plain-language description for prompts and the identity card. */
export function describeLook(look: CompanionLook): string {
  const parts: string[] = [];
  if (look.glasses) parts.push(look.glasses === 'visor' ? 'a sleek visor' : `${look.glasses === 'cat-eye' ? 'cat-eye' : look.glasses} glasses`);
  if (look.freckles) parts.push('freckles');
  if (look.mole) parts.push('a little beauty mark');
  return parts.join(', ');
}
