import { visualAsset } from './assets';

/**
 * V1.8: ícones de talentos, habilidades e runas da conta.
 *
 * Os IDs dos nós e das habilidades não mudam; só a arte. Cada entrada aponta
 * para um asset V1.8 do manifesto (talentos: ladrilho com fundo, linguagem
 * visual do herói; runas: símbolo recortado). Nós sem desenho próprio ainda
 * ficam no ícone legado e estão listados em docs/V1_8_ICONES_FALTANTES.md.
 * Símbolos "shared/" são comuns aos três heróis (variante registrada).
 */
const T = (hero: 'darion' | 'selene' | 'nyra' | 'shared', name: string): string => `rpg/talents/${hero}/${name}`;
const R = (name: string): string => `rpg/runes/account/${name}`;

export const TALENT_ART: Readonly<Record<string, string>> = {
  'warrior.juramento.root': T('darion', 'corte_juramento'),
  'warrior.juramento.p1': T('darion', 'cruz_sagrada'),
  'warrior.juramento.p2': T('shared', 'fogueira'),
  'warrior.juramento.p3': T('shared', 'alvo'),
  'warrior.juramento.e1': T('darion', 'machado'),
  'warrior.juramento.e2': T('darion', 'investida'),
  'warrior.juramento.e3': T('darion', 'ira_justa'),
  'warrior.juramento.s1': T('darion', 'prece'),
  'warrior.juramento.apex': T('darion', 'elmo_aureo'),
  'warrior.bastiao.root': T('darion', 'escudo_sagrado'),
  'warrior.bastiao.p1': T('darion', 'couraca_viva'),
  'warrior.bastiao.p2': T('darion', 'parede_escudos'),
  'warrior.bastiao.p3': T('shared', 'coracao'),
  'warrior.bastiao.e1': T('darion', 'muralha'),
  'warrior.bastiao.e2': T('darion', 'estandarte'),
  'warrior.bastiao.e3': T('shared', 'pocao_vida'),
  'warrior.bastiao.s1': T('shared', 'lanterna'),
  'warrior.bastiao.s2': T('darion', 'tropa'),
  'warrior.bastiao.apex': T('darion', 'portao_fortaleza'),
  'warrior.retaliacao.root': T('darion', 'martelo'),
  'warrior.retaliacao.p2': T('shared', 'braco'),
  'warrior.retaliacao.p3': T('shared', 'bota_alada'),
  'warrior.retaliacao.e1': T('darion', 'contra_ataque'),
  'mage.arcano.root': T('selene', 'cristais'),
  'mage.arcano.p1': T('selene', 'mente_estelar'),
  'mage.arcano.p2': T('selene', 'mao_chama'),
  'mage.arcano.p3': T('selene', 'estrela_orbital'),
  'mage.arcano.e1': T('selene', 'raio_arcano'),
  'mage.arcano.e2': T('selene', 'meteoros'),
  'mage.arcano.e3': T('selene', 'atomo'),
  'mage.arcano.s1': T('selene', 'tomo_aberto'),
  'mage.arcano.apex': T('selene', 'galaxia'),
  'mage.tempo.root': T('selene', 'relogio'),
  'mage.tempo.p1': T('selene', 'ampulheta'),
  'mage.tempo.p2': T('shared', 'bota_alada'),
  'mage.tempo.e2': T('selene', 'eclipse'),
  'mage.tempo.s1': T('selene', 'vortice_agua'),
  'mage.tempo.apex': T('selene', 'pentagrama'),
  'mage.veu.root': T('selene', 'cupula_veu'),
  'mage.veu.p1': T('shared', 'coracao'),
  'mage.veu.p3': T('selene', 'passo_fantasma'),
  'mage.veu.s2': T('shared', 'pocao_mana'),
  'archer.precisao.root': T('nyra', 'flecha_sombria'),
  'archer.precisao.p1': T('nyra', 'mira'),
  'archer.precisao.p2': T('nyra', 'olho_alvo'),
  'archer.precisao.p3': T('shared', 'setas'),
  'archer.precisao.e2': T('nyra', 'chuva_flechas'),
  'archer.precisao.e3': T('nyra', 'tres_flechas'),
  'archer.precisao.s2': T('shared', 'alvo'),
  'archer.precisao.apex': T('nyra', 'caveira'),
  'archer.sombras.root': T('nyra', 'passo_sombrio'),
  'archer.sombras.p1': T('nyra', 'nevoa'),
  'archer.sombras.p2': T('nyra', 'capuz'),
  'archer.sombras.e1': T('nyra', 'corvo_lunar'),
  'archer.sombras.e2': T('nyra', 'explosao_sombria'),
  'archer.sombras.e3': T('nyra', 'arvore_olho'),
  'archer.sombras.s2': T('nyra', 'duplo_sombrio'),
  'archer.caca.root': T('nyra', 'marca_cervo'),
  'archer.caca.p2': T('nyra', 'corrida'),
  'archer.caca.e1': T('nyra', 'armadilha'),
  'archer.caca.s2': T('shared', 'trevo'),
};

/** As 15 habilidades principais: mesmo desenho do talento que as concede. */
export const SKILL_ART: Readonly<Record<string, string>> = {
  darion_oath_cut: T('darion', 'corte_juramento'),
  darion_iron_bastion: T('darion', 'escudo_sagrado'),
  darion_guardian_charge: T('darion', 'investida'),
  darion_retaliation: T('darion', 'martelo'),
  darion_last_oath: T('darion', 'estandarte'),
  selene_arcane_shard: T('selene', 'cristais'),
  selene_time_prison: T('selene', 'relogio'),
  selene_astral_collapse: T('selene', 'meteoros'),
  selene_veil_barrier: T('selene', 'cupula_veu'),
  selene_reality_rift: T('selene', 'eclipse'),
  nyra_shadow_arrow: T('nyra', 'flecha_sombria'),
  nyra_shadow_rain: T('nyra', 'chuva_flechas'),
  nyra_hunter_mark: T('nyra', 'marca_cervo'),
  nyra_abyssal_burst: T('nyra', 'explosao_sombria'),
  nyra_shadow_step: T('nyra', 'passo_sombrio'),
};

/** Runas da conta: grupos da prancha → ramos reais (saque ↔ Economia, chefes ↔ Sobrevivência; Ambiente não tem grupo). */
export const RUNE_ART: Readonly<Record<string, string>> = {
  'rune.exploracao.0': R('placa'),
  'rune.exploracao.1': R('acampamento'),
  'rune.exploracao.2': R('bussola'),
  'rune.exploracao.3': R('luneta'),
  'rune.exploracao.4': R('montanha'),
  'rune.exploracao.5': R('portal_marco'),
  'rune.exploracao.6': R('mapa'),
  'rune.combate.0': R('espadas_louro'),
  'rune.combate.1': R('impacto_duplo'),
  'rune.combate.2': R('coracao'),
  'rune.combate.3': R('escudo_cruz'),
  'rune.combate.4': R('espada'),
  'rune.combate.5': R('mira'),
  'rune.combate.6': R('espada_fogo'),
  'rune.saque.0': R('bau_gema'),
  'rune.saque.1': R('bau_mais'),
  'rune.saque.2': R('moeda'),
  'rune.saque.3': R('moedas'),
  'rune.saque.4': R('bolsa'),
  'rune.saque.5': R('bau_aberto'),
  'rune.saque.6': R('mochila'),
  'rune.essencia.0': R('cristal'),
  'rune.essencia.1': R('constelacao'),
  'rune.essencia.2': R('lingotes'),
  'rune.essencia.3': R('bigorna'),
  'rune.essencia.4': R('pedra_runica'),
  'rune.essencia.5': R('ampulheta'),
  'rune.essencia.6': R('cubo'),
  'rune.chefes.0': R('caveira_coroada'),
  'rune.chefes.1': R('demonio'),
  'rune.chefes.2': R('cupula'),
  'rune.chefes.3': R('impacto'),
  'rune.chefes.4': R('flecha_arcana'),
  'rune.chefes.5': R('escudo_orbita'),
  'rune.chefes.6': R('torre'),
  'rune.prestigio.0': R('estrela_louro'),
  'rune.prestigio.1': R('infinito'),
  'rune.prestigio.2': R('portal'),
  'rune.prestigio.3': R('camadas'),
  'rune.prestigio.4': R('grimorio'),
  'rune.prestigio.5': R('coroa'),
  'rune.prestigio.6': R('cruz_vida'),
};

const pick = (map: Readonly<Record<string, string>>, id: string, legacy: string): string => {
  const art = map[id];
  return art && visualAsset(art) && visualAsset(art)!.status !== 'rejected' ? art : legacy;
};

export const talentArt = (n: { id: string; icon: string }): string => pick(TALENT_ART, n.id, n.icon);
export const skillArt = (d: { id: string; icon: string }): string => pick(SKILL_ART, d.id, d.icon);
export const runeArt = (n: { id: string; icon: string }): string => pick(RUNE_ART, n.id, n.icon);
