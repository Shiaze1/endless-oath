import { describe, expect, it } from 'vitest';
import { createInitialState, GameEngine } from '../src/core/GameEngine';
import { SkillRuntime } from '../src/rpg/skills';
import { SKILL_VISUALS } from '../src/rpg/visual/skillVisuals';
import { entryClip, SkillVfxLayer } from '../src/rendering/effects/skillVfx';
import { CHARACTER_SHEETS } from '../src/characters/sheets/characterSheets.config';

/** Dárion with his five skills learned (talent nodes that grant them). */
function darionWithSkills(seed: number): GameEngine {
  const s = createInitialState(seed);
  s.hero.level = 30;
  s.dungeon.floor = 12;
  s.dungeon.highestFloor = 12;
  s.rpg.record = 11;
  s.rpg.heroes.warrior.talents = {
    'warrior.juramento.root': 1, 'warrior.bastiao.root': 1, 'warrior.retaliacao.root': 1, 'warrior.juramento.e2': 1, 'warrior.bastiao.e2': 1,
  };
  return new GameEngine(s);
}

describe('V1.9 — skill VFX layer (presentation only)', () => {
  it('maps all 15 real skills, each to a distinct visual key', () => {
    const keys = Object.values(SKILL_VISUALS).map((v) => v.key);
    expect(keys).toHaveLength(15);
    expect(new Set(keys).size).toBe(15);
  });

  it('a sustained effect lives exactly as long as its real status and never stacks', () => {
    const rt = new SkillRuntime();
    const layer = new SkillVfxLayer();
    rt.slow = { pct: 0.2, left: 3 };
    layer.cast('selene_time_prison');
    layer.cast('selene_time_prison'); // recast restarts, does not duplicate
    expect(layer.size).toBe(1);
    rt.tick(2);
    layer.update(2, rt);
    expect(layer.size).toBe(1);
    rt.tick(1.1);
    layer.update(1.1, rt);
    expect(layer.size).toBe(0);
  });

  it('one-shots end on their last frame; projectiles end on impact', () => {
    const rt = new SkillRuntime();
    const layer = new SkillVfxLayer();
    layer.cast('selene_astral_collapse');
    layer.cast('nyra_shadow_arrow');
    layer.update(0.35, rt);
    expect(layer.size).toBe(1); // the arrow already hit
    layer.update(0.7, rt);
    expect(layer.size).toBe(0); // 12 frames at 12 FPS
  });

  it('Retaliação shows on the target only when the block actually returns the hit', () => {
    const rt = new SkillRuntime();
    const layer = new SkillVfxLayer();
    rt.retaliate = { coef: 1, left: 5 };
    layer.cast('darion_retaliation');
    expect(layer.size).toBe(0);
    layer.heroHit(rt); // still armed in the engine: no counter yet
    expect(layer.size).toBe(0);
    rt.retaliate.left = 0; // engine consumed it on this hit
    layer.heroHit(rt);
    expect(layer.size).toBe(1);
  });

  it('switching hero, death or a new target clears what no longer applies', () => {
    const rt = new SkillRuntime();
    rt.barrier = { amount: 50, left: 4 };
    rt.slow = { pct: 0.2, left: 3 };
    const layer = new SkillVfxLayer();
    layer.cast('selene_veil_barrier');
    layer.cast('selene_time_prison');
    layer.clear('target');
    layer.update(0.01, rt);
    expect(layer.size).toBe(1); // the caster's barrier stays
    layer.clear('all');
    expect(layer.size).toBe(0);
  });

  it('entry pose: suggested clip if the board has it and it ends; never a looping clip', () => {
    const selene = CHARACTER_SHEETS.find((d) => d.id === 'hero.mage')!;
    const darion = CHARACTER_SHEETS.find((d) => d.id === 'hero.warrior')!;
    expect(entryClip(selene, 'selene_veil_barrier')).toBe('cast'); // not the block with the painted barrier
    expect(entryClip(darion, 'darion_guardian_charge')).not.toBe('run'); // run loops
  });

  it('gameplay is identical with the VFX layer on or off (same seed, same simulated time)', () => {
    const run = (withVfx: boolean): string => {
      const e = darionWithSkills(77);
      const layer = new SkillVfxLayer();
      let casts = 0;
      if (withVfx) {
        e.events.on('skill:cast', ({ skillId }) => {
          casts++;
          layer.cast(skillId);
        });
        e.events.on('combat:attack', (r) => r.targetId === e.state.hero.combatant.id && layer.heroHit(e.skills));
      }
      for (let i = 0; i < 6000; i++) {
        e.step(0.05);
        if (withVfx) layer.update(0.05, e.skills);
      }
      if (withVfx) expect(casts).toBeGreaterThan(10);
      return JSON.stringify(e.state);
    };
    const a = JSON.parse(run(true));
    const b = JSON.parse(run(false));
    const diff = (x: unknown, y: unknown, path = ''): string[] => {
      if (typeof x !== 'object' || x === null) return x === y ? [] : [`${path}: ${String(x)} ≠ ${String(y)}`];
      return [...new Set([...Object.keys(x), ...Object.keys((y ?? {}) as object)])].flatMap((k) => diff((x as Record<string, unknown>)[k], (y as Record<string, unknown> | undefined)?.[k], `${path}.${k}`));
    };
    // enemy ids come from a process-wide counter (not gameplay): everything else must match exactly
    expect(diff(a, b).filter((d) => !d.startsWith('.combat.enemy.id:'))).toEqual([]);
  });
});
