import { createRng } from '../core/Random';

/** Pre-renders the static dungeon backdrop (stone wall + tiled floor). */
export function renderDungeonBackground(width: number, height: number, groundY: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D context unavailable');
  const rng = createRng(1337);

  // Wall
  ctx.fillStyle = '#231c2b';
  ctx.fillRect(0, 0, width, groundY);
  const brickW = 16;
  const brickH = 8;
  for (let y = 0; y < groundY; y += brickH) {
    const offset = (y / brickH) % 2 === 0 ? 0 : brickW / 2;
    for (let x = -brickW; x < width + brickW; x += brickW) {
      const shade = 40 + Math.floor(rng.next() * 14);
      ctx.fillStyle = `rgb(${shade}, ${shade - 6}, ${shade + 8})`;
      ctx.fillRect(x + offset + 1, y + 1, brickW - 1, brickH - 1);
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(x + offset + 1, y + 1, brickW - 1, 1);
      if (rng.next() < 0.08) {
        ctx.fillStyle = '#3c5a3a'; // moss
        ctx.fillRect(x + offset + 2 + Math.floor(rng.next() * 10), y + brickH - 2, 3, 1);
      }
    }
  }
  // Darken the wall top for depth
  const grad = ctx.createLinearGradient(0, 0, 0, groundY);
  grad.addColorStop(0, 'rgba(8,4,12,0.75)');
  grad.addColorStop(1, 'rgba(8,4,12,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, groundY);

  // Floor
  ctx.fillStyle = '#2e2533';
  ctx.fillRect(0, groundY, width, height - groundY);
  ctx.fillStyle = '#4a3d52';
  ctx.fillRect(0, groundY, width, 2);
  const tile = 20;
  for (let y = groundY + 2; y < height; y += 10) {
    const offset = ((y - groundY) / 10) % 2 === 0 ? 0 : tile / 2;
    for (let x = -tile; x < width + tile; x += tile) {
      const shade = 50 + Math.floor(rng.next() * 10);
      ctx.fillStyle = `rgb(${shade}, ${shade - 8}, ${shade + 2})`;
      ctx.fillRect(x + offset + 1, y + 1, tile - 1, 9);
    }
  }
  const floorShade = ctx.createLinearGradient(0, groundY, 0, height);
  floorShade.addColorStop(0, 'rgba(0,0,0,0)');
  floorShade.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = floorShade;
  ctx.fillRect(0, groundY, width, height - groundY);
  return canvas;
}
