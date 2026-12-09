import type { GameEngine } from '../../core/GameEngine';
import { HERO_CLASS_NAMES, HERO_IDS, HERO_NAMES, HERO_TITLES, type HeroId } from '../../rpg/items';
import { h, img } from './kit';

/**
 * Hero identity pieces shared by Inventário, Talentos and Status. Only
 * approved art is used: Dárion (sheet), Nyra (V1.6 concept, silver hair);
 * Selene shows an honest "arte pendente" silhouette.
 */
export const HERO_ART: Record<HeroId, { portrait: string; full: string | null; bust: string }> = {
  warrior: { portrait: 'heroes/darion_portrait.webp', full: 'heroes/darion_full.png', bust: 'heroes/darion_portrait.webp' },
  mage: { portrait: 'heroes/selene_pending.svg', full: null, bust: 'heroes/selene_pending.svg' },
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
  return `${HERO_NAMES[hero]} abre ao concluir o andar ${HERO_UNLOCK_FLOOR[hero]}, quando a arte e as animações estiverem prontas.`;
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
