import type { DepthGroup } from '../EnvironmentTypes';

/** Metadata of every environment asset (existing and expected). */
export interface EnvironmentAssetDef {
  id: string;
  /** Path relative to the site root (Vite `public/`). */
  path: string;
  category: 'parallax' | 'ambient' | 'landmark' | 'decoration';
  width: number;
  height: number;
  frames: number;
  frameDuration: number;
  origin: { x: number; y: number };
  scale: number;
  depth: DepthGroup;
  biomes: readonly string[];
  /** false = expected art not delivered yet: never requested, features stay off. */
  available: boolean;
  sha256?: string;
}

const PARALLAX_DIR = 'assets/environments/amazonia/parallax';

function parallax(id: string, file: string, sha256: string, depth: DepthGroup): EnvironmentAssetDef {
  return { id, path: `${PARALLAX_DIR}/${file}`, category: 'parallax', width: 2124, height: 360, frames: 1, frameDuration: 0, origin: { x: 0, y: 0 }, scale: 1, depth, biomes: ['amazonia'], available: true, sha256 };
}

function expected(id: string, folder: string, category: EnvironmentAssetDef['category'], width: number, height: number, frames: number, depth: DepthGroup): EnvironmentAssetDef {
  const name = id.split('.').pop() ?? id;
  return { id, path: `assets/environments/amazonia/${folder}/${name}.png`, category, width, height, frames, frameDuration: 0.1, origin: { x: width / 2, y: height }, scale: 1, depth, biomes: ['amazonia'], available: false };
}

export const ENVIRONMENT_ASSETS: readonly EnvironmentAssetDef[] = [
  parallax('amazonia.parallax.horizon', '01_horizonte.png', '41aad71c02f91a70b4a0bf9de057b692fc6b1b19df488067fb79dfb0f8480a52', 'background'),
  parallax('amazonia.parallax.deep', '02_fundo_profundo.png', 'b1ed552b31967b050ee4e6385b4c3ac822733e1a3283b8f972fcf9056c1e1553', 'background'),
  parallax('amazonia.parallax.midground', '03_cenario_intermediario.png', '082db0cbf0f742b1b1c40ae1df571725671fc02d90c5797ec6912c49cb77695b', 'midground'),
  parallax('amazonia.parallax.terrain', '04_terreno.png', 'bda08803f1fac9b1cf62dbad37ed33a7406535f72b0f0d241312aa5a378d313d', 'midground'),
  parallax('amazonia.parallax.foreground', '05_primeiro_plano.png', 'dea6a1aa2fcf9ada8eed053d5ff6c6e9cc70762b638f31adad41a8214059ef48', 'foreground'),
  // V1.6 candidate (independent asset, not one of the five originals).
  parallax('amazonia.parallax.midground_nature', '03b_natureza_candidata.png', '84d7548ccdb5798a2f1ea782ca3108f9aaa774a368e14ab5cc29356b76467c27', 'midground'),
  // Expected ambient fauna (sprite sheets, transparent, side view).
  expected('amazonia.ambient.macaw_fly', 'ambient/macaws', 'ambient', 48, 32, 6, 'background'),
  expected('amazonia.ambient.toucan_fly', 'ambient/toucans', 'ambient', 40, 28, 6, 'midground'),
  expected('amazonia.ambient.capybara_walk', 'ambient/capybaras', 'ambient', 56, 36, 8, 'background'),
  expected('amazonia.ambient.monkey_swing', 'ambient/monkeys', 'ambient', 40, 48, 8, 'midground'),
  expected('amazonia.ambient.frog_hop', 'ambient/frogs', 'ambient', 20, 16, 6, 'foreground'),
  expected('amazonia.ambient.fish_jump', 'ambient/water', 'ambient', 20, 20, 6, 'background'),
  // Expected landmarks.
  ...[
    ['arvore_milenar', 260, 300], ['tronco_colossal', 220, 120], ['clareira', 300, 120], ['formacao_rochosa', 160, 110],
    ['estatua_coberta', 120, 200], ['santuario_esquecido', 200, 180], ['cristais_violetas', 90, 80], ['ruinas_antigas', 240, 180],
    ['cais_abandonado', 260, 110], ['placa_antiga', 40, 70], ['cerca_quebrada', 120, 60], ['muro_deteriorado', 200, 120],
  ].map(([name, w, h]) => expected(`amazonia.landmark.${String(name)}`, 'landmarks', 'landmark', Number(w), Number(h), 1, 'midground')),
];

export function getAssetDef(id: string): EnvironmentAssetDef | undefined {
  return ENVIRONMENT_ASSETS.find((a) => a.id === id);
}
