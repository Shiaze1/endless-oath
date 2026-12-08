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
 */
export class CharacterSheetLibrary {
  private readonly ready = new Map<string, LoadedSheet>();
  readonly errors: string[] = [];

  constructor(
    private readonly baseUrl: string,
    private readonly includeCandidates = false,
    private readonly defs: readonly CharacterSheetDef[] = CHARACTER_SHEETS,
  ) {}

  /** Defs that would be loaded with the current mode. */
  active(): CharacterSheetDef[] {
    return this.defs.filter((d) => d.file && (d.status === 'approved' || (this.includeCandidates && d.status === 'candidate')));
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
