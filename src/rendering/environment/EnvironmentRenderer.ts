import type { DepthGroup, EnvironmentFrame, ParallaxLayerDef, QualityLevel, TextureSegmentDef } from './EnvironmentTypes';
import { AmbientLifeSystem, type AmbientAgent, type AmbientParticle, type AmbientView } from './AmbientLifeSystem';
import { AssetLibrary } from './AssetLibrary';
import { AMBIENT_EMITTERS, AMBIENT_EVENTS } from './config/ambient.config';
import { biomeForFloor, type BiomeDef } from './config/biomes';
import { DECORATION_SEGMENT_LENGTH } from './config/decorations.config';
import { EnvironmentDirector, type DirectorInput } from './EnvironmentDirector';
import { phaseIndexForFloor } from './EnvironmentTransition';
import { LandmarkManager, type LandmarkContext } from './LandmarkManager';
import { rgbaString } from './Lighting';
import { ProceduralDecorationSystem } from './ProceduralDecorationSystem';
import { floorAtWorldX, worldXForProgress, WorldCamera } from './WorldCamera';
import { loopTilePositions } from './envMath';

export interface EnvironmentUpdate extends DirectorInput {
  /** Hero is walking between encounters (camera may advance). */
  walking: boolean;
}

/** Tiny original pixel figures for procedural fauna (art px). */
const BIRD_FRAMES = [
  ['#...#', '.#.#.', '..#..'],
  ['.....', '#####', '..#..'],
];
const BUTTERFLY_FRAMES = [
  ['##.##', '#####', '.#.#.'],
  ['.#.#.', '.###.', '.#.#.'],
];
const DRAGONFLY = ['.#.#.', '#####', '..#..'];

/**
 * Draws the biome in device pixels, in the official order (V1.5 §8):
 * horizon → deep → background ambient → midground segments/landmarks →
 * midground ambient → terrain (+ environment light) → [actors, skills] →
 * foreground → foreground ambient → screen ambient. The combat renderer
 * draws actors, indicators and HUD between/after these calls.
 */
export class EnvironmentRenderer {
  readonly assets: AssetLibrary;
  readonly director: EnvironmentDirector;
  readonly camera = new WorldCamera();
  private biome: BiomeDef;
  private landmarks: LandmarkManager;
  private decorations: ProceduralDecorationSystem;
  private ambient: AmbientLifeSystem;
  private frame: EnvironmentFrame | null = null;
  private ready = false;
  /** True once at least one decoration sprite is available (none delivered yet). */
  private decorationsActive = false;
  private time = 0;
  private enemiesPerFloor = 5;
  private hidden = false;
  /** Device px per art px and viewport size, set per draw. */
  private k = 1;
  private viewW = 0;
  private readonly gradientCache = new Map<string, CanvasGradient>();
  private gradientKey = '';

  constructor(
    private readonly seed: number,
    quality: QualityLevel,
    baseUrl: string,
  ) {
    this.assets = new AssetLibrary(baseUrl);
    this.director = new EnvironmentDirector(seed, quality);
    this.biome = biomeForFloor(1);
    this.landmarks = new LandmarkManager(this.biome.landmarks, this.biome.segments, this.biome.texture.width, seed);
    this.decorations = new ProceduralDecorationSystem(this.biome.decorations, DECORATION_SEGMENT_LENGTH, seed, this.biome.id);
    this.ambient = this.createAmbient();
    void this.assets.preload(this.biome.id).then(() => {
      this.ready = this.biome.layers.some((l) => this.assets.has(this.layerAssetId(l)));
      this.decorationsActive = this.biome.decorations.some((d) => this.assets.has(d.assetId));
    });
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        this.hidden = document.hidden;
      });
    }
  }

  private createAmbient(): AmbientLifeSystem {
    const deep = this.biome.layers.find((l) => l.role === 'deep');
    return new AmbientLifeSystem({
      seed: this.seed,
      events: AMBIENT_EVENTS,
      emitters: AMBIENT_EMITTERS,
      water: this.biome.water,
      waterfalls: this.biome.waterfalls,
      waterFactor: deep?.factor ?? 0.15,
      hasAsset: (id) => this.assets.has(id),
    });
  }

  get groundY(): number {
    return this.biome.texture.groundY;
  }

  get textureHeight(): number {
    return this.biome.texture.height;
  }

  isReady(): boolean {
    return this.ready;
  }

  setQuality(level: QualityLevel): void {
    this.director.setQuality(level);
  }

  ambientStats(): ReturnType<AmbientLifeSystem['stats']> {
    return this.ambient.stats();
  }

  decorationCacheSize(): number {
    return this.decorations.cacheSize();
  }

  currentFrame(): EnvironmentFrame | null {
    return this.frame;
  }

  private layerAssetId(layer: ParallaxLayerDef): string {
    return `${this.biome.id}.parallax.${layer.id}`;
  }

  /** Sets the camera from dungeon progress; `snap` jumps instead of walking. */
  syncProgress(floor: number, kills: number, enemiesPerFloor: number, snap: boolean): void {
    this.enemiesPerFloor = enemiesPerFloor;
    this.camera.setTarget(worldXForProgress(floor, kills, enemiesPerFloor));
    if (snap) this.camera.snap();
  }

  update(input: EnvironmentUpdate, viewArtWidth: number): void {
    this.time += input.dt;
    if (input.walking || this.camera.getTarget() - this.camera.x > 600) this.camera.update(input.dt);
    this.frame = this.director.update(input);
    if (this.hidden) return;
    const view: AmbientView = {
      cameraX: this.camera.x,
      viewWidth: viewArtWidth,
      groundY: this.biome.texture.groundY,
      textureWidth: this.biome.texture.width,
    };
    this.ambient.update(input.dt, this.frame, view, input.floor, this.director.quality);
  }

  // ------------------------------------------------------------------ draw
  /** Prepares device-space drawing. Call once per frame before the stages. */
  begin(ctx: CanvasRenderingContext2D): void {
    const canvas = ctx.canvas;
    this.k = canvas.height / this.biome.texture.height;
    this.viewW = canvas.width;
    const key = `${canvas.width}x${canvas.height}`;
    if (key !== this.gradientKey) {
      this.gradientCache.clear();
      this.gradientKey = key;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // Downscaling (k < 1) is smoothed to avoid dropped pixel columns shimmering while scrolling.
    ctx.imageSmoothingEnabled = this.k < 1;
  }

  /** Stages 1–3: horizon, deep background, background ambient. */
  drawBack(ctx: CanvasRenderingContext2D): void {
    if (!this.ready) return;
    for (const layer of this.biome.layers) {
      if (layer.role === 'horizon' || layer.role === 'deep') this.drawLoopLayer(ctx, layer);
    }
    this.drawAmbient(ctx, 'background');
  }

  /** Stages 4–7: midground segments + landmarks, midground ambient, terrain, environment light. */
  drawMiddle(ctx: CanvasRenderingContext2D): void {
    if (!this.ready) return;
    const mid = this.biome.layers.find((l) => l.role === 'midground');
    if (mid) this.drawSegmentLayer(ctx, mid);
    this.drawSunRays(ctx);
    this.drawMistBands(ctx);
    this.drawAmbient(ctx, 'midground');
    const terrain = this.biome.layers.find((l) => l.role === 'terrain');
    if (terrain) this.drawLoopLayer(ctx, terrain);
    this.drawDecorations(ctx, 'midground');
    this.drawEnvironmentLight(ctx);
  }

  /** Stages 10–12: foreground layer, foreground ambient, screen ambient. */
  drawFront(ctx: CanvasRenderingContext2D): void {
    if (!this.ready) return;
    const fg = this.biome.layers.find((l) => l.role === 'foreground');
    if (fg) this.drawLoopLayer(ctx, fg);
    this.drawDecorations(ctx, 'foreground');
    this.drawAmbient(ctx, 'foreground');
    this.drawAmbient(ctx, 'screen');
    this.drawScreenLight(ctx);
  }

  private drawLoopLayer(ctx: CanvasRenderingContext2D, layer: ParallaxLayerDef): void {
    const img = this.assets.get(this.layerAssetId(layer));
    if (!img) return;
    const tileW = Math.round(this.biome.texture.width * this.k);
    const h = Math.round(this.biome.texture.height * this.k);
    for (const x of loopTilePositions(this.camera.x, layer.factor, this.biome.texture.width, tileW, this.viewW)) {
      ctx.drawImage(img, x, 0, tileW, h);
    }
  }

  /**
   * Procedural decorations (independent sprites standing on the ground line).
   * Inactive until their art exists; positions are deterministic per segment.
   */
  private drawDecorations(ctx: CanvasRenderingContext2D, depth: DepthGroup): void {
    if (!this.decorationsActive || !this.director.quality.decorations) return;
    const phases = this.biome.phases;
    const decoCtx = {
      phaseAtWorldX: (x: number) => phases[phaseIndexForFloor(phases, floorAtWorldX(x, this.enemiesPerFloor))]?.id ?? '',
      density: this.frame?.visuals.nature ?? 1,
    };
    const viewArt = this.viewW / this.k;
    for (const d of this.decorations.visible(this.camera.x, this.camera.x + viewArt * 1.25, decoCtx)) {
      if (d.def.depth !== depth) continue;
      const img = this.assets.get(d.def.assetId);
      if (!img) continue;
      const screenArt = d.worldX - this.camera.x * d.def.factor;
      if (screenArt + img.naturalWidth < 0 || screenArt > viewArt) continue;
      const w = Math.round(img.naturalWidth * this.k);
      const h = Math.round(img.naturalHeight * this.k);
      ctx.drawImage(img, Math.round(screenArt * this.k), Math.round(this.biome.texture.groundY * this.k) - h, w, h);
    }
  }

  private landmarkContext(): LandmarkContext {
    const f = this.frame;
    return {
      floorAtWorldX: (x) => floorAtWorldX(x, this.enemiesPerFloor),
      weather: f?.weather ?? 'clear',
      timeOfDay: f?.timeOfDay ?? 'day',
      hasAsset: (id) => this.assets.has(id),
    };
  }

  /** Midground: only landmark segments (and natural segments when available). */
  private drawSegmentLayer(ctx: CanvasRenderingContext2D, layer: ParallaxLayerDef): void {
    const img = this.assets.get(this.layerAssetId(layer));
    const uMin = this.camera.x * layer.factor;
    const uMax = uMin + this.viewW / this.k;
    for (const lm of this.landmarks.visible(layer.id, uMin, uMax, this.landmarkContext())) {
      const screenArt = lm.u - uMin;
      if (lm.def.source.kind === 'texture-segment') {
        const seg = this.biome.segments.find((s) => s.id === (lm.def.source.kind === 'texture-segment' ? lm.def.source.segmentId : ''));
        const texture = seg?.assetId ? this.assets.get(seg.assetId) : img;
        if (texture && seg) this.drawTextureSegment(ctx, texture, seg, screenArt);
      } else {
        const sprite = this.assets.get(lm.def.source.assetId);
        if (sprite) {
          const w = sprite.naturalWidth * this.k;
          const h = sprite.naturalHeight * this.k;
          ctx.drawImage(sprite, Math.round(screenArt * this.k), Math.round(this.biome.texture.groundY * this.k - h), Math.round(w), Math.round(h));
        }
      }
    }
  }

  /** Draws a (possibly wrapping) span with source rectangles — the PNG is never modified. */
  private drawTextureSegment(ctx: CanvasRenderingContext2D, img: HTMLImageElement, seg: TextureSegmentDef, screenArt: number): void {
    const W = this.biome.texture.width;
    const H = this.biome.texture.height;
    const pieces: Array<[number, number]> = seg.span.end > seg.span.start ? [[seg.span.start, seg.span.end]] : [[seg.span.start, W], [0, seg.span.end]];
    let cursor = screenArt;
    for (const [s, e] of pieces) {
      const w = e - s;
      const dx = Math.round(cursor * this.k);
      const dw = Math.round((cursor + w) * this.k) - dx;
      ctx.drawImage(img, s, 0, w, H, dx, 0, dw, Math.round(H * this.k));
      cursor += w;
    }
  }

  private cachedVerticalGradient(ctx: CanvasRenderingContext2D, key: string, y0: number, y1: number, stops: Array<[number, string]>): CanvasGradient {
    let g = this.gradientCache.get(key);
    if (!g) {
      g = ctx.createLinearGradient(0, y0, 0, y1);
      for (const [o, c] of stops) g.addColorStop(o, c);
      this.gradientCache.set(key, g);
    }
    return g;
  }

  private drawSunRays(ctx: CanvasRenderingContext2D): void {
    const f = this.frame;
    if (!f || !this.director.quality.sunRays) return;
    const strength = f.lighting.sunRays * (1 - f.mist * 0.5);
    if (strength < 0.03) return;
    const k = this.k;
    const factor = 0.25;
    const period = 700;
    const offset = ((this.camera.x * factor) % period + period) % period;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let base = -offset - period; base < this.viewW / k + period; base += period) {
      for (const [dx, w, a] of [[80, 46, 0.07], [210, 24, 0.05], [330, 60, 0.06]] as const) {
        const pulse = 0.75 + 0.25 * Math.sin(this.time * 0.25 + dx);
        ctx.fillStyle = `rgba(255,236,170,${(a * strength * pulse).toFixed(3)})`;
        const x = (base + dx) * k;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + w * k, 0);
        ctx.lineTo(x + (w + 120) * k, 290 * k);
        ctx.lineTo(x + 120 * k, 290 * k);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawMistBands(ctx: CanvasRenderingContext2D): void {
    const f = this.frame;
    if (!f || !this.director.quality.mistBands || f.mist < 0.05) return;
    const k = this.k;
    const bands: Array<[number, number, number, number]> = [
      // y, height, parallax factor, drift speed (art px / s)
      [228, 40, 0.3, 4],
      [250, 46, 0.45, 7],
      [268, 34, 0.6, 10],
    ];
    for (const [y, h, factor, speed] of bands) {
      const g = this.cachedVerticalGradient(ctx, `mist${y}`, y * k, (y + h) * k, [
        [0, 'rgba(214,232,228,0)'],
        [0.5, 'rgba(214,232,228,1)'],
        [1, 'rgba(214,232,228,0)'],
      ]);
      const period = 520;
      const shift = (((this.camera.x * factor + this.time * speed) % period) + period) % period;
      ctx.fillStyle = g;
      for (let x = -shift - period; x < this.viewW / k + period; x += period) {
        // Two soft banks per period with gaps, so the mist reads as moving patches.
        ctx.globalAlpha = 0.22 * f.mist;
        ctx.fillRect(x * k, y * k, 300 * k, h * k);
        ctx.globalAlpha = 0.14 * f.mist;
        ctx.fillRect((x + 340) * k, y * k, 140 * k, h * k);
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Environment light (behind actors): time of day, weather, corruption, sunset glow. */
  private drawEnvironmentLight(ctx: CanvasRenderingContext2D): void {
    const f = this.frame;
    if (!f) return;
    const h = ctx.canvas.height;
    const t = f.lighting.envTint;
    if (t[3] > 0.004) {
      // Multiply: white × (1 − a) + tint × a. Darkens/tints without washing out the art.
      const a = Math.min(1, t[3]);
      const c = (i: number): number => Math.round(255 * (1 - a) + t[i]! * a);
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = `rgb(${c(0)},${c(1)},${c(2)})`;
      ctx.fillRect(0, 0, this.viewW, h);
      ctx.globalCompositeOperation = 'source-over';
    }
    if (f.mist > 0.05) {
      ctx.fillStyle = `rgba(214,232,228,${(0.16 * f.mist).toFixed(3)})`;
      ctx.fillRect(0, 0, this.viewW, h);
    }
    if (f.lighting.glow > 0.02) {
      ctx.globalAlpha = Math.min(1, f.lighting.glow * 0.9);
      ctx.fillStyle = this.cachedVerticalGradient(ctx, 'glow', 0, h, [
        [0, 'rgba(255,160,70,0.45)'],
        [0.6, 'rgba(255,130,50,0.12)'],
        [1, 'rgba(255,140,60,0)'],
      ]);
      ctx.fillRect(0, 0, this.viewW, h);
      ctx.globalAlpha = 1;
    }
  }

  /** Screen light (after foreground): subtle so actors stay readable. */
  private drawScreenLight(ctx: CanvasRenderingContext2D): void {
    const f = this.frame;
    if (!f) return;
    const h = ctx.canvas.height;
    if (f.lighting.frameTint[3] > 0.004) {
      ctx.fillStyle = rgbaString(f.lighting.frameTint);
      ctx.fillRect(0, 0, this.viewW, h);
    }
    const corruption = Math.max(0, f.visuals.corruption - 0.15);
    if (corruption > 0 && this.director.quality.lighting) {
      const g = this.cachedVerticalGradient(ctx, 'vignette', 0, h, [
        [0, 'rgba(83,15,129,0.5)'],
        [0.35, 'rgba(83,15,129,0)'],
        [0.8, 'rgba(83,15,129,0)'],
        [1, 'rgba(60,10,90,0.4)'],
      ]);
      ctx.globalAlpha = corruption * 0.5;
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, this.viewW, h);
      ctx.globalAlpha = 1;
    }
  }

  private drawAmbient(ctx: CanvasRenderingContext2D, group: DepthGroup): void {
    if (!this.director.quality.ambient) return;
    for (const p of this.ambient.particles) if (p.active && p.group === group) this.drawParticle(ctx, p);
    for (const a of this.ambient.agents) if (a.active && a.group === group) this.drawAgent(ctx, a);
  }

  private screenX(x: number, factor: number): number {
    return Math.floor(x - this.camera.x * factor);
  }

  private px(ctx: CanvasRenderingContext2D, ax: number, ay: number, w: number, h: number): void {
    const k = this.k;
    ctx.fillRect(Math.round(ax * k), Math.round(ay * k), Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
  }

  private drawParticle(ctx: CanvasRenderingContext2D, p: AmbientParticle): void {
    const x = p.factor > 0 ? this.screenX(p.x, p.factor) : Math.floor(p.x);
    const y = Math.floor(p.y);
    const t = p.age / Math.max(0.001, p.life);
    switch (p.kind) {
      case 'leaf': {
        const flip = Math.sin(p.age * 3 + p.seed * 9) > 0;
        ctx.fillStyle = p.seed < 0.5 ? '#4f8f2f' : p.seed < 0.8 ? '#7fb53a' : '#c9a23a';
        this.px(ctx, x, y, flip ? 3 : 2, flip ? 2 : 3);
        ctx.fillStyle = '#2f5a1f';
        this.px(ctx, x + (flip ? 2 : 1), y + (flip ? 1 : 2), 1, 1);
        break;
      }
      case 'pollen':
        ctx.globalAlpha = Math.sin(t * Math.PI) * 0.8;
        ctx.fillStyle = '#fff3b0';
        this.px(ctx, x, y, 1, 1);
        break;
      case 'sparkle':
        ctx.globalAlpha = Math.sin(t * Math.PI);
        ctx.fillStyle = '#f4ffff';
        this.px(ctx, x, y, p.seed > 0.7 ? 2 : 1, 1);
        break;
      case 'spray':
        ctx.globalAlpha = (1 - t) * 0.7;
        ctx.fillStyle = '#e8fbff';
        this.px(ctx, x, y, 2, 2);
        break;
      case 'rain':
        // Slanted 2-step streak, matching the wind drift of the emitter.
        ctx.globalAlpha = 0.75;
        ctx.fillStyle = '#dbe9f8';
        this.px(ctx, x, y, 1, 5);
        this.px(ctx, x - 1, y + 5, 1, 4);
        break;
      case 'splash':
        ctx.globalAlpha = 1 - t;
        ctx.fillStyle = '#cfe3f5';
        this.px(ctx, x - 1, y, 1, 1);
        this.px(ctx, x + 1, y, 1, 1);
        this.px(ctx, x, y - 1, 1, 1);
        break;
      case 'droplet':
        ctx.globalAlpha = Math.sin(t * Math.PI) * 0.5;
        ctx.fillStyle = '#dff3ff';
        this.px(ctx, x, y, 1, 1);
        break;
      case 'firefly': {
        const pulse = 0.5 + 0.5 * Math.sin(p.age * 4 + p.seed * 20);
        ctx.globalAlpha = Math.sin(t * Math.PI) * pulse;
        ctx.fillStyle = '#fff59a';
        this.px(ctx, x, y, 1, 1);
        ctx.globalAlpha *= 0.35;
        ctx.fillStyle = '#d9ff7a';
        this.px(ctx, x - 1, y - 1, 3, 3);
        break;
      }
      case 'mote':
        ctx.globalAlpha = Math.sin(t * Math.PI) * 0.8;
        ctx.fillStyle = p.seed > 0.5 ? '#b06bf0' : '#e0a8ff';
        this.px(ctx, x, y, 1, 1);
        break;
      default:
        break;
    }
    ctx.globalAlpha = 1;
  }

  private drawPattern(ctx: CanvasRenderingContext2D, rows: readonly string[], x: number, y: number, color: string, mirror: boolean): void {
    ctx.fillStyle = color;
    const w = rows[0]?.length ?? 0;
    rows.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx++) {
        if (row[rx] !== '#') continue;
        this.px(ctx, x + (mirror ? w - 1 - rx : rx), y + ry, 1, 1);
      }
    });
  }

  private drawAgent(ctx: CanvasRenderingContext2D, a: AmbientAgent): void {
    const x = this.screenX(a.x, a.factor);
    const y = Math.floor(a.y);
    switch (a.kind) {
      case 'bird': {
        const frame = BIRD_FRAMES[Math.floor(a.age * 6 + a.seed * 4) % 2] ?? BIRD_FRAMES[0]!;
        this.drawPattern(ctx, frame, x, y, '#1f2a3a', false);
        break;
      }
      case 'butterfly': {
        const speed = a.pause > 0 ? 2 : 9;
        const frame = BUTTERFLY_FRAMES[Math.floor(a.age * speed + a.seed * 3) % 2] ?? BUTTERFLY_FRAMES[0]!;
        this.drawPattern(ctx, frame, x, y, '#2f7fe6', false);
        ctx.fillStyle = '#9fd0ff';
        this.px(ctx, x + 1, y, 1, 1);
        ctx.fillStyle = '#10203a';
        this.px(ctx, x + 2, y + 1, 1, 2);
        break;
      }
      case 'dragonfly':
        this.drawPattern(ctx, DRAGONFLY, x, y, '#2fb3a8', a.targetX < a.x);
        break;
      case 'sprite': {
        const def = AMBIENT_EVENTS.find((e) => e.id === a.eventId);
        const img = def?.assetId ? this.assets.get(def.assetId) : null;
        if (img) ctx.drawImage(img, Math.round(x * this.k), Math.round(y * this.k));
        break;
      }
      default:
        break;
    }
  }

  /** Phase index of the current floor (for debugging/telemetry). */
  phaseIndex(floor: number): number {
    return phaseIndexForFloor(this.biome.phases, floor);
  }
}
