import { makeStats } from '../characters/Stats';
import type { ClassDefinition, ClassId, ClassPreview } from './ClassTypes';

/** Class catalog. New classes are added here, not in the combat engine. */
export const CLASSES: Record<ClassId, ClassDefinition> = {
  warrior: {
    id: 'warrior',
    name: 'Guerreiro',
    description: 'Especialista em resistência e combate físico.',
    specialty: 'Resistência e combate físico',
    plannedSkills: ['Golpe Poderoso', 'Escudo Protetor', 'Investida', 'Fúria', 'Redução de dano'],
    baseStats: makeStats({
      maxHp: 120,
      maxMana: 30,
      attack: 12,
      magicPower: 0,
      defense: 5,
      magicDefense: 2,
      attackSpeed: 1,
      critChance: 0.05,
      critMultiplier: 1.5,
      dodgeChance: 0,
      moveSpeed: 1,
    }),
    growthPerLevel: { maxHp: 14, maxMana: 2, attack: 2.2, defense: 1.2, magicDefense: 0.5 },
    appearance: {
      body: 'human',
      layers: { armor: 'iron_plate', helmet: 'iron_helm', weapon: 'short_sword', offhand: 'round_shield' },
    },
  },
};

export function getClass(id: ClassId): ClassDefinition {
  return CLASSES[id];
}

const PREVIEW_BODY = { body: 'human', layers: {} } as const;

/** Locked heroes shown in the Classes menu (V1.7: the assassin preview is hidden, decision 10). */
export const CLASS_PREVIEWS: readonly ClassPreview[] = [
  {
    id: 'mage',
    name: 'Selene, a Maga',
    specialty: 'Poder mágico, controle do tempo e barreiras',
    plannedSkills: ['Fragmento Arcano', 'Prisão Temporal', 'Colapso Astral', 'Barreira do Véu', 'Rasgo da Realidade'],
    unlockHint: 'Abre ao concluir o andar 10, quando a arte e as animações estiverem prontas.',
    appearance: PREVIEW_BODY,
  },
  {
    id: 'archer',
    name: 'Nyra, a Arqueira',
    specialty: 'Precisão, sombras e esquiva',
    plannedSkills: ['Flecha Sombria', 'Chuva de Sombras', 'Marca do Caçador', 'Explosão Abissal', 'Passo Sombrio'],
    unlockHint: 'Abre ao concluir o andar 25, quando a arte e as animações estiverem prontas.',
    appearance: PREVIEW_BODY,
  },
];
