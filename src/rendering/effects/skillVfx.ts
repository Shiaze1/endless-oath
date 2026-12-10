import type { CharacterAnimation, CharacterSheetDef } from '../../characters/sheets/CharacterSheetTypes';
import type { SkillRuntime } from '../../rpg/skills';
import { assetUrl } from '../../rpg/visual/assets';
import { SKILL_VISUALS, VFX_FRAME, vfxFrame, type SkillVisual } from '../../rpg/visual/skillVisuals';

/**
 * V1.9: camada de efeitos das habilidades (só apresentação).
 *
 * Lê o motor e nunca escreve nele:
 * - um efeito nasce do evento `skill:cast`;
 * - um efeito sustentado vive enquanto o status real do SkillRuntime durar (uma instância por
 *   habilidade, sem duplicar ao recarregar);
 * - o projétil voa do herói ao alvo e some no impacto;
 * - os de uma vez somem no último quadro.
 * Desenha o retângulo exato do atlas, sem suavização. Atlas carregados sob demanda e guardados em cache.
 */
const PROJECTILE_FLIGHT = 0.3;
const MAX_INSTANCES = 8;
/** Segundos até um efeito sustentado no herói ficar translúcido (um ciclo do atlas). */
const SUSTAIN_FADE_AT = 1;

interface Instance {
  skillId: string;
  vis: SkillVisual;
  t: number;
}

export interface VfxStage {
  heroX: number;
  enemyX: number | null;
  groundY: number;
  /** Escala do atlas em unidades lógicas (o atlas usa a mesma densidade das pranchas). */
  scale: number;
  reducedMotion: boolean;
}

export class SkillVfxLayer {
  private readonly images = new Map<string, HTMLImageElement>();
  private list: Instance[] = [];
  /** Retaliação armada: aparece no alvo quando o próximo golpe recebido é devolvido. */
  private retaliationArmed = false;

  get size(): number {
    return this.list.length;
  }

  /** Atlas da habilidade (carregado uma vez; null até terminar de carregar). */
  private image(vis: SkillVisual): HTMLImageElement | null {
    let img = this.images.get(vis.vfx);
    if (!img) {
      if (typeof Image === 'undefined') return null;
      img = new Image();
      img.decoding = 'async';
      img.src = assetUrl(vis.vfx);
      this.images.set(vis.vfx, img);
    }
    return img.complete && img.naturalWidth > 0 ? img : null;
  }

  /** Pré-carrega os atlas das habilidades em uso (troca de herói, abertura). */
  preload(skillIds: readonly string[]): void {
    for (const id of skillIds) {
      const vis = SKILL_VISUALS[id];
      if (vis) this.image(vis);
    }
  }

  /** Evento `skill:cast`. */
  cast(skillId: string): void {
    const vis = SKILL_VISUALS[skillId];
    if (!vis) return;
    this.image(vis);
    if (vis.onRetaliate) {
      this.retaliationArmed = true;
      return;
    }
    // sustentado: uma instância por habilidade (recomeça em vez de empilhar)
    this.list = this.list.filter((i) => i.skillId !== skillId);
    this.list.push({ skillId, vis, t: 0 });
    if (this.list.length > MAX_INSTANCES) this.list.splice(0, this.list.length - MAX_INSTANCES);
  }

  /** Golpe recebido pelo herói: se a Retaliação estava armada e o motor a consumiu, mostra o contra-golpe. */
  heroHit(skills: SkillRuntime): void {
    if (!this.retaliationArmed || skills.retaliate.left > 0) return;
    this.retaliationArmed = false;
    const vis = SKILL_VISUALS['darion_retaliation']!;
    this.list.push({ skillId: 'darion_retaliation', vis, t: 0 });
  }

  /** Alvo trocado, troca de herói, morte ou portal: some o que estava preso ao alvo (ou tudo). */
  clear(scope: 'target' | 'all'): void {
    this.list = scope === 'all' ? [] : this.list.filter((i) => i.vis.anchor === 'caster');
    if (scope === 'all') this.retaliationArmed = false;
  }

  update(dt: number, skills: SkillRuntime): void {
    if (this.retaliationArmed && skills.retaliate.left <= 0) this.retaliationArmed = false; // janela venceu sem golpe
    for (const i of this.list) i.t += dt;
    this.list = this.list.filter((i) => {
      if (i.vis.anchor === 'projectile') return i.t < PROJECTILE_FLIGHT;
      if (i.vis.sustain) return i.vis.sustain(skills);
      return vfxFrame(false, i.t) !== null;
    });
  }

  draw(ctx: CanvasRenderingContext2D, stage: VfxStage): void {
    if (!this.list.length) return;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    for (const i of this.list) {
      const img = this.image(i.vis);
      if (!img) continue;
      const loop = i.vis.loop || i.vis.anchor === 'projectile';
      const frame = vfxFrame(loop, i.t);
      if (frame === null) continue;
      // sustentado no herói: entra inteiro e, depois do primeiro ciclo, fica translúcido para não esconder o corpo
      const base = stage.reducedMotion ? 0.6 : 1;
      ctx.globalAlpha = i.vis.sustain && i.vis.anchor === 'caster' && i.t > SUSTAIN_FADE_AT ? base * 0.62 : base;
      let x: number;
      let y: number;
      let pivot: { x: number; y: number } = VFX_FRAME.ground;
      if (i.vis.anchor === 'caster') {
        x = stage.heroX;
        y = stage.groundY;
      } else if (stage.enemyX === null) {
        continue;
      } else if (i.vis.anchor === 'target') {
        x = stage.enemyX;
        y = stage.groundY;
      } else {
        const k = Math.min(1, i.t / PROJECTILE_FLIGHT);
        x = stage.heroX + 8 + (stage.enemyX - stage.heroX - 8) * k;
        y = stage.groundY - 16;
        pivot = VFX_FRAME.pivot;
      }
      ctx.drawImage(img, frame * VFX_FRAME.w, 0, VFX_FRAME.w, VFX_FRAME.h,
        Math.round(x - pivot.x * stage.scale), Math.round(y - pivot.y * stage.scale), VFX_FRAME.w * stage.scale, VFX_FRAME.h * stage.scale);
    }
    ctx.restore();
  }
}

/** Pose de entrada para a habilidade: a sugerida, se a prancha tiver e ela terminar; senão habilidade/ataque. */
export function entryClip(def: Pick<CharacterSheetDef, 'animations'>, skillId: string): CharacterAnimation | null {
  const vis = SKILL_VISUALS[skillId];
  if (!vis) return null;
  for (const c of [vis.bodyClip, 'skill', 'attack'] as CharacterAnimation[]) {
    const a = def.animations[c];
    if (a && !a.loop) return c;
  }
  return null;
}
