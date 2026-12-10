import { describe, expect, it } from 'vitest';
import { createInitialState, GameEngine } from '../src/core/GameEngine';
import { pointsForLevel } from '../src/progression/Attributes';
import { validateGameState } from '../src/save/validateState';

function engineAt(level: number, floor = 30): GameEngine {
  const s = createInitialState(9);
  s.dungeon.floor = floor;
  s.dungeon.highestFloor = floor;
  s.rpg.record = floor - 1;
  s.hero.level = level;
  s.hero.attributes = { unspent: 3, allocated: { strength: pointsForLevel(level) - 3 } as never };
  return new GameEngine(s);
}

describe('V1.8 — hero switch (Dárion ⇄ Nyra)', () => {
  it('unlocks Dárion, Nyra and Selene, also on old saves', () => {
    const s = createInitialState(1);
    s.rpg.heroes.archer.unlocked = false; // save from V1.7
    s.rpg.heroes.mage.unlocked = false;
    const e = new GameEngine(s);
    expect(e.state.rpg.heroes.warrior.unlocked).toBe(true);
    expect(e.state.rpg.heroes.archer.unlocked).toBe(true);
    expect(e.state.rpg.heroes.mage.unlocked).toBe(true);
    expect(e.switchHero('warrior').ok).toBe(false);
  });

  it('Nyra enters at the party level with her own points, skills and a valid save', () => {
    const e = engineAt(30);
    const gold = e.state.wallet.gold;
    expect(e.switchHero('archer')).toEqual({ ok: true });
    const { hero, rpg } = e.state;
    expect(rpg.activeHero).toBe('archer');
    expect(hero.level).toBe(30);
    expect(hero.attributes).toEqual({ unspent: pointsForLevel(30), allocated: {} });
    expect(e.build.skills.map((s) => s.def.id)).toEqual(['nyra_shadow_arrow']);
    expect(hero.combatant.hp).toBe(hero.combatant.stats.maxHp);
    expect(e.state.combat.enemy).toBeNull();
    expect(e.state.wallet.gold).toBe(gold);
    expect(e.state.dungeon.floor).toBe(30);
    // Dárion's progress is parked on his own record
    expect(rpg.heroes.warrior.level).toBe(30);
    expect(rpg.heroes.warrior.attributes?.unspent).toBe(3);
    expect(validateGameState(JSON.parse(JSON.stringify(e.state)))).toEqual([]);
  });

  it('Selene enters with her own skills and a valid save', () => {
    const e = engineAt(25);
    expect(e.switchHero('mage')).toEqual({ ok: true });
    expect(e.state.hero.level).toBe(25);
    expect(e.build.offense).toBe('magicPower');
    expect(e.build.skills.map((s) => s.def.id)).toEqual(['selene_arcane_shard']);
    expect(validateGameState(JSON.parse(JSON.stringify(e.state)))).toEqual([]);
  });

  it('switching back restores Dárion exactly; Nyra keeps what she earned', () => {
    const e = engineAt(20);
    const darionAttrs = structuredClone(e.state.hero.attributes);
    e.switchHero('archer');
    e.state.hero.level = 22; // she levelled while in the field
    e.state.hero.xp = 17;
    e.switchHero('warrior');
    expect(e.state.hero.level).toBe(20);
    expect(e.state.hero.attributes).toEqual(darionAttrs);
    expect(e.state.rpg.heroes.archer).toMatchObject({ level: 22, xp: 17, joined: true });
    e.switchHero('archer');
    expect(e.state.hero.level).toBe(22); // no second catch-up
    expect(validateGameState(JSON.parse(JSON.stringify(e.state)))).toEqual([]);
  });
});
