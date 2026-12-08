import { ENVIRONMENT_ASSETS, type EnvironmentAssetDef } from './config/assets.config';

export type AssetStatus = 'missing' | 'loading' | 'ready' | 'error';

/**
 * Loads environment images once. Assets declared unavailable are never
 * requested; failed loads are reported and simply skipped by the renderers.
 */
export class AssetLibrary {
  private readonly images = new Map<string, HTMLImageElement>();
  private readonly status = new Map<string, AssetStatus>();
  private readonly errors: string[] = [];

  constructor(private readonly baseUrl: string) {}

  has(id: string): boolean {
    return this.status.get(id) === 'ready';
  }

  get(id: string): HTMLImageElement | null {
    return this.has(id) ? (this.images.get(id) ?? null) : null;
  }

  getStatus(id: string): AssetStatus {
    return this.status.get(id) ?? 'missing';
  }

  loadErrors(): readonly string[] {
    return this.errors;
  }

  /** Preloads every available asset of a biome. Resolves when all settled. */
  preload(biomeId: string): Promise<void> {
    const defs = ENVIRONMENT_ASSETS.filter((a) => a.available && a.biomes.includes(biomeId));
    return Promise.all(defs.map((d) => this.load(d))).then(() => undefined);
  }

  private load(def: EnvironmentAssetDef): Promise<void> {
    if (this.status.has(def.id)) return Promise.resolve();
    this.status.set(def.id, 'loading');
    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if (img.naturalWidth !== def.width || img.naturalHeight !== def.height) {
          this.status.set(def.id, 'error');
          this.errors.push(`${def.id}: dimensões ${img.naturalWidth}×${img.naturalHeight}, esperado ${def.width}×${def.height}`);
        } else {
          this.images.set(def.id, img);
          this.status.set(def.id, 'ready');
        }
        resolve();
      };
      img.onerror = () => {
        this.status.set(def.id, 'error');
        this.errors.push(`${def.id}: falha ao carregar ${def.path}`);
        resolve();
      };
      img.src = `${this.baseUrl}${def.path}`;
    });
  }
}
