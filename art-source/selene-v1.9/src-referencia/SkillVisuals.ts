/** Presentation only. Map existing skill IDs to visualKey; do not use this for damage. */
export type Anchor = 'caster' | 'target' | 'projectile';
export interface SkillVisualDef {
  key: string; asset: string; icon: string; frameWidth: number; frameHeight: number;
  frames: number; fps: number; loop: boolean; anchor: Anchor;
  pivot: { x: number; y: number }; groundPivot: { x: number; y: number };
  bodyClip: string;
}
export interface Point { x: number; y: number }
export function visualFrame(def: SkillVisualDef, elapsedSeconds: number): number | null {
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < 0 || def.frames <= 0 || def.fps <= 0) return null;
  const n = Math.floor(elapsedSeconds * def.fps);
  return def.loop ? n % def.frames : n < def.frames ? n : null;
}
/** Coordinates and scale are provided by the existing renderer, in its own units.
 * elapsedSeconds is simulated elapsed visual time. The caller removes sustain instances
 * on the corresponding authoritative status-expiration/removal event. */
export function drawSkillVisual(ctx: CanvasRenderingContext2D, image: CanvasImageSource,
  def: SkillVisualDef, elapsedSeconds: number, point: Point, scale: number, facing: 1 | -1 = 1,
  groundAligned = false): boolean {
  const f = visualFrame(def, elapsedSeconds);
  if (f === null || !Number.isFinite(scale) || scale <= 0 || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return false;
  const p = groundAligned ? def.groundPivot : def.pivot;
  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(point.x), Math.round(point.y));
    ctx.scale(scale * facing, scale);
    ctx.drawImage(image, f * def.frameWidth, 0, def.frameWidth, def.frameHeight,
      -p.x, -p.y, def.frameWidth, def.frameHeight);
  } finally { ctx.restore(); }
  return true;
}
