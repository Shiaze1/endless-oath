import type { CharacterSheetDef } from './CharacterSheetTypes';
import { STANDARD_SHEET, standardAnimations } from './sheetLayout';

/**
 * Board slots for the current and next characters. Nothing here is active
 * yet: every hero and enemy keeps its procedural sprite until its board is
 * delivered, checked (dimensions + SHA-256 in tests), reviewed with
 * `?sheets=candidate` and switched to `approved`.
 *
 * To receive a board:
 *  1. Put the PNG in `public/assets/characters/<heroes|enemies>/<id>.png`
 *     following `docs/templates/prancha_personagem_192.png`.
 *  2. Set `file`, `sha256`, the frame counts in `animations` and
 *     `status: 'candidate'`; run `npm test`.
 *  3. Review in motion with `?sheets=candidate`; then set `approved`.
 * Changing a board later (new frames, timing, pivot) is a data edit here.
 */
const STANDARD = {
  frameWidth: STANDARD_SHEET.frameWidth,
  frameHeight: STANDARD_SHEET.frameHeight,
  columns: STANDARD_SHEET.columns,
  rows: STANDARD_SHEET.rows,
  pivot: STANDARD_SHEET.pivot,
  facing: 'right',
} as const;

/** Minimum frame plan per hero board (art direction may add rows later). */
const HERO_PLAN = standardAnimations({ idle: 6, walk: 8, run: 8, attack: 6, block: 4, dodge: 5, skill: 8, hurt: 3, death: 7 });

export const CHARACTER_SHEETS: readonly CharacterSheetDef[] = [
  {
    // Dárion HD (pacote art/darion_hd/): larger cells (384×224) so sword, cape and the
    // fallen body fit; the body keeps the approved height. Values from its manifest.
    id: 'hero.warrior',
    label: 'Dárion — Cavaleiro',
    alias: 'darion',
    kind: 'hero',
    target: 'warrior',
    status: 'approved',
    file: 'assets/characters/heroes/darion.png',
    sha256: 'eab67896d4b733632c1210fccd05f764fef0d32bcbb9ade12582cd1649400e6c',
    frameWidth: 384,
    frameHeight: 224,
    columns: 8,
    rows: 11,
    pivot: { x: 144, y: 184 },
    facing: 'right',
    bodyHeight: 140,
    animations: standardAnimations(
      { idle: 5, walk: 4, run: 4, attack: 3, skill: 4, block: 3, dodge: 3, hurt: 3, death: 4 },
      { idle: { fps: 6 }, walk: { fps: 8 }, run: { fps: 10 }, attack: { fps: 9 }, skill: { fps: 10 }, block: { fps: 8 }, dodge: { fps: 10 }, hurt: { fps: 10 }, death: { fps: 6 } },
    ),
    // Golden sword wave on the arc frame; the big oath wave on critical hits (skill row).
    effects: {
      attack: { kind: 'slash-wave', releaseFrame: 1, origin: { x: 80, y: -66 }, speed: 220 },
      skill: { kind: 'oath-wave', releaseFrame: 2, origin: { x: 100, y: -76 }, speed: 200 },
    },
    references: ['art/darion_hd/referencias/darion_prancha_HD.png', 'art/darion_hd/extras/'],
    notes:
      'Dárion, o Último Juramentado (classe inicial, "Guerreiro" no jogo). Aprovada na V1.8 (pedido do jogador: o cavaleiro procedural antigo aparecia no lugar dele): carrega sempre para o Guerreiro. Skill genérica com poses reaproveitadas (toca nos acertos críticos); as cinco poses especiais ficam em art/darion_hd/extras/ como referência.',
  },
  {
    id: 'hero.archer.ceifadora',
    label: 'Nyra — Ceifadora das Sombras (Arqueira)',
    alias: 'nyra',
    kind: 'hero',
    target: 'archer',
    status: 'candidate',
    file: 'assets/characters/heroes/nyra_ceifadora.png',
    sha256: 'c2cb061498288f7c4d30068f4eeaad8d90ab6dfb6f6e0fc1ab98cd34bc559db8',
    ...STANDARD,
    bodyHeight: 144,
    // Frames cut by hand from the concept board (tools/specs/nyra_ceifadora.json).
    animations: standardAnimations(
      { idle: 5, walk: 4, run: 4, attack: 3, skill: 5, block: 3, dodge: 4, hurt: 3, death: 4 },
      {
        idle: { fps: 5 },
        walk: { fps: 7 },
        run: { fps: 9 },
        attack: { fps: 10, cues: [{ frame: 2, cue: 'release' }] },
        skill: { fps: 9, cues: [{ frame: 1, cue: 'release' }] },
        dodge: { fps: 12 },
        hurt: { fps: 9 },
        death: { fps: 6 },
      },
    ),
    // Arrow leaves the bow on the release frame; shadow arrow on critical hits (skill row).
    effects: {
      attack: { kind: 'arrow', releaseFrame: 2, origin: { x: 60, y: -82 }, speed: 300 },
      skill: { kind: 'shadow-arrow', releaseFrame: 1, origin: { x: 60, y: -92 }, speed: 260 },
    },
    references: ['referencias/personagens/ceifadora_completa.png', 'referencias/personagens/ceifadora_animacoes.png'],
    notes:
      'Nyra. Prancha CANDIDATA recortada à mão da prancha conceitual (fundo removido, escala única 0,906, pés no pivô): serve para ver a personagem em movimento até a prancha técnica chegar. Prévia com ?hero=nyra (só visual; os números continuam os da classe jogada). Arqueira é classe futura (Fase 4), não skin do Guerreiro. Limitações: poucos quadros (andar 4, ataque 3), efeitos das habilidades cortados na borda do quadro de 192 px.',
  },
  {
    id: 'hero.mage',
    label: 'Selene — Maga',
    kind: 'hero',
    target: 'mage',
    status: 'planned',
    file: null,
    sha256: null,
    ...STANDARD,
    bodyHeight: 144,
    animations: standardAnimations({ idle: 6, walk: 8, run: 8, attack: 6, cast: 8, skill: 8, block: 4, dodge: 5, hurt: 3, death: 7 }),
  },
  {
    id: 'hero.assassin',
    label: 'Assassino',
    kind: 'hero',
    target: 'assassin',
    status: 'planned',
    file: null,
    sha256: null,
    ...STANDARD,
    bodyHeight: 144,
    animations: HERO_PLAN,
  },
  {
    id: 'enemy.green_slime',
    label: 'Slime Verde',
    kind: 'enemy',
    target: 'green_slime',
    status: 'planned',
    file: null,
    sha256: null,
    ...STANDARD,
    facing: 'left',
    bodyHeight: 96,
    animations: standardAnimations({ idle: 6, walk: 6, attack: 6, hurt: 3, death: 6 }),
    notes: 'Inimigo atual; o sprite procedural continua até a prancha ser aprovada. Novos inimigos/chefes: Fase 5.',
  },
];
