import type { Item } from '../items';
import { RARITY_IDS } from '../items';
import { visualAssets, type RPGVisualAsset } from './assets';

/**
 * V1.8: arte de um item resolvida pelo manifesto, nunca pelo save.
 *
 * O save continua guardando `icon` (V1.7) e nada nele muda: a arte nova é
 * escolhida por arquétipo (arma/mão secundária/slot) + raridade + semente do
 * item, de forma determinística (o mesmo item mostra sempre o mesmo desenho).
 * Se o arquétipo não tem desenho da raridade, usa o da raridade mais próxima;
 * se não há arte V1.8 alguma, volta ao ícone legado da V1.7.
 */
export type ItemArtPick = Pick<Item, 'category' | 'rarity' | 'seed' | 'icon'> & Partial<Pick<Item, 'weapon' | 'offhand'>>;

/** Pasta de arte do item: rpg/weapons/<arma|mão secundária> ou rpg/equipment/<slot>. */
export function itemArtGroup(item: Pick<Item, 'category'> & Partial<Pick<Item, 'weapon' | 'offhand'>>): string {
  if (item.category === 'mainhand' && item.weapon) return `rpg/weapons/${item.weapon}/`;
  if (item.category === 'offhand' && item.offhand) return `rpg/weapons/${item.offhand}/`;
  return `rpg/equipment/${item.category}/`;
}

let groups: Map<string, RPGVisualAsset[]> | null = null;
function byGroup(): Map<string, RPGVisualAsset[]> {
  if (groups) return groups;
  groups = new Map();
  for (const a of visualAssets()) {
    if (a.status === 'rejected' || a.status === 'legacy' || !a.rarity) continue;
    if (a.category !== 'weapon' && a.category !== 'equipment') continue;
    const g = a.id.slice(0, a.id.lastIndexOf('/') + 1);
    let list = groups.get(g);
    if (!list) groups.set(g, (list = []));
    list.push(a);
  }
  return groups;
}

/** Assets candidatos para o item (raridade exata, senão a mais próxima; empate puxa para a menor). */
export function itemArtChoices(item: ItemArtPick): RPGVisualAsset[] {
  const list = byGroup().get(itemArtGroup(item)) ?? [];
  if (!list.length) return [];
  const want = RARITY_IDS.indexOf(item.rarity);
  let best = Infinity;
  for (const a of list) best = Math.min(best, Math.abs(RARITY_IDS.indexOf(a.rarity as Item['rarity']) - want));
  const near = list.filter((a) => Math.abs(RARITY_IDS.indexOf(a.rarity as Item['rarity']) - want) === best);
  const lower = near.filter((a) => RARITY_IDS.indexOf(a.rarity as Item['rarity']) <= want);
  return lower.length ? lower : near;
}

/** ID do asset do item (V1.8 quando existir; senão o legado `items/<icon>`). */
export function itemArtId(item: ItemArtPick): string {
  const choices = itemArtChoices(item);
  if (!choices.length) return `items/${item.icon}`;
  const i = ((item.seed >>> 0) ^ ((item.seed >>> 0) >>> 13)) % choices.length;
  return choices[i]!.id;
}
