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

/** Locked classes shown in the Classes menu. Unlock requirements are defined in balancing. */
export const CLASS_PREVIEWS: readonly ClassPreview[] = [
  {
    id: 'mage',
    name: 'Mago',
    specialty: 'Dano mágico e habilidades em área',
    plannedSkills: ['Bola de Fogo', 'Raio Arcano', 'Explosão Congelante', 'Tempestade Elemental', 'Barreira Mágica'],
    unlockHint: 'Requisito a definir no balanceamento.',
    appearance: PREVIEW_BODY,
  },
  {
    id: 'archer',
    name: 'Arqueiro',
    specialty: 'Ataques à distância e precisão',
    plannedSkills: ['Flecha Perfurante', 'Rajada de Flechas', 'Disparo Preciso', 'Chuva de Flechas', 'Flecha Explosiva'],
    unlockHint: 'Requisito a definir no balanceamento.',
    appearance: PREVIEW_BODY,
  },
  {
    id: 'assassin',
    name: 'Assassino',
    specialty: 'Velocidade, esquiva e dano explosivo',
    plannedSkills: ['Corte Sombrio', 'Golpe Duplo', 'Lâmina Venenosa', 'Passo das Sombras', 'Execução'],
    unlockHint: 'Requisito a definir no balanceamento.',
    appearance: PREVIEW_BODY,
  },
];
