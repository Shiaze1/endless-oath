import type { CharacterSheetDef } from './CharacterSheetTypes';
import { CHARACTER_SHEETS } from './characterSheets.config';
import { validateSheet } from './sheetLayout';

export interface LoadedSheet {
  def: CharacterSheetDef;
  image: HTMLImageElement;
}

/**
 * Loads the boards that are allowed to show: `approved` always, `candidate`
 * only when review mode is on. Anything invalid or failing to load is skipped
 * (the procedural sprite stays) and reported in `errors`.
 *
 * `heroPreview` (id or alias of a hero board, e.g. `nyra` from `?hero=nyra`)
 * dresses the current hero with that board for review, whatever the class:
 * presentation only, the stats stay those of the class being played.
 */
export class CharacterSheetLibrary {
  private readonly ready = new Map<string, LoadedSheet>();
  readonly errors: string[] = [];

  constructor(
    private readonly baseUrl: string,
    private readonly includeCandidates = false,
    private readonly defs: readonly CharacterSheetDef[] = CHARACTER_SHEETS,
    heroPreview: string | null = null,
  ) {
    this.preview = heroPreview ? findHeroSheet(heroPreview, defs) : null;
    if (heroPreview && !this.preview) this.errors.push(`prévia "${heroPreview}": prancha de herói inexistente ou sem arquivo`);
  }

  /** Board chosen with `heroPreview`, if it exists and has a delivered file. */
  readonly preview: CharacterSheetDef | null;

  /** Defs that would be loaded with the current mode. */
  active(): CharacterSheetDef[] {
    return this.defs.filter(
      (d) => d.file && (d.status === 'approved' || (this.includeCandidates && d.status === 'candidate') || d === this.preview),
    );
  }

  /** Board for the hero: the preview one when set and loaded, else the class board. */
  heroBoard(classId: string): LoadedSheet | null {
    if (this.preview) {
      const p = this.ready.get(`hero:${this.preview.target}`);
      if (p) return p;
    }
    return this.get('hero', classId);
  }

  preload(): Promise<void> {
    return Promise.all(this.active().map((d) => this.load(d))).then(() => undefined);
  }

  get(kind: CharacterSheetDef['kind'], target: string): LoadedSheet | null {
    return this.ready.get(`${kind}:${target}`) ?? null;
  }

  private load(def: CharacterSheetDef): Promise<void> {
    const problems = validateSheet(def);
    if (problems.length) {
      this.errors.push(`${def.id}: ${problems.join('; ')}`);
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        const sizeProblems = validateSheet(def, { width: img.naturalWidth, height: img.naturalHeight });
        if (sizeProblems.length) this.errors.push(`${def.id}: ${sizeProblems.join('; ')}`);
        else this.ready.set(`${def.kind}:${def.target}`, { def, image: img });
        resolve();
      };
      img.onerror = () => {
        this.errors.push(`${def.id}: falha ao carregar ${def.file}`);
        resolve();
      };
      img.src = `${this.baseUrl}${def.file}`;
    });
  }
}

/** Hero board by id or alias, only if it is at least a candidate with a file. */
export function findHeroSheet(key: string, defs: readonly CharacterSheetDef[] = CHARACTER_SHEETS): CharacterSheetDef | null {
  const k = key.trim().toLowerCase();
  const def = defs.find((d) => d.kind === 'hero' && (d.id.toLowerCase() === k || d.alias?.toLowerCase() === k));
  return def && def.file && (def.status === 'candidate' || def.status === 'approved') ? def : null;
}
