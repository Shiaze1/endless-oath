import { VISUAL_SLOT_ORDER, type Appearance } from '../characters/Appearance';
import { context2d, createCanvas, gridToCanvas, paintGrid, type GridDefinition, type Palette } from './pixelGrid';

/**
 * Original provisional pixel art. Characters are composed from layers that
 * share one 16×18 frame and one palette, so any body can wear any equipment
 * layer. Final art can replace these grids behind the same `SpriteSheet` API.
 */
export const OUTLINE = '#1a1220';
export const CHARACTER_FRAME = { width: 16, height: 18 } as const;

export const CHARACTER_PALETTE: Palette = {
  k: OUTLINE,
  s: '#f0c08a', // skin
  e: '#2a1d2e', // eyes
  H: '#7a4a2a', // hair
  t: '#4f6fa8', // tunic
  b: '#6b4426', // leather / belt
  p: '#3d3a52', // trousers
  f: '#4a2f1e', // boots
  h: '#8b95a5', // steel
  W: '#d6dee8', // steel highlight
  a: '#6a7790', // armor plate
  A: '#a9b6cc', // armor highlight
  G: '#e2b043', // gold trim
  r: '#c7372f', // plume
  S: '#8a5a2b', // shield wood
  R: '#a8322c', // shield paint
};

type FrameRows = readonly string[];

/** Bodies: one entry per animation frame. */
const BODIES: Record<string, Record<'idle' | 'walk', FrameRows>> = {
  human: {
    idle: [
      '................',
      '....kkkkkkkk....',
      '...kHHHHHHHHk...',
      '...kHHHHHHHHk...',
      '...kHssssssHk...',
      '...kssessessk...',
      '...kssssssssk...',
      '....kssssssk....',
      '....kttttttk....',
      '...kkttttttkk...',
      '..kskttttttksk..',
      '...kkttttttkk...',
      '....kbbbbbbk....',
      '....kppkkppk....',
      '....kppkkppk....',
      '....kffkkffk....',
      '...kfffkkfffk...',
      '...kkkkkkkkkk...',
    ],
    walk: [
      '................',
      '....kkkkkkkk....',
      '...kHHHHHHHHk...',
      '...kHHHHHHHHk...',
      '...kHssssssHk...',
      '...kssessessk...',
      '...kssssssssk...',
      '....kssssssk....',
      '....kttttttk....',
      '...kkttttttkk...',
      '..kskttttttksk..',
      '...kkttttttkk...',
      '....kbbbbbbk....',
      '....kppkkppk....',
      '...kppk..kppk...',
      '...kffk..kffk...',
      '..kfffk..kfffk..',
      '..kkkkk..kkkkk..',
    ],
  },
};

/** Equipment layers, aligned to the character frame. Ids are stable. */
const LAYERS: Record<string, FrameRows> = {
  iron_plate: [
    '', '', '', '', '', '', '', '',
    '....kAAAAAAk....',
    '....kAaaaaAk....',
    '....kaAaaAak....',
    '....kaaaaaak....',
    '.......GG.......',
  ],
  iron_helm: [
    '.......rr.......',
    '....khhhhhhk....',
    '...khWWhhhhhk...',
    '...khWhhhhhhk...',
    '...khhhhhhhhk...',
    '...kh......hk...',
  ],
  short_sword: [
    '',
    '',
    '',
    '..............k.',
    '.............kWk',
    '.............kWk',
    '.............kWk',
    '.............kWk',
    '.............kWk',
    '...........kGGGk',
    '.............kbk',
    '..............k.',
  ],
  round_shield: [
    '', '', '', '', '', '', '', '',
    '.kkkk...........',
    'kSRRSk..........',
    'kRGGRk..........',
    'kRGGRk..........',
    'kSRRSk..........',
    '.kSSk...........',
    '..kk............',
  ],
};

/** Standalone sprites (enemies, props). */
const STATIC_SPRITES: Record<string, GridDefinition> = {
  green_slime: {
    palette: { k: OUTLINE, g: '#4fb04a', G: '#9be06a', d: '#2f7a37', w: '#ffffff', e: '#1a1220' },
    rows: [
      '......kkkk......',
      '....kkGGggkk....',
      '...kGGGggggk....',
      '..kGGgggggggk...',
      '..kGgggggggggk..',
      '.kggkwwkgkwwkgk.',
      '.kggkwekgkwekgk.',
      'kgggggggggggggdk',
      'kggggggkkgggggdk',
      'kdgggggggggggddk',
      '.kddgggggggdddk.',
      '..kkkkkkkkkkkk..',
    ],
  },
  // V1.10 — Larva-de-Cipó: lagarta verde-musgo com anéis de cipó e uma folha brotando (lacaio).
  vine_larva: {
    palette: { k: OUTLINE, g: '#7fae3c', G: '#b8dc68', d: '#4a7424', y: '#c9a64a', Y: '#e8d27a', l: '#2f8a3a', L: '#59c25a', w: '#ffffff', e: '#1a1220', m: '#8a2a3a' },
    rows: [
      '.........kk.....',
      '........kLlk....',
      '.......kLlk.....',
      '..kkkkkkklkkkk..',
      '.kGGkGGYkGGYkGk.',
      'kGGwekgykggykggk',
      'kGgeekgykggykgdk',
      'kmggggykggykgddk',
      '.kdddkdkddkdddk.',
      '..kk..kk..kk.kk.',
    ],
  },
  // V1.10 — Sapo-Flecha Corrompido: azul-cobalto com manchas magenta da corrupção, olho saltado (ágil).
  dart_frog: {
    palette: { k: OUTLINE, b: '#2f6fd8', B: '#6fa8ff', n: '#1a3c8a', p: '#d03ad0', P: '#ff8af0', y: '#ffd23f', Y: '#fff3a0', e: '#1a1220', c: '#bcd8ff' },
    rows: [
      '..kkkk..........',
      '.kYyyyk.........',
      '.kyeeyk.kkkkk...',
      'kBkyykkkBBBBBkk.',
      'kBBBBBBBbbpPbBBk',
      'kbbbbbbbbbbbbbnk',
      'kkkkkkbbpPbbbnnk',
      'kcccckbbbbbbnnnk',
      '.kcckbbkkkbbnnk.',
      '.kbbkbk..kbbbnk.',
      'kbbk.k..kbbbbkk.',
      'kkkk....kkkkk...',
    ],
  },
  // V1.10 — Besouro-Couraça: carapaça verde-bronze pesada, patas grossas (blindado).
  shell_beetle: {
    palette: { k: OUTLINE, s: '#3f6e5a', S: '#7fb89a', H: '#c8f0dc', n: '#22413a', o: '#b0823a', O: '#e0b464', e: '#ff6b3a', g: '#5a4a3a' },
    rows: [
      '.......kkkkkkk......',
      '.....kkSSHHSSskk....',
      '....kSSHHSSSSsssk...',
      '..kkkSSSSSSsssssnk..',
      '.kOokSsssssssssnnk..',
      'kOoekSsssskssssnnnk.',
      'koookssssskssssnnnk.',
      '.kkookssnnknnnnnnnk.',
      '...kgkkkkkkkkkkkkk..',
      '..kg.kg..kg..kg.kg..',
      '..kk.kk..kk..kk.kk..',
    ],
  },
  // V1.10 — Macaco-Uivador Sombrio: bruto de pelo roxo-escuro, uivando, braços longos (bruto).
  howler_ape: {
    palette: { k: OUTLINE, f: '#4a3260', F: '#7a5a98', n: '#2a1a3a', s: '#8a6a5a', S: '#b08a72', r: '#ff3a3a', m: '#4a0a18', t: '#f0e8d8' },
    rows: [
      '......kkkkkk......',
      '....kkFFFFffkk....',
      '...kFFffffffffk...',
      '...kfnnnnnnnnfk...',
      '...knrkSSSSkrnk...',
      '...knSSSSSSSSnk...',
      '...kfSSkkkkSSfk...',
      '...kfSkmttmkSfk...',
      '..kkfFSkmmkSffkk..',
      '.kFFkfFkkkkfffkfk.',
      'kFFfkFfffffffkfffk',
      'kFfnkfffffffnknffk',
      'kffnkffffffnnknnfk',
      'kssk.kffffnnk.kssk',
      'kssk.kfnkknnk.kssk',
      '.kk..kfnk.knk..kk.',
      '.....kssk.kssk....',
      '.....kkkk.kkkk....',
    ],
  },
};

export type AnimationFrame = 'idle' | 'walk';

export interface SpriteSheet {
  normal: HTMLCanvasElement;
  flash: HTMLCanvasElement;
  width: number;
  height: number;
}

function sheetFrom(normal: HTMLCanvasElement, flash: HTMLCanvasElement): SpriteSheet {
  return { normal, flash, width: normal.width, height: normal.height };
}

const cache = new Map<string, SpriteSheet>();

export function getSprite(key: string): SpriteSheet {
  const cached = cache.get(key);
  if (cached) return cached;
  const def = STATIC_SPRITES[key];
  if (!def) throw new Error(`Unknown sprite: ${key}`);
  const sheet = sheetFrom(gridToCanvas(def), gridToCanvas(def, '#ffffff'));
  cache.set(key, sheet);
  return sheet;
}

function layerDefs(appearance: Appearance, frame: AnimationFrame): GridDefinition[] {
  const body = BODIES[appearance.body];
  if (!body) throw new Error(`Unknown body: ${appearance.body}`);
  const defs: GridDefinition[] = [{ palette: CHARACTER_PALETTE, rows: body[frame] }];
  for (const slot of VISUAL_SLOT_ORDER) {
    const id = appearance.layers[slot];
    if (!id) continue;
    const rows = LAYERS[id];
    if (!rows) throw new Error(`Unknown layer: ${id}`);
    defs.push({ palette: CHARACTER_PALETTE, rows });
  }
  return defs;
}

function composite(defs: GridDefinition[], override?: string): HTMLCanvasElement {
  const canvas = createCanvas(CHARACTER_FRAME.width, CHARACTER_FRAME.height);
  const ctx = context2d(canvas);
  for (const def of defs) paintGrid(ctx, def, 0, 0, override);
  return canvas;
}

export function appearanceKey(appearance: Appearance): string {
  return [appearance.body, ...VISUAL_SLOT_ORDER.map((s) => appearance.layers[s] ?? '-')].join('|');
}

/** Composes (and caches) a layered character sprite. */
export function getCharacterSprite(appearance: Appearance, frame: AnimationFrame = 'idle'): SpriteSheet {
  const key = `${appearanceKey(appearance)}#${frame}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const defs = layerDefs(appearance, frame);
  const sheet = sheetFrom(composite(defs), composite(defs, '#ffffff'));
  cache.set(key, sheet);
  return sheet;
}

/** Solid-color silhouette, used for locked content previews. */
export function getCharacterSilhouette(appearance: Appearance, color: string): HTMLCanvasElement {
  return composite(layerDefs(appearance, 'idle'), color);
}

/** Returns ids referenced by `appearance` that have no art (empty = valid). */
export function missingArt(appearance: Appearance): string[] {
  const missing: string[] = [];
  if (!BODIES[appearance.body]) missing.push(appearance.body);
  for (const slot of VISUAL_SLOT_ORDER) {
    const id = appearance.layers[slot];
    if (id && !LAYERS[id]) missing.push(id);
  }
  return missing;
}

/** Every character grid (bodies + layers) for validation. */
export function allCharacterGrids(): Array<{ id: string; rows: readonly string[] }> {
  const grids: Array<{ id: string; rows: readonly string[] }> = [];
  for (const [id, frames] of Object.entries(BODIES)) {
    grids.push({ id: `${id}:idle`, rows: frames.idle }, { id: `${id}:walk`, rows: frames.walk });
  }
  for (const [id, rows] of Object.entries(LAYERS)) grids.push({ id, rows });
  return grids;
}
