import { context2d, createCanvas } from './pixelGrid';

/** Width of the repeating backdrop tile (multiple of the brick/tile sizes). */
export const BACKDROP_TILE_WIDTH = 192;
/** Torch positions inside one tile; flames are animated by the renderer. */
export const TORCH_POSITIONS: readonly number[] = [36, 132];

function hash(a: number, b: number): number {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Pre-renders one seamless dungeon tile: wall, decorations and floor. */
export function renderBackdropTile(height: number, groundY: number): HTMLCanvasElement {
  const width = BACKDROP_TILE_WIDTH;
  const canvas = createCanvas(width, height);
  const ctx = context2d(canvas);

  // Wall bricks (shade keyed by wrapped position, so the tile is seamless)
  ctx.fillStyle = '#1b1522';
  ctx.fillRect(0, 0, width, groundY);
  const bw = 16;
  const bh = 8;
  for (let row = 0; row * bh < groundY; row++) {
    const y = row * bh;
    const offset = row % 2 === 0 ? 0 : bw / 2;
    for (let x = -bw + offset; x < width + bw; x += bw) {
      const key = ((x % width) + width) % width;
      const r = hash(key, row);
      const shade = 38 + Math.floor(r * 14);
      ctx.fillStyle = `rgb(${shade},${shade - 7},${shade + 9})`;
      ctx.fillRect(x + 1, y + 1, bw - 1, bh - 1);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(x + 1, y + 1, bw - 1, 1);
      if (r > 0.9) {
        ctx.fillStyle = '#3d5c3b'; // moss
        ctx.fillRect(x + 3 + Math.floor(r * 40) % 9, y + bh - 2, 3, 1);
      } else if (r < 0.06) {
        ctx.fillStyle = '#16111c'; // crack
        ctx.fillRect(x + 6, y + 2, 1, 2);
        ctx.fillRect(x + 7, y + 4, 1, 2);
      }
    }
  }

  // Hanging banner
  const bx = 84;
  ctx.fillStyle = '#3a2a1e';
  ctx.fillRect(bx - 2, 10, 24, 2);
  ctx.fillStyle = '#7a1f22';
  ctx.fillRect(bx, 12, 20, 26);
  ctx.fillStyle = '#9a2a2a';
  ctx.fillRect(bx, 12, 2, 26);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = '#7a1f22';
    ctx.fillRect(bx + i * 4, 38, 2, 3 - (i % 2));
  }
  // Emblem: a small gold shield crest with a dark gem
  ctx.fillStyle = '#e2b043';
  ctx.fillRect(bx + 6, 17, 8, 7);
  ctx.fillRect(bx + 7, 24, 6, 2);
  ctx.fillRect(bx + 8, 26, 4, 2);
  ctx.fillRect(bx + 9, 28, 2, 1);
  ctx.fillStyle = '#a8741f';
  ctx.fillRect(bx + 10, 17, 4, 7);
  ctx.fillRect(bx + 10, 24, 3, 2);
  ctx.fillRect(bx + 10, 26, 2, 2);
  ctx.fillStyle = '#3a1418';
  ctx.fillRect(bx + 9, 20, 2, 3);

  // Chains
  for (const cx of [20, 168]) {
    for (let y = 0; y < 30; y += 3) {
      ctx.fillStyle = y % 6 === 0 ? '#4a4452' : '#35303d';
      ctx.fillRect(cx, y, 2, 2);
    }
    ctx.fillStyle = '#4a4452';
    ctx.fillRect(cx - 2, 30, 6, 2);
  }

  // Torch brackets
  for (const tx of TORCH_POSITIONS) {
    ctx.fillStyle = '#3a2a1e';
    ctx.fillRect(tx - 1, 30, 3, 9);
    ctx.fillStyle = '#5b4030';
    ctx.fillRect(tx - 3, 29, 7, 2);
  }

  // Depth gradient at the top of the wall
  const grad = ctx.createLinearGradient(0, 0, 0, groundY);
  grad.addColorStop(0, 'rgba(6,3,10,0.7)');
  grad.addColorStop(0.6, 'rgba(6,3,10,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, groundY);

  // Floor
  ctx.fillStyle = '#2b2230';
  ctx.fillRect(0, groundY, width, height - groundY);
  ctx.fillStyle = '#54465c';
  ctx.fillRect(0, groundY, width, 1);
  ctx.fillStyle = '#3c3144';
  ctx.fillRect(0, groundY + 1, width, 1);
  const tw = 16;
  for (let row = 0; groundY + 2 + row * 6 < height; row++) {
    const y = groundY + 2 + row * 6;
    const offset = row % 2 === 0 ? 0 : tw / 2;
    for (let x = -tw + offset; x < width + tw; x += tw) {
      const key = ((x % width) + width) % width;
      const shade = 46 + Math.floor(hash(key, row + 99) * 10) - row * 4;
      ctx.fillStyle = `rgb(${shade},${shade - 8},${shade + 2})`;
      ctx.fillRect(x + 1, y + 1, tw - 1, 5);
    }
  }
  return canvas;
}
