import { describe, expect, it } from 'vitest';
import { createInitialState, GameEngine } from '../src/core/GameEngine';
import { RANKS, rankForRecord, rankPromotion } from '../src/progression/Ranks';
import { enemiesRequired } from '../src/dungeon/Dungeon';
import { displayedRegionForFloor, WORLD_REGIONS, worldRegionForFloor } from '../src/dungeon/worldMap';
import { buildHudView, healthTone, ratio } from '../src/ui/hud/HudViewModel';

describe('Patentes', () => {
  it('has ten ranks with strictly increasing thresholds starting at floor 1', () => {
    expect(RANKS).toHaveLength(10);
    expect(RANKS[0]!.minFloor).toBe(1);
    for (let i = 1; i < RANKS.length; i++) expect(RANKS[i]!.minFloor).toBeGreaterThan(RANKS[i - 1]!.minFloor);
  });

  it('switches exactly at each threshold', () => {
    const cases: Array<[number, string]> = [
      [1, 'Errante'], [49, 'Errante'], [50, 'Aventureiro'], [119, 'Aventureiro'], [120, 'Explorador do Véu'],
      [199, 'Explorador do Véu'], [200, 'Guardião das Ruínas'], [300, 'Caçador do Abismo'], [450, 'Arauto Carmesim'],
      [600, 'Lorde das Runas'], [999, 'Lorde das Runas'], [1000, 'Conquistador Eterno'], [2500, 'Imortal do Labirinto'],
      [4999, 'Imortal do Labirinto'], [5000, 'Lenda Infinita'], [1e9, 'Lenda Infinita'],
    ];
    for (const [floor, name] of cases) expect(rankForRecord(floor).rank.name, `andar ${floor}`).toBe(name);
  });

  it('never decreases as the record grows and guards invalid input', () => {
    let last = 0;
    for (let f = 1; f <= 6000; f += 7) {
      const { index } = rankForRecord(f);
      expect(index).toBeGreaterThanOrEqual(last);
      last = index;
    }
    for (const bad of [NaN, -5, 0, Infinity, -Infinity]) expect(rankForRecord(bad).rank.id).toBe('errante');
  });

  it('reports progress and remaining floors, full at the maximum rank', () => {
    const r = rankForRecord(25);
    expect(r.next?.name).toBe('Aventureiro');
    expect(r.remaining).toBe(25);
    expect(r.progress).toBeCloseTo(24 / 49);
    const max = rankForRecord(7000);
    expect(max.next).toBeNull();
    expect(max.progress).toBe(1);
    expect(max.remaining).toBe(0);
  });
});

describe('Patente — promoção', () => {
  it('announces only when a threshold is crossed, the highest one reached', () => {
    expect(rankPromotion(1, 49)).toBeNull();
    expect(rankPromotion(49, 50)?.name).toBe('Aventureiro');
    expect(rankPromotion(40, 130)?.name).toBe('Explorador do Véu');
    expect(rankPromotion(60, 55)).toBeNull();
    expect(rankPromotion(5000, 9000)).toBeNull();
    expect(rankPromotion(NaN, 50)?.name).toBe('Aventureiro');
  });

  it('never gives combat bonuses: hero stats do not depend on the record', () => {
    const a = createInitialState(9);
    const b = createInitialState(9);
    b.dungeon.highestFloor = 5000;
    expect(b.hero.combatant.stats).toEqual(a.hero.combatant.stats);
    for (const r of RANKS) expect(Object.keys(r).sort()).toEqual(['emblem', 'id', 'minFloor', 'name']);
  });
});

describe('World map', () => {
  it('covers every floor without gaps or overlap', () => {
    for (let i = 1; i < WORLD_REGIONS.length; i++) expect(WORLD_REGIONS[i]!.minFloor).toBe(WORLD_REGIONS[i - 1]!.maxFloor! + 1);
    expect(WORLD_REGIONS.at(-1)!.maxFloor).toBeNull();
    expect(worldRegionForFloor(50).id).toBe('amazonia');
    expect(worldRegionForFloor(51).id).toBe('cidade');
    expect(worldRegionForFloor(10_000).id).toBe('castelo');
  });

  it('only shows produced maps', () => {
    expect(displayedRegionForFloor(51).id).toBe('amazonia');
    expect(displayedRegionForFloor(700).status).toBe('available');
  });
});

describe('HudViewModel', () => {
  it('reads the real state without mutating it', () => {
    const engine = new GameEngine(createInitialState(42));
    for (let i = 0; i < 400; i++) engine.update(0.05);
    const before = JSON.stringify(engine.state);
    const view = buildHudView({ state: engine.state, speed: 2 });
    expect(JSON.stringify(engine.state)).toBe(before);
    expect(view.className).toBe('Guerreiro');
    expect(view.killsTarget).toBe(enemiesRequired(engine.state.dungeon.floor));
    expect(view.speed).toBe(2);
    expect(view.attributes).toHaveLength(6);
    expect(view.mapLabel).toBe('MAPA 01 — FLORESTA AMAZÔNICA');
  });

  it('clamps broken numbers instead of showing NaN', () => {
    const state = createInitialState(1);
    state.hero.combatant.hp = NaN;
    state.wallet.gold = Infinity;
    state.dungeon.killsOnFloor = 99;
    state.dungeon.floor = -3;
    const v = buildHudView({ state, speed: 1, attributePoints: NaN });
    expect(v.hp.value).toBe(0);
    expect(v.hp.ratio).toBe(0);
    expect(v.hp.tone).toBe('critical');
    expect(v.gold).toBe(0);
    expect(v.floor).toBe(1);
    expect(v.kills).toBe(enemiesRequired(1));
    expect(v.attributePoints).toBe(0);
    expect(JSON.stringify(v)).not.toMatch(/NaN|Infinity/);
  });

  it('describes kills, objective, record and the absent enemy', () => {
    const state = createInitialState(3);
    state.dungeon.floor = 4;
    state.dungeon.highestFloor = 9;
    state.dungeon.killsOnFloor = 0;
    state.combat.enemy = null;
    let v = buildHudView({ state, speed: 1 });
    expect(v.enemy).toBeNull();
    expect(v.record).toBe(9);
    expect(v.objective).toBe(`Derrotar ${enemiesRequired(4)} inimigos para chegar ao andar 5`);
    state.dungeon.killsOnFloor = enemiesRequired(4) - 1;
    v = buildHudView({ state, speed: 1 });
    expect(v.objective).toBe('Derrotar 1 inimigo para chegar ao andar 5');
  });

  it('marks floors of unproduced maps honestly', () => {
    const state = createInitialState(5);
    state.dungeon.floor = 60;
    state.dungeon.highestFloor = 60;
    const v = buildHudView({ state, speed: 1 });
    expect(v.mapName).toBe('Floresta Amazônica');
    expect(v.mapNote).toContain('Cidade Abandonada');
    expect(v.rank.rank.name).toBe('Aventureiro');
  });

  it('uses fixed semantic health tones', () => {
    expect(healthTone(100, 100)).toBe('healthy');
    expect(healthTone(50, 100)).toBe('warning');
    expect(healthTone(25, 100)).toBe('critical');
    expect(ratio(5, 0)).toBe(0);
  });
});
