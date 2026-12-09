import { describe, expect, it } from 'vitest';
import { applyFields, fieldsOf, freePointsFor } from '../src/admin/editState';
import { createInitialState } from '../src/core/GameEngine';
import { pointsForLevel } from '../src/progression/Attributes';
import { validateGameState } from '../src/save/validateState';

describe('admin field editor', () => {
  it('round-trips without changes', () => {
    const s = createInitialState(7);
    const out = applyFields(s, fieldsOf(s));
    expect(fieldsOf(out)).toEqual(fieldsOf(s));
    expect(out).not.toBe(s);
  });

  it('applies level, gold and attributes and recomputes stats', () => {
    const s = createInitialState(7);
    const f = fieldsOf(s);
    const before = s.hero.combatant.stats.maxHp;
    f.level = 20;
    f.gold = 12345;
    f.allocated.maxHp = 10;
    f.unspent = freePointsFor(20, f.allocated);
    const out = applyFields(s, f);
    expect(out.hero.level).toBe(20);
    expect(out.wallet.gold).toBe(12345);
    expect(out.hero.combatant.stats.maxHp).toBeGreaterThan(before);
    expect(out.hero.attributes.unspent).toBe(pointsForLevel(20) - 10);
    expect(out.combat.phase).toBe('spawning');
    expect(validateGameState(out).length).toBe(0);
  });

  it('clamps hp and keeps the record floor at least the current floor', () => {
    const s = createInitialState(7);
    const f = fieldsOf(s);
    f.hp = 999999;
    f.floor = 9;
    f.highestFloor = 3;
    const out = applyFields(s, f);
    expect(out.hero.combatant.hp).toBe(out.hero.combatant.stats.maxHp);
    expect(out.dungeon.highestFloor).toBe(9);
    f.hp = 0;
    expect(applyFields(s, f).hero.combatant.hp).toBe(out.hero.combatant.stats.maxHp);
  });

  it('never reports negative free points', () => {
    expect(freePointsFor(1, { maxHp: 999 } as never)).toBe(0);
  });
});
