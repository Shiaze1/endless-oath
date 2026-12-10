/**
 * V1.10 — simulador da horda com o MOTOR REAL (GameEngine): o andar inteiro, com ondas, tempo,
 * habilidades, talentos e equipamento. Mede a taxa de conclusão, o tempo, os estouros e as mortes.
 *
 *   npm run sim:horde            # tabela resumida
 *   npm run sim:horde -- --seeds 20
 */
import { createInitialState, GameEngine } from '../../src/core/GameEngine';
import { planFloor } from '../../src/dungeon/horde';
import { pointsForLevel } from '../../src/progression/Attributes';
import { generateItem, type HeroId, type Item, type Rarity } from '../../src/rpg/items';
import { addItems, equip } from '../../src/rpg/state';
import { canRankUp, NODES } from '../../src/rpg/talents';

const R_POINTS: ReadonlyArray<[number, number]> = [[1, 1], [10, 6], [25, 12], [50, 20], [120, 35], [200, 50], [300, 65], [450, 83], [600, 101]];
function recommendedLevel(f: number): number {
  if (f <= 1) return 1;
  for (let i = 1; i < R_POINTS.length; i++) {
    const [f1, l1] = R_POINTS[i]!;
    const [f0, l0] = R_POINTS[i - 1]!;
    if (f <= f1) return Math.round(l0 + ((l1 - l0) * (f - f0)) / (f1 - f0));
  }
  return 101;
}

const WEAPON: Record<HeroId, [string, string | null]> = { warrior: ['w_sword', 'o_shield'], mage: ['w_staff', 'o_grimoire'], archer: ['w_longbow', 'o_quiver'] };
const CATS = ['armor', 'helmet', 'gloves', 'boots', 'amulet', 'ring', 'ring', 'earring', 'earring', 'bracelet', 'bracelet'] as const;

function engineFor(hero: HeroId, floor: number, rarity: Rarity | null, seed: number): GameEngine {
  const level = recommendedLevel(floor);
  const s = createInitialState(seed);
  s.rpg.activeHero = hero;
  s.hero.level = level;
  // atributos: metade em vida, metade no ataque do herói
  const pts = pointsForLevel(level);
  s.hero.attributes = { unspent: 0, allocated: hero === 'mage' ? { maxHp: Math.floor(pts / 2), magicPower: Math.ceil(pts / 2) } as never : { maxHp: Math.floor(pts / 2), attack: Math.ceil(pts / 2) } as never };
  s.dungeon.floor = floor;
  s.dungeon.highestFloor = floor;
  s.rpg.record = floor - 1;
  let rpg = s.rpg;
  if (rarity) {
    let n = seed * 100;
    const items: Item[] = [];
    const [w, o] = WEAPON[hero];
    items.push(generateItem({ seed: n++, itemLevel: level, rarity, hero, templateId: w }));
    if (o) items.push(generateItem({ seed: n++, itemLevel: level, rarity, hero, templateId: o }));
    for (const c of CATS) items.push(generateItem({ seed: n++, itemLevel: level, rarity, hero, category: c }));
    const add = addItems(rpg, items);
    if (add.ok) rpg = add.state;
    for (const it of items) {
      const r = equip(rpg, hero, level, it.id);
      if (r.ok) rpg = r.state;
    }
  }
  const talents: Record<string, number> = { ...rpg.heroes[hero].talents };
  for (const node of NODES[hero]) while (canRankUp(hero, talents, node.id, level).ok) talents[node.id] = (talents[node.id] ?? 0) + 1;
  rpg = { ...rpg, heroes: { ...rpg.heroes, [hero]: { ...rpg.heroes[hero], talents, joined: true } } };
  s.rpg = rpg;
  return new GameEngine(s);
}

interface Run { result: 'clear' | 'timeout' | 'death'; time: number; hpLeft: number }

function runFloor(hero: HeroId, floor: number, rarity: Rarity | null, seed: number): Run {
  const e = engineFor(hero, floor, rarity, seed);
  let result: Run['result'] | null = null;
  e.events.on('floor:cleared', () => (result = 'clear'));
  e.events.on('floor:timeout', () => (result = 'timeout'));
  e.events.on('hero:defeated', () => (result = 'death'));
  let t = 0;
  let minHp = 1;
  const limit = planFloor(floor).limit + 10;
  const h = e.state.hero.combatant;
  while (!result && t < limit) {
    e.step(0.05);
    t += 0.05;
    minHp = Math.min(minHp, h.hp / h.stats.maxHp);
  }
  return { result: result ?? 'timeout', time: t, hpLeft: minHp };
}

const seedsArg = process.argv.indexOf('--seeds');
const SEEDS = seedsArg > 0 ? Number(process.argv[seedsArg + 1]) : 12;
const FLOORS = [1, 5, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200, 300];
const fmt = (n: number, d = 0): string => n.toLocaleString('pt-BR', { maximumFractionDigits: d, minimumFractionDigits: d });

console.log(`# Simulação da horda (motor real, ${SEEDS} sementes por célula)`);
console.log('Nível = nível recomendado do andar; talentos gastos no limite; equipamento completo no nível do herói.');
console.log('Célula: conclusão % · tempo médio (s) · menor vida durante o andar (média). ⏱ = estourou o tempo, ☠ = morreu.\n');
for (const hero of ['warrior', 'archer', 'mage'] as HeroId[]) {
  console.log(`## ${hero}`);
  console.log(`| Andar | Nível | Inimigos | Tempo limite | sem itens | comum | raro | épico |`);
  console.log('|---|---|---|---|---|---|---|---|');
  for (const f of FLOORS) {
    const cells: string[] = [];
    for (const rar of [null, 'common', 'rare', 'epic'] as (Rarity | null)[]) {
      const runs = Array.from({ length: SEEDS }, (_, i) => runFloor(hero, f, rar, 1000 + i));
      const ok = runs.filter((r) => r.result === 'clear');
      const to = runs.filter((r) => r.result === 'timeout').length;
      const dead = runs.filter((r) => r.result === 'death').length;
      cells.push(`${fmt((ok.length / SEEDS) * 100)}% · ${ok.length ? fmt(ok.reduce((a, r) => a + r.time, 0) / ok.length) : '—'} s · ${ok.length ? fmt((ok.reduce((a, r) => a + r.hpLeft, 0) / ok.length) * 100) : '—'}%${to ? ` · ⏱${to}` : ''}${dead ? ` · ☠${dead}` : ''}`);
    }
    const p = planFloor(f);
    console.log(`| ${f} | ${recommendedLevel(f)} | ${p.total} | ${fmt(p.limit)} s | ${cells.join(' | ')} |`);
  }
  console.log();
}
