import type { GameEngine } from '../../core/GameEngine';
import { HERO_CLASS_NAMES, HERO_IDS, HERO_NAMES, HERO_TITLES, type HeroId } from '../../rpg/items';
import { computeBuild, type BuildInput, type HeroBuild } from '../../rpg/heroBuild';
import { h, img } from './kit';

/**
 * Hero identity pieces shared by Inventário, Talentos and Status. Only
 * approved art is used: Dárion (sheet), Nyra (V1.6 concept, silver hair);
 * Selene (V1.9): portrait and full body cut from her candidate sheet.
 */
export const HERO_ART: Record<HeroId, { portrait: string; full: string | null; bust: string }> = {
  warrior: { portrait: 'heroes/darion_portrait.webp', full: 'heroes/darion_full.png', bust: 'heroes/darion_portrait.webp' },
  mage: { portrait: 'rpg/heroes/selene_portrait', full: 'rpg/heroes/selene_full', bust: 'rpg/heroes/selene_portrait' },
  archer: { portrait: 'heroes/nyra_portrait.webp', full: 'heroes/nyra_full.webp', bust: 'heroes/nyra_bust.webp' },
};

export const HERO_ROLE: Record<HeroId, string> = { warrior: 'Tanque / Dano corpo a corpo', mage: 'Dano mágico / Controle', archer: 'Dano à distância / Assassina' };
export const HERO_BLURB: Record<HeroId, string> = {
  warrior: 'Guardião jurado da Oath, Dárion resiste onde outros caem e devolve cada golpe com aço consagrado.',
  mage: 'Arquimaga do Véu, Selene dobra o tempo e o arcano para conter o inimigo antes que ele alcance o grupo.',
  archer: 'Especialista em eliminação, Nyra combina precisão letal, domínio das sombras e a paciência de uma caçadora.',
};

export const HERO_UNLOCK_FLOOR: Record<HeroId, number> = { warrior: 1, mage: 10, archer: 25 };

export function heroLocked(engine: GameEngine, hero: HeroId): string | null {
  if (engine.state.rpg.heroes[hero].unlocked) return null;
  return hero === 'mage'
    ? 'Selene: prancha de combate em revisão visual. Entra no menu Heróis quando for aprovada.'
    : `${HERO_NAMES[hero]} abre ao concluir o andar ${HERO_UNLOCK_FLOOR[hero]}.`;
}

/** Dárion / Selene / Nyra selector with portraits. Locked heroes can be viewed (read-only). */
export function heroTabs(engine: GameEngine, selected: HeroId, onSelect: (h: HeroId) => void): HTMLElement {
  const row = h('div', { class: 'v17-tabs v17-hero-tabs', role: 'tablist', 'aria-label': 'Herói' });
  for (const id of HERO_IDS) {
    const locked = heroLocked(engine, id);
    const tab = h(
      'button',
      { type: 'button', role: 'tab', class: `v17-tab${locked ? ' locked' : ''}`, 'aria-selected': id === selected ? 'true' : 'false', title: locked ?? HERO_NAMES[id] },
      img(HERO_ART[id].portrait, ''),
      h('span', {}, HERO_NAMES[id]),
    );
    tab.addEventListener('click', () => onSelect(id));
    row.append(tab);
  }
  return row;
}

export function heroLevel(engine: GameEngine, hero: HeroId): number {
  return hero === engine.state.rpg.activeHero ? engine.state.hero.level : engine.state.rpg.heroes[hero].level;
}

/** Banner + name + title + class + level block. */
export function heroIdentity(engine: GameEngine, hero: HeroId, extra?: Node): HTMLElement {
  return h(
    'div.v17-identity',
    {},
    h('div.v17-identity-banner', { 'aria-hidden': 'true' }),
    h(
      'div.v17-identity-text',
      {},
      h('div.v17-identity-name', {}, HERO_NAMES[hero].toUpperCase()),
      h('div.v17-identity-title', {}, HERO_TITLES[hero]),
    ),
    h(
      'div.v17-identity-class',
      {},
      h('div', {}, img('icons/stat_atk.png', ''), `Classe: ${HERO_CLASS_NAMES[hero]}`),
      h('div', {}, `Nv. ${heroLevel(engine, hero)}`),
    ),
    extra ?? null,
  );
}

/** Build input of any hero: the active one uses the live level and attribute points; the others keep their own level. */
export function heroBuildInput(engine: GameEngine, hero: HeroId): BuildInput {
  const { rpg } = engine.state;
  const hs = rpg.heroes[hero];
  const active = hero === rpg.activeHero;
  return {
    hero,
    level: heroLevel(engine, hero),
    attributes: active ? engine.state.hero.attributes.allocated : {},
    equipment: hs.equipment,
    talents: hs.talents,
    skillSlots: hs.skillSlots,
    runes: rpg.runes,
    prestige: rpg.prestige,
  };
}

/** Current build of a hero (the engine's cached build for the active one). */
export function heroBuild(engine: GameEngine, hero: HeroId): HeroBuild {
  return hero === engine.state.rpg.activeHero ? engine.build : computeBuild(heroBuildInput(engine, hero));
}
