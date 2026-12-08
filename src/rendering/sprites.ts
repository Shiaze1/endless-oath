/**
 * Provisional pixel-art sprites defined as character grids. Each character maps
 * to a palette color ('.' is transparent). They are pre-rendered once to
 * offscreen canvases. Final art (PNG sprite sheets in public/assets) can later
 * replace these through the same `SpriteSheet` interface.
 */
export interface SpriteDefinition {
  palette: Record<string, string>;
  rows: readonly string[];
}

const OUTLINE = '#1a1220';

export const SPRITES: Record<string, SpriteDefinition> = {
  warrior: {
    palette: {
      k: OUTLINE,
      h: '#7d8796', // helmet
      H: '#c3ccd8', // helmet highlight
      r: '#c7372f', // plume / cape
      s: '#f0c08a', // skin
      e: '#2a1d2e', // eyes / visor slit
      a: '#5a6b8c', // armor
      A: '#8ea2c4', // armor highlight
      S: '#8a5a2b', // shield wood
      G: '#e2b043', // gold trim
      w: '#e6eef5', // blade
      W: '#9fb0c0', // blade shade
      b: '#5b3b22', // boots / belt
      p: '#3d4a66', // legs
    },
    rows: [
      '......rr..........',
      '.....rrr..........',
      '....kkkkkk........',
      '...khHHHHhk.......',
      '...khHhhhhk.......',
      '...kkeekeek.......',
      '...ksssssk........',
      '....kssssk......k.',
      '..kkkaAAAkk....kWk',
      '.kSSkaAAAAak...kwk',
      'kSGSSkaAAAak...kwk',
      'kSGGSkbbbbbk...kwk',
      'kSGSSkaaaaak..kkwk',
      '.kSSkkaaaakkkkGGGk',
      '..kk.kppppk...kbk.',
      '.....kpkkpk...kk..',
      '.....kpk.kpk......',
      '....kbbk.kbbk.....',
      '....kkkk.kkkk.....',
    ],
  },
  green_slime: {
    palette: {
      k: OUTLINE,
      g: '#4fb04a',
      G: '#9be06a',
      d: '#2f7a37',
      w: '#ffffff',
      e: '#1a1220',
    },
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
};

export interface SpriteSheet {
  normal: HTMLCanvasElement;
  flash: HTMLCanvasElement;
  width: number;
  height: number;
}

function renderGrid(def: SpriteDefinition, override?: string): HTMLCanvasElement {
  const width = Math.max(...def.rows.map((r) => r.length));
  const height = def.rows.length;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D context unavailable');
  def.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === undefined || ch === '.') continue;
      const color = def.palette[ch];
      if (!color) continue;
      ctx.fillStyle = override ?? color;
      ctx.fillRect(x, y, 1, 1);
    }
  });
  return canvas;
}

const cache = new Map<string, SpriteSheet>();

export function getSprite(key: string): SpriteSheet {
  const cached = cache.get(key);
  if (cached) return cached;
  const def = SPRITES[key];
  if (!def) throw new Error(`Unknown sprite: ${key}`);
  const normal = renderGrid(def);
  const sheet: SpriteSheet = {
    normal,
    flash: renderGrid(def, '#ffffff'),
    width: normal.width,
    height: normal.height,
  };
  cache.set(key, sheet);
  return sheet;
}
