/**
 * V1.7 stage A — headless balance check (no Canvas, no DOM).
 *
 *   npm run sim            (bundles with esbuild and runs in Node)
 *
 * Part 1 runs the real GameEngine with today's balance to see where a hero
 * actually gets to. Part 2 pits a hero (real stats formula, real stepDuel,
 * real damage formula) against single floors under the current curves and the
 * V1.7 candidate curves, with and without a candidate gear kit. Part 3 checks
 * the probability and point maths of the V1.7 spec. Nothing here changes the
 * game; candidate formulas live only in this file until approved.
 */
import { getClass } from '../../src/classes/classData';
import { attackInterval, performAttack, stepDuel } from '../../src/combat/CombatEngine';
import { createCombatant } from '../../src/combat/Combatant';
import type { Combatant } from '../../src/combat/CombatTypes';
import { addStats, type Stats } from '../../src/characters/Stats';
import { GameConfig } from '../../src/core/GameConfig';
import { createInitialState, GameEngine } from '../../src/core/GameEngine';
import { createRng, type Rng } from '../../src/core/Random';
import { getEnemyDefinition } from '../../src/enemies/enemyData';
import { scaleEnemyStats, enemyXpReward, enemyGoldReward } from '../../src/enemies/EnemyFactory';
import { allocateAttributes } from '../../src/progression/Attributes';
import { xpToNextLevel } from '../../src/progression/Experience';
import { computeHeroStats } from '../../src/progression/HeroStats';

const out: string[] = [];
const log = (s = ''): void => {
  out.push(s);
  console.log(s);
};
const fmt = (n: number, d = 0): string => (Number.isFinite(n) ? n.toLocaleString('pt-BR', { maximumFractionDigits: d, minimumFractionDigits: d }) : '—');
const pct = (n: number, d = 1): string => `${fmt(n * 100, d)}%`;

// ------------------------------------------------------------------ V1.7 candidate formulas (spec §2–§3)
const R_POINTS: ReadonlyArray<[number, number]> = [
  [1, 1], [10, 6], [25, 12], [50, 20], [120, 35], [200, 50], [300, 65], [450, 83], [600, 101],
];
function recommendedLevelRaw(f: number): number {
  if (f <= 1) return 1;
  for (let i = 1; i < R_POINTS.length; i++) {
    const [f1, l1] = R_POINTS[i]!;
    const [f0, l0] = R_POINTS[i - 1]!;
    if (f <= f1) return l0 + ((l1 - l0) * (f - f0)) / (f1 - f0);
  }
  return 101;
}
const recommendedLevel = (f: number): number => Math.min(101, Math.round(recommendedLevelRaw(f)));
const x = (f: number): number => (1 + (f - 1) / 10) / 1.9;
const B = (i: number): number => Math.pow(1 + (i - 1) / 8, 1.35);

function proposedFactor(f: number, growth: number, exp: number): number {
  if (f <= 10) return Math.pow(growth, f - 1);
  return Math.pow(growth, 9) * Math.pow(x(f), exp);
}
interface Curves {
  hp(f: number): number;
  atk(f: number): number;
  def(f: number): number;
  gold(f: number): number;
}
function candidate(hpExp: number, atkExp: number, defExp: number): Curves {
  return {
    hp: (f) => proposedFactor(f, 1.12, hpExp),
    atk: (f) => proposedFactor(f, 1.09, atkExp),
    def: (f) => proposedFactor(f, 1.06, defExp),
    gold: (f) => Math.pow(1.1, Math.min(f - 1, 9)) * Math.max(1, Math.pow(x(f), 1.35)),
  };
}
const PROPOSED = candidate(1.55, 1.15, 0.9);
/** Stage A suggestion: same shape, exponents fitted so rare gear at R(f) keeps clearing (see report). */
export const TUNED_EXP = { hp: Number(process.env['SIM_HP'] ?? 1.3), atk: Number(process.env['SIM_ATK'] ?? 0.85), def: Number(process.env['SIM_DEF'] ?? 0.9) };
const TUNED = candidate(TUNED_EXP.hp, TUNED_EXP.atk, TUNED_EXP.def);
const CURRENT: Curves = {
  hp: (f: number) => Math.pow(1.12, f - 1),
  atk: (f: number) => Math.pow(1.09, f - 1),
  def: (f: number) => Math.pow(1.06, f - 1),
  gold: (f: number) => Math.pow(1.1, f - 1),
};

/** Cumulative XP to reach a (fractional) level, interpolated between integers. */
function cumXp(level: number): number {
  let sum = 0;
  const whole = Math.floor(level);
  for (let l = 1; l < whole; l++) sum += xpToNextLevel(l);
  return sum + (level - whole) * xpToNextLevel(whole);
}
/** Spec §2: XP per kill anchored to R(f) over 10-floor windows / 50 kills (fractional R). */
function proposedXpPerKill(f: number): number {
  if (f <= 10) return Math.max(1, Math.round(12 * Math.pow(1.08, f - 1)));
  const start = Math.floor((f - 1) / 10) * 10 + 1;
  const diff = cumXp(recommendedLevelRaw(start + 10)) - cumXp(recommendedLevelRaw(start));
  return Math.max(1, Math.round(diff / 50));
}

// ------------------------------------------------------------------ hero builds
type Gear = 'none' | 'common' | 'rare' | 'epic' | 'legendary';
const RARITY_MULT: Record<Exclude<Gear, 'none'>, number> = { common: 1, rare: 1.18, epic: 1.32, legendary: 1.48 };
const AFFIXES: Record<Exclude<Gear, 'none'>, number> = { common: 0, rare: 2, epic: 3, legendary: 4 };

/**
 * Candidate warrior kit, sword + shield, every piece at item level I.
 * Conversions follow the attribute points (1 ATK = 0.6 DEF = 6 HP), the only
 * exchange rate the game has today; the spec leaves it open.
 * Affixes are counted as +10% of base budget each (the spec's upper bound).
 */
function gearStats(gear: Gear, itemLevel: number): Partial<Stats> {
  if (gear === 'none') return {};
  const b = B(itemLevel) * RARITY_MULT[gear] * (1 + 0.1 * AFFIXES[gear]);
  const accessories = 7 * 1.25 * b; // amulet, 2 earrings, 2 bracelets, 2 rings, ATK-equivalent
  return {
    attack: 8 * b + accessories / 3,
    maxHp: (20 + 10 + 6 + 8) * b + (accessories / 3) * 6,
    defense: (2 + 1 + 1 + 1) * b + 3 * b * 0.6 + (accessories / 3) * 0.6,
  };
}

function heroAt(level: number, gear: Gear, itemLevel = level): Combatant {
  const per = Math.floor(((level - 1) * GameConfig.progression.attributePointsPerLevel) / 3);
  const base = computeHeroStats(getClass('warrior'), level, { attack: per, maxHp: per, defense: per });
  const g = gearStats(gear, itemLevel);
  const stats = addStats(base, g);
  // Spec §3 sword + shield: shield +10% defence.
  if (gear !== 'none') stats.defense *= 1.1;
  return createCombatant({ id: 'hero', name: 'Dárion', side: 'hero', sprite: 'warrior', stats });
}

type Model = 'current' | 'proposed' | 'tuned';
const CURVES: Record<Model, Curves> = { current: null as unknown as Curves, proposed: PROPOSED, tuned: TUNED };
function enemyAt(model: Model, f: number, boss: boolean): Combatant {
  const def = getEnemyDefinition('green_slime');
  const m = model === 'current' ? CURRENT : CURVES[model];
  const s = { ...def.baseStats };
  s.maxHp = Math.round(s.maxHp * m.hp(f) * (boss ? 4 : 1));
  s.attack = s.attack * m.atk(f) * (boss ? 1.35 : 1);
  s.defense = s.defense * m.def(f);
  return createCombatant({ id: 'e', name: def.name, side: 'enemy', sprite: def.sprite, stats: s });
}

interface FloorRun {
  cleared: boolean;
  seconds: number;
  ttk: number[];
  bossTtk: number;
}
/** One floor: 5 fights, HP carried between fights, phases timed like the engine. */
function runFloor(model: Model, f: number, hero: Combatant, rng: Rng): FloorRun {
  const dt = GameConfig.simulationStep;
  hero.hp = hero.stats.maxHp;
  hero.alive = true;
  let seconds = 0;
  const ttk: number[] = [];
  let bossTtk = 0;
  for (let i = 0; i < GameConfig.dungeon.enemiesPerFloor; i++) {
    const boss = model !== 'current' && f % 10 === 0 && i === GameConfig.dungeon.enemiesPerFloor - 1;
    const enemy = enemyAt(model, f, boss);
    hero.attackTimer = 0;
    seconds += GameConfig.phases.spawnDelay;
    let t = 0;
    while (enemy.alive && hero.alive && t < 600) {
      stepDuel(hero, enemy, dt, rng);
      t += dt;
    }
    seconds += t;
    if (!hero.alive || enemy.alive) return { cleared: false, seconds: seconds + GameConfig.phases.defeatDelay, ttk, bossTtk };
    if (boss) bossTtk = t;
    else ttk.push(t);
    seconds += GameConfig.phases.victoryDelay;
  }
  return { cleared: true, seconds, ttk, bossTtk };
}

function quantile(a: number[], q: number): number {
  if (!a.length) return NaN;
  const s = [...a].sort((p, r) => p - r);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))]!;
}

// ------------------------------------------------------------------ Part 1: real engine, today's balance
function part1(seeds: number, hours: number): void {
  log('## 1. Motor real, balanceamento atual (guerreiro, pontos 1/3 em vida, ataque e defesa)');
  log('');
  const milestones = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50];
  const reach: Record<number, number[]> = {};
  const levels: Record<number, number[]> = {};
  const finals: { floor: number; level: number; deaths: number }[] = [];
  for (let s = 0; s < seeds; s++) {
    const engine = new GameEngine(createInitialState(1000 + s));
    const st = engine.state;
    const order = ['attack', 'maxHp', 'defense'] as const;
    let k = 0;
    for (let t = 0; t < hours * 3600; t += 30) {
      engine.simulate(30);
      while (st.hero.attributes.unspent > 0) {
        allocateAttributes(st, { [order[k % 3]!]: 1 });
        k++;
      }
      for (const m of milestones) {
        if (st.dungeon.highestFloor >= m && !(reach[m] ??= []).some((_, i) => i === s)) {
          if ((reach[m] ??= []).length === s) {
            reach[m]!.push(t + 30);
            (levels[m] ??= []).push(st.hero.level);
          }
        }
      }
    }
    finals.push({ floor: st.dungeon.highestFloor, level: st.hero.level, deaths: st.statistics.deaths });
  }
  log(`${seeds} seeds, ${hours} h simuladas cada (1×).`);
  log('');
  log('| Andar | Seeds que chegaram | Tempo P50 | Nível P50 | R(f) proposto |');
  log('|---|---|---|---|---|');
  for (const m of milestones) {
    const r = reach[m] ?? [];
    log(`| ${m} | ${r.length}/${seeds} | ${r.length ? fmtTime(quantile(r, 0.5)) : '—'} | ${r.length ? quantile(levels[m]!, 0.5) : '—'} | ${recommendedLevel(m)} |`);
  }
  const ff = finals.map((f) => f.floor);
  log('');
  log(`Ao fim de ${hours} h: recorde P50 ${quantile(ff, 0.5)} (mín ${Math.min(...ff)}, máx ${Math.max(...ff)}), nível P50 ${quantile(finals.map((f) => f.level), 0.5)}, mortes P50 ${quantile(finals.map((f) => f.deaths), 0.5)}.`);
  log('');
}
function fmtTime(sec: number): string {
  if (sec < 3600) return `${Math.round(sec / 60)} min`;
  return `${fmt(sec / 3600, 1)} h`;
}

// ------------------------------------------------------------------ Part 2: single-floor matchups
function part2(seeds: number): void {
  log('## 2. Duelo por andar: herói no nível R(f), itens no nível R(f), qualidade 1,0');
  log('');
  log('Taxa de conclusão do andar inteiro (5 lutas, vida não regenera entre lutas), TTK P50 do inimigo comum e duração do andar quando concluído. Chefe (×4 HP, ×1,35 ATK) só no modelo proposto, nos múltiplos de 10.');
  log('');
  const floors = [1, 5, 10, 11, 15, 20, 25, 26, 30, 40, 50, 51, 75, 100, 120, 150, 200, 300, 450, 600];
  const gears: Gear[] = ['none', 'common', 'rare', 'epic', 'legendary'];
  for (const model of ['current', 'proposed', 'tuned'] as Model[]) {
    log(`### Modelo ${model === 'current' ? 'atual (1,12^f…)' : model === 'proposed' ? 'proposto V1.7 (expoentes 1,55 / 1,15 / 0,90)' : `ajustado (expoentes ${TUNED_EXP.hp} / ${TUNED_EXP.atk} / ${TUNED_EXP.def})`}`);
    log('');
    log(`| Andar | R(f) | HP inimigo | ATK inimigo | ${gears.map((g) => `${g}: conclui / TTK / andar`).join(' | ')} |`);
    log(`|---|---|---|---|${gears.map(() => '---').join('|')}|`);
    for (const f of floors) {
      const L = recommendedLevel(f);
      const e = enemyAt(model, f, false);
      const cells = gears.map((g) => {
        let ok = 0;
        const ttk: number[] = [];
        const dur: number[] = [];
        for (let s = 0; s < seeds; s++) {
          const r = runFloor(model, f, heroAt(L, g), createRng(7919 * s + f));
          if (r.cleared) {
            ok++;
            dur.push(r.seconds);
          }
          ttk.push(...r.ttk);
        }
        return `${pct(ok / seeds, 0)} / ${ttk.length ? fmt(quantile(ttk, 0.5), 1) + ' s' : '—'} / ${dur.length ? fmt(quantile(dur, 0.5), 0) + ' s' : '—'}`;
      });
      log(`| ${f} | ${L} | ${fmt(e.stats.maxHp)} | ${fmt(e.stats.attack, 1)} | ${cells.join(' | ')} |`);
    }
    log('');
  }
}

// ------------------------------------------------------------------ Part 3: spec maths
function part3(): void {
  log('## 3. Conferência das contas da especificação');
  log('');
  log('### 3.1 HP do Slime (gráfico da proposta)');
  log('');
  log('| Andar | Atual | Proposto |');
  log('|---|---|---|');
  for (const f of [1, 10, 20, 30, 40, 50, 100, 200, 300, 450, 600]) log(`| ${f} | ${fmt(40 * CURRENT.hp(f))} | ${fmt(40 * PROPOSED.hp(f))} |`);
  log('');
  log('### 3.2 XP e ouro por abate');
  log('');
  log('| Andar | XP atual | XP proposto | Ouro atual | Ouro proposto | XP p/ subir no nível R(f) |');
  log('|---|---|---|---|---|---|');
  for (const f of [1, 10, 11, 20, 25, 50, 51, 100, 120, 200, 300, 450, 600]) {
    log(`| ${f} | ${fmt(enemyXpReward(12, f))} | ${fmt(proposedXpPerKill(f))} | ${fmt(enemyGoldReward(5, f))} | ${fmt(Math.max(1, Math.round(5 * PROPOSED.gold(f))))} | ${fmt(xpToNextLevel(recommendedLevel(f)))} |`);
  }
  log('');
  // Level actually reached by following the proposed XP with zero deaths.
  let level = 1;
  let xp = 0;
  const reached: string[] = [];
  for (let f = 1; f <= 600; f++) {
    xp += 5 * proposedXpPerKill(f);
    while (xp >= xpToNextLevel(level) && level < 101) {
      xp -= xpToNextLevel(level);
      level++;
    }
    if ([10, 25, 50, 120, 200, 300, 450, 600].includes(f)) reached.push(`${f}: ${level} (R ${recommendedLevel(f)})`);
  }
  log(`Nível alcançado só com XP de abates, sem mortes nem repetições: ${reached.join(' · ')}.`);
  log('');

  log('### 3.3 Frequência de baús (30% base, +5 p.p. por conclusão sem baú, teto 75%)');
  log('');
  for (const bonus of [0, 0.25]) {
    // Markov chain over consecutive misses.
    const p = (miss: number): number => Math.min(0.75, 0.3 * (1 + bonus) + 0.05 * miss);
    let dist = new Map<number, number>([[0, 1]]);
    let rate = 0;
    for (let it = 0; it < 400; it++) {
      const next = new Map<number, number>();
      rate = 0;
      for (const [m, w] of dist) {
        const pp = p(m);
        rate += w * pp;
        next.set(0, (next.get(0) ?? 0) + w * pp);
        next.set(m + 1, (next.get(m + 1) ?? 0) + w * (1 - pp));
      }
      dist = next;
    }
    let worst = 0;
    while (p(worst) < 0.75) worst++;
    log(`- Bônus relativo ${pct(bonus, 0)}: ${pct(rate, 1)} das conclusões dão baú a longo prazo (1 a cada ${fmt(1 / rate, 2)} andares); o teto de 75% chega após ${worst} conclusões seguidas sem baú.`);
  }
  log('');
  const chestW = [50, 30, 14, 4.5, 1.2, 0.28, 0.02];
  const chestMin = [1, 11, 26, 51, 76, 101, 126];
  const names = ['Comum', 'Incomum', 'Raro', 'Épico', 'Lendário', 'Mítico', 'Ancestral'];
  log(`Soma dos pesos de baú: ${fmt(chestW.reduce((a, b) => a + b, 0), 2)}. Soma dos pesos de item: ${fmt([65, 22, 9, 3, 0.8, 0.18, 0.02].reduce((a, b) => a + b, 0), 2)}.`);
  log('');
  const epicPlus = chestW.slice(3).reduce((a, b) => a + b, 0) / 100;
  const legPlus = chestW.slice(4).reduce((a, b) => a + b, 0) / 100;
  log(`- Pity épico+ (100 baús elegíveis): sem pity, P(nenhum épico+ em 100) = ${pct(Math.pow(1 - epicPlus, 100), 2)}. Na prática quase nunca dispara.`);
  log(`- Pity lendário+ (500 baús elegíveis): P(nenhum em 500) = ${pct(Math.pow(1 - legPlus, 500), 3)}. Idem.`);
  log('');
  log('Raridade do baú por andar (pesos de tiers bloqueados vão para Comum):');
  log('');
  log('| Andar | ' + names.join(' | ') + ' |');
  log('|---|' + names.map(() => '---').join('|') + '|');
  for (const f of [1, 11, 26, 51, 76, 101, 126]) {
    const w = chestW.map((v, i) => (f >= chestMin[i]! ? v : 0));
    w[0]! += 100 - w.reduce((a, b) => a + b, 0);
    log(`| ${f} | ${w.map((v) => fmt(v, 2) + '%').join(' | ')} |`);
  }
  log('');
  log('Raridade dos itens dentro de cada tipo de baú (pesos base normalizados entre o mínimo e o tier do baú + 1):');
  log('');
  const itemW = [65, 22, 9, 3, 0.8, 0.18, 0.02];
  const itemMin = [0, 0, 1, 2, 3, 4, 5];
  log('| Baú | ' + names.join(' | ') + ' |');
  log('|---|' + names.map(() => '---').join('|') + '|');
  for (let c = 0; c < 7; c++) {
    const lo = itemMin[c]!;
    const hi = Math.min(6, c + 1);
    const tot = itemW.slice(lo, hi + 1).reduce((a, b) => a + b, 0);
    log(`| ${names[c]} | ${itemW.map((v, i) => (i >= lo && i <= hi ? fmt((100 * v) / tot, 2) + '%' : '—')).join(' | ')} |`);
  }
  log('');

  log('### 3.4 Pontos de runa e de talento');
  log('');
  const branch = 1 + 3 * 3 + 2 * 2 * 2 + 3;
  const runePts = Math.floor(600 / 5) + 3 * 6;
  log(`- Custo de um ramo: entrada 1 + 3 menores × 3 + 2 maiores × 2 ranks × 2 + notável 3 = ${branch} pontos. Árvore inteira: 7 × ${branch} = ${7 * branch}. Sem Prestígio (bloqueado): ${6 * branch}. Sem Prestígio e Ambiente: ${5 * branch}.`);
  log(`- Pontos até o andar 600: 600/5 = 120 de recordes + 3 × 6 marcos de bioma (regiões 1–6) = ${runePts}.`);
  log(`- Talentos: 28 ranks × 3 ramos = 84 por herói. Modelo preferido: 50 (1 a cada 2 níveis até 101) + 10 de marcos = 60.`);
  log('');
}

/** Exponent grid: highest floor (of a fixed list) each gear tier clears in ≥95% of seeds. */
function grid(seeds: number): void {
  const floors = [10, 20, 30, 40, 50, 60, 75, 100, 120, 150, 200, 250, 300, 375, 450, 525, 600];
  log('| HP exp | ATK exp | sem itens | comum | raro | épico | TTK raro no 600 |');
  log('|---|---|---|---|---|---|---|');
  for (const hpExp of [1.55, 1.45, 1.4, 1.35, 1.3, 1.25]) {
    for (const atkExp of [1.15, 1.05, 0.95, 0.85]) {
      CURVES.tuned = candidate(hpExp, atkExp, 0.9);
      const wall = (g: Gear): string => {
        let best = 0;
        for (const f of floors) {
          let ok = 0;
          for (let s = 0; s < seeds; s++) if (runFloor('tuned', f, heroAt(recommendedLevel(f), g), createRng(31 * s + f)).cleared) ok++;
          if (ok / seeds < 0.95) break;
          best = f;
        }
        return best === 600 ? '600+' : `${best}`;
      };
      const ttk: number[] = [];
      for (let s = 0; s < seeds; s++) ttk.push(...runFloor('tuned', 601, heroAt(101, 'rare'), createRng(s)).ttk);
      log(`| ${hpExp} | ${atkExp} | ${wall('none')} | ${wall('common')} | ${wall('rare')} | ${wall('epic')} | ${ttk.length ? fmt(quantile(ttk, 0.5), 1) + ' s' : '—'} |`);
    }
  }
  CURVES.tuned = TUNED;
}

// ------------------------------------------------------------------ Part 4: enemy waves with a floor timer
interface Spawn {
  at: number;
  kind: 'common' | 'minion' | 'elite' | 'boss';
}
interface WaveFormat {
  id: string;
  name: string;
  limit: number | null;
  /** Spawn times and limit stretch with the floor's measured pace. */
  scaled?: boolean;
  spawns(boss: boolean): Spawn[];
}
const KIND_MULT: Record<Spawn['kind'], { hp: number; atk: number; units: number }> = {
  common: { hp: 1, atk: 1, units: 1 },
  minion: { hp: 0.4, atk: 0.45, units: 0.4 },
  elite: { hp: 1.8, atk: 1.2, units: 1.8 },
  boss: { hp: 4, atk: 1.35, units: 4 },
};
const FORMATS: WaveFormat[] = [
  { id: 'classico', name: 'Clássico: 5 seguidos, sem tempo', limit: null, spawns: (b) => [0, 1, 2, 3, 4].map((i) => ({ at: -1, kind: b && i === 4 ? 'boss' : 'common' })) },
  {
    id: 'ondas3',
    name: '3 ondas: 2 comuns (0 s), 2 comuns (15 s), elite ou chefe (30 s); limite 60 s',
    limit: 60,
    spawns: (b) => [
      { at: 0, kind: 'common' }, { at: 0, kind: 'common' },
      { at: 15, kind: 'common' }, { at: 15, kind: 'common' },
      { at: 30, kind: b ? 'boss' : 'elite' },
    ],
  },
  {
    id: 'enxame',
    name: 'Enxame: 3 lacaios a cada 8 s (4 ondas), elite ou chefe aos 32 s; limite 60 s',
    limit: 60,
    spawns: (b) => [
      ...[0, 8, 16, 24].flatMap((at) => [0, 1, 2].map(() => ({ at, kind: 'minion' as const }))),
      { at: 32, kind: b ? 'boss' : 'elite' },
    ],
  },
  {
    id: 'ondas3x',
    name: '3 ondas com ritmo do andar (tempos e limite × ritmo)',
    limit: 60,
    scaled: true,
    spawns: (b) => [
      { at: 0, kind: 'common' }, { at: 0, kind: 'common' },
      { at: 15, kind: 'common' }, { at: 15, kind: 'common' },
      { at: 30, kind: b ? 'boss' : 'elite' },
    ],
  },
  {
    id: 'enxamex',
    name: 'Enxame com ritmo do andar (tempos e limite × ritmo)',
    limit: 60,
    scaled: true,
    spawns: (b) => [
      ...[0, 8, 16, 24].flatMap((at) => [0, 1, 2].map(() => ({ at, kind: 'minion' as const }))),
      { at: 32, kind: b ? 'boss' : 'elite' },
    ],
  },
  {
    id: 'cerco',
    name: 'Cerco: 1 comum a cada 6 s por 42 s (8 inimigos); limite 60 s',
    limit: 60,
    spawns: (b) => [0, 6, 12, 18, 24, 30, 36, 42].map((at, i) => ({ at, kind: b && i === 7 ? 'boss' : 'common' })),
  },
];

interface WaveRun {
  outcome: 'cleared' | 'died' | 'timeout';
  seconds: number;
  maxAlive: number;
  hpLeft: number;
  units: number;
}
/**
 * The hero hits the oldest enemy on the field (single target, as today); every
 * enemy on the field attacks the hero. 'at: -1' means "after the previous one
 * died" (the classic loop, with its spawn/victory pauses).
 */
function runWaves(model: Model, f: number, hero: Combatant, rng: Rng, fmt_: WaveFormat, pace = 1): WaveRun {
  const dt = GameConfig.simulationStep;
  const boss = model !== 'current' && f % 10 === 0;
  const k = fmt_.scaled ? pace : 1;
  const spawns = fmt_.spawns(boss).map((s) => (s.at >= 0 ? { ...s, at: s.at * k } : s));
  const limit = fmt_.limit === null ? null : fmt_.limit * k;
  const units = spawns.reduce((a, s) => a + KIND_MULT[s.kind].units, 0);
  hero.hp = hero.stats.maxHp;
  hero.alive = true;
  hero.attackTimer = 0;
  const field: Combatant[] = [];
  let next = 0;
  let t = 0;
  let maxAlive = 0;
  let pause = GameConfig.phases.spawnDelay;
  const make = (k: Spawn['kind']): Combatant => {
    const e = enemyAt(model, f, false);
    const m = KIND_MULT[k];
    e.stats.maxHp = Math.max(1, Math.round(e.stats.maxHp * m.hp));
    e.hp = e.stats.maxHp;
    e.stats.attack *= m.atk;
    return e;
  };
  while (t < 900) {
    if (limit !== null && t >= limit) return { outcome: 'timeout', seconds: t, maxAlive, hpLeft: hero.hp / hero.stats.maxHp, units };
    // Spawns.
    while (next < spawns.length) {
      const s = spawns[next]!;
      if (s.at >= 0 ? t >= s.at : field.length === 0 && pause <= 0) {
        field.push(make(s.kind));
        next++;
        if (s.at < 0) break;
      } else break;
    }
    maxAlive = Math.max(maxAlive, field.length);
    if (!field.length && next >= spawns.length) return { outcome: 'cleared', seconds: t, maxAlive, hpLeft: hero.hp / hero.stats.maxHp, units };
    if (pause > 0) pause -= dt;
    if (field.length) {
      const target = field[0]!;
      hero.attackTimer += dt;
      while (hero.attackTimer + 1e-9 >= attackInterval(hero) && target.alive) {
        hero.attackTimer -= attackInterval(hero);
        performAttack(hero, target, rng);
      }
      for (const e of field) {
        if (!e.alive) continue;
        e.attackTimer += dt;
        while (e.attackTimer + 1e-9 >= attackInterval(e) && hero.alive) {
          e.attackTimer -= attackInterval(e);
          performAttack(e, hero, rng);
        }
      }
      if (!hero.alive) return { outcome: 'died', seconds: t, maxAlive, hpLeft: 0, units };
      if (!target.alive) {
        field.shift();
        if (spawns[next]?.at === -1) pause = GameConfig.phases.victoryDelay + GameConfig.phases.spawnDelay;
      }
    }
    t += dt;
  }
  return { outcome: 'timeout', seconds: t, maxAlive, hpLeft: hero.hp / hero.stats.maxHp, units };
}

function part4(seeds: number): void {
  log('## 4. Ondas de inimigos com tempo por andar (ideia nova, não está na V1.7)');
  log('');
  log(`Modelo ajustado (HP ${TUNED_EXP.hp} / ATK ${TUNED_EXP.atk}), herói no nível R(f). Lacaio = 40% HP / 45% ATK; elite = 180% / 120%; chefe = 400% / 135%. "Carga" é o HP total do andar em inimigos comuns (o clássico vale 5, ou 8 com chefe). Cada célula: conclui / morre / estoura o tempo · tempo P50 · inimigos ao mesmo tempo (máx P50) · vida que sobra P50.`);
  log('');
  const floors = [5, 25, 50, 100, 120, 300, 600];
  // Pace: median time to kill a common enemy with rare gear at R(f), relative to 3 s (floor 1 ≈ 2–4 s).
  const pace = new Map<number, number>();
  for (const f of floors) {
    const ttk: number[] = [];
    for (let s = 0; s < 40; s++) ttk.push(...runFloor('tuned', f, heroAt(recommendedLevel(f), 'rare'), createRng(s)).ttk);
    pace.set(f, Math.max(1, quantile(ttk, 0.5) / 3));
  }
  log(`Ritmo do andar (TTK P50 de um comum com itens raros ÷ 3 s, mínimo 1): ${floors.map((f) => `${f}: ×${fmt(pace.get(f)!, 1)}`).join(' · ')}.`);
  log('');
  for (const gear of ['common', 'rare', 'epic'] as Gear[]) {
    log(`### Itens ${gear}`);
    log('');
    log(`| Formato | Carga | ${floors.map((f) => `Andar ${f}`).join(' | ')} |`);
    log(`|---|---|${floors.map(() => '---').join('|')}|`);
    for (const wf of FORMATS) {
      const units = wf.spawns(false).reduce((a, s) => a + KIND_MULT[s.kind].units, 0);
      const cells = floors.map((f) => {
        const runs: WaveRun[] = [];
        for (let s = 0; s < seeds; s++) runs.push(runWaves('tuned', f, heroAt(recommendedLevel(f), gear), createRng(977 * s + f), wf, pace.get(f)));
        const n = (o: WaveRun['outcome']): string => pct(runs.filter((r) => r.outcome === o).length / seeds, 0);
        const ok = runs.filter((r) => r.outcome === 'cleared');
        return `${n('cleared')}/${n('died')}/${n('timeout')} · ${ok.length ? fmt(quantile(ok.map((r) => r.seconds), 0.5), 0) + ' s' : '—'} · ${quantile(runs.map((r) => r.maxAlive), 0.5)} · ${ok.length ? pct(quantile(ok.map((r) => r.hpLeft), 0.5), 0) : '—'}`;
      });
      log(`| ${wf.name} | ${fmt(units, 1)} | ${cells.join(' | ')} |`);
    }
    log('');
  }
}

const args = process.argv.slice(2);
if (args.includes('--grid')) {
  grid(30);
  process.exit(0);
}
const quick = args.includes('--quick');
log('# Simulação de balanceamento V1.7 — etapa A');
log('');
log(`Gerado por tools/sim/balance.ts${quick ? ' (modo rápido)' : ''}.`);
log('');
part3();
part2(quick ? 40 : 200);
part1(quick ? 4 : 20, quick ? 6 : 24);
part4(quick ? 40 : 200);

const target = args.find((a) => a.startsWith('--out='))?.slice(6);
if (target) {
  const { writeFileSync } = await import('node:fs');
  writeFileSync(target, out.join('\n') + '\n');
}
