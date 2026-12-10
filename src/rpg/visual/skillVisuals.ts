import type { CharacterAnimation } from '../../characters/sheets/CharacterSheetTypes';
import type { SkillRuntime } from '../skills';

/**
 * V1.9: o que cada uma das 15 habilidades reais mostra na tela (só apresentação).
 *
 * As chaves vêm de art-source/selene-v1.9/integracao/skills-vfx.json. Os IDs
 * de jogo (SKILLS) não mudam e nada aqui toca em dano, recarga ou mana: o
 * efeito nasce do evento `skill:cast` do motor e os sustentados acompanham o
 * status real do SkillRuntime (somem quando ele acaba, sem duplicar).
 *
 * Atlas: 12 quadros de 256×192 em fila (base 128×96 ampliada 2×), 12 FPS,
 * pivô central (128,104), pivô de chão (128,154).
 */
export type VfxAnchor = 'caster' | 'target' | 'projectile';

export interface SkillVisual {
  /** Chave visual do pacote, ex.: "selene.fragmento_arcano". */
  key: string;
  /** Asset do atlas e do ícone no manifesto (rpg/skills/<herói>/<chave>/vfx|icon). */
  vfx: string;
  icon: string;
  anchor: VfxAnchor;
  /** Repete enquanto o status real durar (sustentado) ou toca uma vez. */
  loop: boolean;
  /** Pose de entrada sugerida; cai para outra pose da prancha se ela não tiver esta. */
  bodyClip: CharacterAnimation;
  /** Status do SkillRuntime que mantém o efeito na tela (sustentados). */
  sustain?: (s: SkillRuntime) => boolean;
  /** Retaliação: o efeito aparece no alvo só quando o bloqueio devolve o golpe. */
  onRetaliate?: boolean;
}

export const VFX_FRAME = { w: 256, h: 192, frames: 12, fps: 12, pivot: { x: 128, y: 104 }, ground: { x: 128, y: 154 } } as const;

const v = (hero: 'darion' | 'selene' | 'nyra', name: string, anchor: VfxAnchor, loop: boolean, bodyClip: CharacterAnimation, extra: Partial<SkillVisual> = {}): SkillVisual => ({
  key: `${hero}.${name}`,
  vfx: `rpg/skills/${hero}/${name}/vfx`,
  icon: `rpg/skills/${hero}/${name}/icon`,
  anchor,
  loop,
  bodyClip,
  ...extra,
});

export const SKILL_VISUALS: Readonly<Record<string, SkillVisual>> = {
  darion_oath_cut: v('darion', 'corte_do_juramento', 'caster', false, 'attack'),
  darion_iron_bastion: v('darion', 'bastiao_de_ferro', 'caster', true, 'block', { sustain: (s) => s.damageReduction.left > 0 }),
  darion_guardian_charge: v('darion', 'investida_do_guardiao', 'caster', false, 'run'),
  darion_retaliation: v('darion', 'retaliacao', 'target', false, 'block', { onRetaliate: true }),
  darion_last_oath: v('darion', 'ultimo_juramento', 'caster', true, 'block', { sustain: (s) => s.barrier.left > 0 && s.barrier.amount > 0 }),
  selene_arcane_shard: v('selene', 'fragmento_arcano', 'projectile', false, 'cast'),
  selene_time_prison: v('selene', 'prisao_temporal', 'target', true, 'cast', { sustain: (s) => s.slow.left > 0 }),
  selene_astral_collapse: v('selene', 'colapso_astral', 'target', false, 'cast'),
  // o bloqueio da prancha já traz uma barreira desenhada: entra com a conjuração e o VFX sustenta
  selene_veil_barrier: v('selene', 'barreira_do_veu', 'caster', true, 'cast', { sustain: (s) => s.barrier.left > 0 && s.barrier.amount > 0 }),
  selene_reality_rift: v('selene', 'rasgo_da_realidade', 'target', true, 'cast', { sustain: (s) => s.dot.left > 0 }),
  // Nyra não tem linha "shoot": as setas usam a pose de ataque (soltura do arco)
  nyra_shadow_arrow: v('nyra', 'flecha_sombria', 'projectile', false, 'attack'),
  nyra_shadow_rain: v('nyra', 'chuva_de_sombras', 'target', false, 'attack'),
  nyra_hunter_mark: v('nyra', 'marca_do_cacador', 'target', true, 'attack', { sustain: (s) => s.mark.left > 0 }),
  nyra_abyssal_burst: v('nyra', 'explosao_abissal', 'target', false, 'skill'),
  nyra_shadow_step: v('nyra', 'passo_sombrio', 'caster', true, 'dodge', { sustain: (s) => s.dodge.left > 0 }),
};

/** Quadro do atlas para o tempo decorrido; null quando um efeito de uma vez já terminou. */
export function vfxFrame(loop: boolean, elapsed: number): number | null {
  if (!Number.isFinite(elapsed) || elapsed < 0) return null;
  const n = Math.floor(elapsed * VFX_FRAME.fps);
  return loop ? n % VFX_FRAME.frames : n < VFX_FRAME.frames ? n : null;
}
