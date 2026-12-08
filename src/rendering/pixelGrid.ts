/** Shared helpers to turn character grids + palettes into canvases. */
export type Palette = Readonly<Record<string, string>>;

export interface GridDefinition {
  palette: Palette;
  rows: readonly string[];
}

export function gridSize(rows: readonly string[]): { width: number; height: number } {
  return { width: Math.max(0, ...rows.map((r) => r.length)), height: rows.length };
}

export function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  return canvas;
}

export function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D context unavailable');
  ctx.imageSmoothingEnabled = false;
  return ctx;
}

/** Paints a grid onto `ctx` at (ox, oy). `override` paints every pixel one color (hit flash, silhouettes). */
export function paintGrid(
  ctx: CanvasRenderingContext2D,
  def: GridDefinition,
  ox = 0,
  oy = 0,
  override?: string,
): void {
  def.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === undefined || ch === '.' || ch === ' ') continue;
      const color = def.palette[ch];
      if (!color) continue;
      ctx.fillStyle = override ?? color;
      ctx.fillRect(ox + x, oy + y, 1, 1);
    }
  });
}

export function gridToCanvas(def: GridDefinition, override?: string): HTMLCanvasElement {
  const { width, height } = gridSize(def.rows);
  const canvas = createCanvas(width, height);
  paintGrid(context2d(canvas), def, 0, 0, override);
  return canvas;
}
