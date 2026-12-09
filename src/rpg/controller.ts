import type { GameEngine } from '../core/GameEngine';
import { addGold, spendGold } from '../economy/Wallet';
import type { Item, SlotId } from './items';
import { openChests as openChestsRule } from './loot';
import type { PortalMode } from './portals';
import { canRuneUp, runeRespecCost } from './runes';
import { skillDef } from './skills';
import {
  ACTIVE_SKILL_SLOTS,
  addItems,
  disassembleItems,
  equip,
  equippedIds,
  freeSlots,
  sellItems,
  toggleFavorite,
  toggleLock,
  transfer,
  unequip,
  unlockedHeroes,
  type Result,
  type RpgState,
} from './state';
import { synthesize, type SynthesisEnv } from './synthesis';
import { canRankUp, startingSkillNode, talentBonuses } from './talents';
import { itemBudget } from './balance';

/**
 * The only door from the UI into the RPG layer. Each action runs one pure
 * rule, applies the result to the engine state in a single assignment, recomputes
 * the hero when needed, emits `rpg:changed` and asks for a save. On error
 * nothing changes.
 */
export type Outcome = { ok: true; message?: string } | { ok: false; reason: string };

export class RpgController {
  constructor(
    private readonly engine: GameEngine,
    private readonly onCommit: () => void = () => {},
  ) {}

  get state(): RpgState {
    return this.engine.state.rpg;
  }

  get hero() {
    return this.state.heroes[this.state.activeHero];
  }

  private commit(next: RpgState, reason: string, stats = false): void {
    next.updatedAt = Date.now();
    this.engine.state.rpg = next;
    if (stats) this.engine.refreshBuild();
    this.engine.events.emit('rpg:changed', { reason });
    this.onCommit();
  }

  private apply(r: Result<RpgState>, reason: string, stats = false, message?: string): Outcome {
    if (!r.ok) return r;
    this.commit(r.state, reason, stats);
    return message ? { ok: true, message } : { ok: true };
  }

  // ---------------------------------------------------------------- inventory
  equip(itemId: string, slot?: SlotId): Outcome {
    return this.apply(equip(this.state, this.state.activeHero, this.engine.state.hero.level, itemId, slot), 'equip', true);
  }

  unequip(slot: SlotId): Outcome {
    return this.apply(unequip(this.state, this.state.activeHero, slot), 'unequip', true);
  }

  toggleLock(id: string): Outcome {
    return this.apply(toggleLock(this.state, id), 'lock');
  }

  toggleFavorite(id: string): Outcome {
    return this.apply(toggleFavorite(this.state, id), 'favorite');
  }

  transfer(id: string, to: 'stash' | 'inventory'): Outcome {
    return this.apply(transfer(this.state, id, to), 'transfer');
  }

  sell(ids: readonly string[]): Outcome {
    const r = sellItems(this.state, ids, this.engine.build.extras.sellPct);
    if (!r.ok) return r;
    addGold(this.engine.state.wallet, r.gold ?? 0);
    this.engine.state.statistics.totalGoldEarned += r.gold ?? 0;
    return this.apply(r, 'sell', false, `+${r.gold} de ouro`);
  }

  disassemble(ids: readonly string[]): Outcome {
    const r = disassembleItems(this.state, ids, this.engine.build.extras.essencePct);
    return r.ok ? this.apply(r, 'disassemble', false, `+${r.essence} de Essência Arcana`) : r;
  }

  // ---------------------------------------------------------------- chests
  /** Opens up to `count` chests (or the given ids). Returns the items received. */
  openChests(count: number, ids?: readonly string[]): Outcome & { items?: Item[] } {
    const res = openChestsRule(this.state.loot, { unlocked: unlockedHeroes(this.state), freeSlots: freeSlots(this.state) }, count, ids);
    if (res.blocked) return { ok: false, reason: res.blocked };
    if (!res.opened.length) return { ok: false, reason: 'Nenhum baú para abrir.' };
    const added = addItems({ ...this.state, loot: res.state }, res.items);
    if (!added.ok) return added;
    this.commit(added.state, 'chests');
    return { ok: true, items: res.items, message: `${res.opened.length} baú(s) aberto(s)` };
  }

  // ---------------------------------------------------------------- cube
  /** What the synthesis rule checks against (also used by the UI to explain a block). */
  synthesisEnv(): SynthesisEnv {
    return {
      frontier: this.engine.state.dungeon.highestFloor,
      equippedIds: equippedIds(this.state),
      gold: this.engine.state.wallet.gold,
      essence: this.state.essence,
      goldDiscount: this.engine.build.extras.synthGoldPct,
    };
  }

  synthesize(ids: readonly string[]): Outcome & { item?: Item } {
    const items = ids.map((id) => this.state.inventory.find((i) => i.id === id)).filter((i): i is Item => !!i);
    if (items.length !== ids.length) return { ok: false, reason: 'Os itens precisam estar no inventário.' };
    // The seed comes from the loot stream and advances it: no re-roll by reloading.
    const loot = { ...this.state.loot };
    const seed = (Math.imul(loot.rngState ^ 0x27d4eb2d, 0x165667b1) + loot.nextChestId) >>> 0;
    loot.rngState = (loot.rngState + 0x6d2b79f5) >>> 0;
    const r = synthesize(items, this.synthesisEnv(), seed, this.state.activeHero);
    if ('error' in r) return { ok: false, reason: r.error };
    if (!spendGold(this.engine.state.wallet, r.gold)) return { ok: false, reason: 'Ouro insuficiente.' };
    const consumed = new Set(r.consumed);
    const next: RpgState = { ...this.state, loot, essence: this.state.essence - r.essence, inventory: [...this.state.inventory.filter((i) => !consumed.has(i.id)), r.item] };
    this.commit(next, 'synthesis');
    return { ok: true, item: r.item, message: `Síntese concluída: ${r.item.name}` };
  }

  // ---------------------------------------------------------------- runes
  runeUp(id: string): Outcome {
    const ok = canRuneUp(this.state.runes, id, this.state.record);
    if (!ok.ok) return ok;
    return this.apply({ ok: true, state: { ...this.state, runes: { ...this.state.runes, [id]: (this.state.runes[id] ?? 0) + 1 } } }, 'rune', true);
  }

  runeRespec(): Outcome {
    const cost = runeRespecCost(this.state.record);
    if (!Object.keys(this.state.runes).length) return { ok: false, reason: 'Nenhuma runa para redistribuir.' };
    if (!spendGold(this.engine.state.wallet, cost)) return { ok: false, reason: 'Ouro insuficiente.' };
    return this.apply({ ok: true, state: { ...this.state, runes: {} } }, 'runeRespec', true);
  }

  // ---------------------------------------------------------------- talents
  talentUp(nodeId: string): Outcome {
    const hero = this.state.activeHero;
    const h = this.hero;
    const ok = canRankUp(hero, h.talents, nodeId, this.engine.state.hero.level);
    if (!ok.ok) return ok;
    const talents = { ...h.talents, [nodeId]: (h.talents[nodeId] ?? 0) + 1 };
    return this.apply({ ok: true, state: { ...this.state, heroes: { ...this.state.heroes, [hero]: { ...h, talents } } } }, 'talent', true);
  }

  talentRespecCost(): number {
    return Math.round(80 * itemBudget(this.engine.state.hero.level));
  }

  /** Respec: 80·B(L) gold, points come back, cooldowns keep running. */
  talentRespec(): Outcome {
    const hero = this.state.activeHero;
    const h = this.hero;
    const start = startingSkillNode(hero);
    if (Object.entries(h.talents).every(([id, r]) => id === start && r === 1)) return { ok: false, reason: 'Nenhum talento para redistribuir.' };
    if (!spendGold(this.engine.state.wallet, this.talentRespecCost())) return { ok: false, reason: 'Ouro insuficiente.' };
    return this.apply({ ok: true, state: { ...this.state, heroes: { ...this.state.heroes, [hero]: { ...h, talents: { [start]: 1 }, skillSlots: [] } } } }, 'talentRespec', true);
  }

  /** Sets the active skill order (max 5 learned skills). */
  setSkillSlots(ids: readonly string[]): Outcome {
    const hero = this.state.activeHero;
    const h = this.hero;
    const learned = new Set(talentBonuses(hero, h.talents).skills.map((s) => s.id));
    const slots = [...new Set(ids)].filter((id) => learned.has(id) && skillDef(id)).slice(0, ACTIVE_SKILL_SLOTS);
    return this.apply({ ok: true, state: { ...this.state, heroes: { ...this.state.heroes, [hero]: { ...h, skillSlots: slots } } } }, 'skills', true);
  }

  // ---------------------------------------------------------------- portals
  setMode(mode: PortalMode): Outcome {
    return this.apply({ ok: true, state: { ...this.state, portal: { ...this.state.portal, mode } } }, 'portalMode');
  }

  travel(floor: number): Outcome {
    const r = this.engine.travelTo(floor);
    if (r.ok) this.onCommit();
    return r;
  }

  returnToFrontier(): Outcome {
    const r = this.engine.returnToFrontier();
    if (r.ok) this.onCommit();
    return r;
  }
}
