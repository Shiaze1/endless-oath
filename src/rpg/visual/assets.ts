import { MANIFEST } from './manifest.generated';

/**
 * Manifesto central dos assets visuais do RPG (V1.8). Itens, talentos,
 * habilidades, runas e baús referenciam a arte por ID; só este módulo
 * conhece caminhos. O arquivo de dados é gerado por
 * `tools/art/build_manifest.py` a partir dos arquivos e dos specs de recorte
 * (prancha de origem e retângulo).
 */
export type VisualCategory = 'equipment' | 'weapon' | 'chest' | 'rune' | 'talent' | 'skill' | 'vfx' | 'hero' | 'material' | 'ui';
/** legacy: recorte dos mockups da V1.7, a ser substituído; candidate: recorte da V1.8 em revisão; approved: aprovado pela direção de arte; rejected: recusado (fica registrado, não é usado). */
export type VisualStatus = 'legacy' | 'candidate' | 'approved' | 'rejected';

export interface RPGVisualAsset {
  id: string;
  path: string;
  category: VisualCategory;
  width: number;
  height: number;
  /** Prancha e retângulo de origem ("arquivo.png [x0, y0, x1, y1]"). */
  source: string;
  status: VisualStatus;
  characterId?: string;
  rarity?: string;
  variant?: string;
  family?: string;
}

const BY_ID = new Map(MANIFEST.map((a) => [a.id, a]));

export const visualAssets = (): readonly RPGVisualAsset[] => MANIFEST;
export const visualAsset = (id: string): RPGVisualAsset | undefined => BY_ID.get(id.replace(/\.(png|webp|svg|jpg)$/, ''));

/** URL pública de um asset; IDs fora do manifesto caem no caminho legado da V1.7 (e são pegos pelo teste de validação). */
export function assetUrl(id: string): string {
  const a = visualAsset(id);
  if (a) return a.path;
  return `/assets/ui/v17/${id}${/\.(png|webp|svg|jpg)$/.test(id) ? '' : '.png'}`;
}
