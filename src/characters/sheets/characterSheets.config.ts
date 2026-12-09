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
    id: 'hero.warrior',
    label: 'Dárion — Cavaleiro',
    kind: 'hero',
    target: 'warrior',
    status: 'planned',
    file: null,
    sha256: null,
    ...STANDARD,
    bodyHeight: 144,
    animations: HERO_PLAN,
    notes: 'Dárion, o Cavaleiro (herói da classe inicial, hoje chamada Guerreiro no jogo). O sprite em camadas atual é provisório e continua até a prancha ser aprovada; equipamento futuro em camadas.',
  },
  {
    id: 'hero.archer.ceifadora',
    label: 'Nyra — Ceifadora das Sombras (Arqueira)',
    kind: 'hero',
    target: 'archer',
    status: 'concept',
    file: null,
    sha256: null,
    ...STANDARD,
    bodyHeight: 144,
    animations: standardAnimations({ idle: 6, walk: 8, run: 8, attack: 5, shoot: 7, skill: 8, block: 4, dodge: 5, hurt: 3, death: 7 }),
    references: ['referencias/personagens/ceifadora_completa.png', 'referencias/personagens/ceifadora_animacoes.png'],
    notes: 'Nyra. Conceito aprovado: cabelo prata, capuz preto/carmesim, arco sombrio, efeitos violetas. Classe futura (Fase 4), não skin do Guerreiro. As pranchas conceituais não são atlas técnicos e não devem ser recortadas automaticamente.',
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
