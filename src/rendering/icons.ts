import { OUTLINE } from './sprites';
import { gridToCanvas, type Palette } from './pixelGrid';

/** Original pixel-art icon set shared by the canvas HUD and HTML menus. */
const ICON_PALETTE: Palette = {
  k: OUTLINE,
  w: '#f2ead8',
  h: '#8b95a5',
  H: '#d6dee8',
  W: '#d6dee8',
  s: '#f0c08a',
  e: '#2a1d2e',
  c: '#4f6fa8',
  C: '#7fa3e0',
  G: '#e2b043',
  g: '#a8741f',
  y: '#ffd23f',
  b: '#6b4426',
  B: '#9a6a3c',
  d: '#5a4b66',
  r: '#c7372f',
  p: '#6b3fa0',
  P: '#9b6bd3',
  n: '#5bd15b',
};

const ICONS: Record<string, readonly string[]> = {
  character: [
    '....kkkk....',
    '...khHHhk...',
    '..khHhhhhk..',
    '..khhhhhhk..',
    '..kssssssk..',
    '..ksessesk..',
    '..kssssssk..',
    '...kssssk...',
    '..kkkkkkkk..',
    '.kcccccccck.',
    'kccCccccCcck',
    'kkkkkkkkkkkk',
  ],
  equipment: [
    '..kk....kk..',
    '.khhk..khhk.',
    'khHhhkkhhHhk',
    'khHhhhhhhHhk',
    '.khHhhhhhHk.',
    '..khhGGhhk..',
    '..khhGGhhk..',
    '..khhhhhhk..',
    '..khHhhHhk..',
    '..khhhhhhk..',
    '...kkkkkk...',
  ],
  inventory: [
    '....kkkk....',
    '...kbkkbk...',
    '...kk..kk...',
    '..kkkkkkkk..',
    '.kBBBBBBBBk.',
    'kBBbbbbbbBBk',
    'kBbbbGGbbbBk',
    'kBbbbGGbbbBk',
    'kBbbbbbbbbBk',
    'kBbbbbbbbbBk',
    '.kbbbbbbbbk.',
    '..kkkkkkkk..',
  ],
  skills: [
    '............',
    '.kkkkkkkkkk.',
    'kPPPPPPPPPPk',
    'kPppppppppPk',
    'kPppyyyyppPk',
    'kPpyppppypPk',
    'kPppyyyyppPk',
    'kPppppppppPk',
    'kPPPPPPPPPPk',
    'kwwwwwwwwwwk',
    'kkkkkkkkkkkk',
  ],
  classes: [
    'kk........kk',
    'kHk......kHk',
    '.kHk....kHk.',
    '..kHk..kHk..',
    '...kHkkHk...',
    '....kHHk....',
    '....kHHk....',
    '...kGkkGk...',
    '..kGk..kGk..',
    '.kbk....kbk.',
    'kbk......kbk',
    'kk........kk',
  ],
  dungeon: [
    '...kkkkkk...',
    '..kddddddk..',
    '.kddbbbbddk.',
    '.kdbBbbBbdk.',
    'kddbBbbBbddk',
    'kdbbBbbBbbdk',
    'kdbbBbbBbbdk',
    'kdbbBbGBbbdk',
    'kdbbBbbBbbdk',
    'kdbbBbbBbbdk',
    'kdbbbbbbbbdk',
    'kkkkkkkkkkkk',
  ],
  stats: [
    '............',
    '........kkk.',
    '........knk.',
    '....kkk.knk.',
    '....kyk.knk.',
    '....kyk.knk.',
    'kkk.kyk.knk.',
    'krk.kyk.knk.',
    'krk.kyk.knk.',
    'krk.kyk.knk.',
    'kkkkkkkkkkkk',
  ],
  prestige: [
    'k....kk....k',
    'kk..kGGk..kk',
    'kGk.kGGk.kGk',
    'kGGkGGGGkGGk',
    'kGGGGGGGGGGk',
    'kGGGGGGGGGGk',
    'kGgrgGGgCgGk',
    'kGGGGGGGGGGk',
    'kggggggggggk',
    'kkkkkkkkkkkk',
  ],
  coin: ['..kkkk..', '.kyyyGk.', 'kyGyyyGk', 'kyGyyyGk', 'kyGyyyGk', 'kGyyyGgk', '.kGGGgk.', '..kkkk..'],
  heart: ['.kk.kk.', 'krrkrrk', 'krwrrrk', 'krrrrrk', '.krrrk.', '..krk..', '...k...'],
  floor: ['.....kk', '.....dk', '...kkdk', '...dddk', '.kkdddk', '.dddddk', 'kkkkkkk'],
  xp: ['...k...', '..kyk..', 'kkkykkk', 'kyyyyyk', '.kyyyk.', 'kyk.kyk', 'kk...kk'],
  skull: ['.kkkkk.', 'kwwwwwk', 'kwewewk', 'kwwwwwk', '.kwewk.', '.kkkkk.'],
  lock: ['..kkkk..', '.kk..kk.', '.k....k.', 'kkkkkkkk', 'kGGGGGGk', 'kGGkkGGk', 'kGGkkGGk', 'kGGGGGGk', 'kkkkkkkk'],
  close: ['kk...kk', 'kwk.kwk', '.kwkwk.', '..kwk..', '.kwkwk.', 'kwk.kwk', 'kk...kk'],
  slot_weapon: [
    '..........kk',
    '.........kWk',
    '........kWk.',
    '.......kWk..',
    '......kWk...',
    '.....kWk....',
    '..k.kWk.....',
    '..kkWk......',
    '...kGk......',
    '..kbkGk.....',
    '.kbk.kk.....',
    '.kk.........',
  ],
  slot_helmet: [
    '............',
    '....kkkk....',
    '...khHHhk...',
    '..khHhhhhk..',
    '..khhhhhhk..',
    '..khhhhhhk..',
    '..khkkkkhk..',
    '..khk..khk..',
    '..khk..khk..',
    '..kkk..kkk..',
  ],
  slot_gloves: [
    '............',
    '....k.k.k...',
    '...kbkbkbk..',
    '...kbkbkbk..',
    '..kkbbbbbk..',
    '.kbkbbbbbk..',
    '.kbbbbbbbk..',
    '..kbbbbbbk..',
    '...kbbbbk...',
    '...kGGGGk...',
    '...kkkkkk...',
  ],
  slot_boots: [
    '............',
    '...kkkkk....',
    '...kbbbk....',
    '...kbbbk....',
    '...kbbbk....',
    '...kbbbk....',
    '...kbbbkkk..',
    '...kbbbbbbk.',
    '..kbbbbbbbbk',
    '..kGGGGGGGGk',
    '..kkkkkkkkkk',
  ],
  slot_ring: [
    '............',
    '....kkkk....',
    '...kCwCck...',
    '....kcck....',
    '...kGGGGk...',
    '..kGk..kGk..',
    '.kGk....kGk.',
    '.kGk....kGk.',
    '.kGk....kGk.',
    '..kGk..kGk..',
    '...kkkkkk...',
  ],
  slot_amulet: [
    '..k......k..',
    '...k....k...',
    '....k..k....',
    '.....kk.....',
    '....kGGk....',
    '...kGrrGk...',
    '..kGrwrrGk..',
    '..kGrrrrGk..',
    '...kGrrGk...',
    '....kGGk....',
    '.....kk.....',
  ],
};

export type IconName = keyof typeof ICONS;

const canvasCache = new Map<string, HTMLCanvasElement>();
const urlCache = new Map<string, string>();

export function getIcon(name: IconName, override?: string): HTMLCanvasElement {
  const key = `${name}#${override ?? ''}`;
  let canvas = canvasCache.get(key);
  if (!canvas) {
    const rows = ICONS[name];
    if (!rows) throw new Error(`Unknown icon: ${name}`);
    canvas = gridToCanvas({ palette: ICON_PALETTE, rows }, override);
    canvasCache.set(key, canvas);
  }
  return canvas;
}

/** Data URL for use in <img>; scale with CSS `image-rendering: pixelated`. */
export function iconUrl(name: IconName, override?: string): string {
  const key = `${name}#${override ?? ''}`;
  let url = urlCache.get(key);
  if (!url) {
    url = getIcon(name, override).toDataURL();
    urlCache.set(key, url);
  }
  return url;
}

/** Ready-to-insert <img> markup. */
export function iconImg(name: IconName, size: number, extraClass = '', override?: string): string {
  return `<img class="px-icon ${extraClass}" src="${iconUrl(name, override)}" width="${size}" height="${size}" alt="" draggable="false">`;
}

export function iconNames(): string[] {
  return Object.keys(ICONS);
}
