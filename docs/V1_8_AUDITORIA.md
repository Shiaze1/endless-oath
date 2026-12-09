# V1.8 — Auditoria antes da reformulação artística

> Etapa de auditoria do pedido "Reformulação artística dos sistemas RPG V1.8". **Nenhum sistema funcional muda nesta etapa.**

## 1. Base

| Item | Valor |
|---|---|
| Commit inicial | `a7328fb` (V1.7 completa: 7 telas, docs, capturas) |
| Branch de trabalho | `claude/v1-8-arte`, criada a partir de `a7328fb`. A V1.7 continua intacta em `claude/v1-6-fechamento`. |
| Testes | 146 passando (Vitest), `tsc` estrito limpo, `npm run build` aprovado |
| Capturas "antes" | `docs/screenshots/v1_7/`: 7 telas, desktop e celular, mais as abas do Status |
| Estado do jogo | `GAME_STATE_VERSION = 3`, `RPG_STATE_VERSION = 1`, envelope `SAVE_SCHEMA_VERSION = 1` |

## 2. Pranchas de referência da V1.8

| Arquivo | Situação |
|---|---|
| `equipamentos_do_juramento_eterno_em_pixel_art.png` | recebido, guardado em `art-source/rpg-v1.8/` |
| `baús_das_sete_raridades_do_juramento.png` | recebido, guardado em `art-source/rpg-v1.8/` |
| `atlas_de_runas_da_conta.png` | recebido, guardado em `art-source/rpg-v1.8/` |
| `atlas_de_talentos_em_pixel_art.png` | recebido, guardado em `art-source/rpg-v1.8/` |

As pranchas são ilustrações "estilo pixel" geradas: traço borrado, fora de grade, com halo no alfa. Um recorte direto ficou ruim (avaliação do jogador). Por isso cada peça foi **redesenhada** numa grade nativa pequena por `tools/art/v18_build.py` + `tools/art/pixelize.py`: 32 px para itens, runas e talentos, 48 px para baús.

O jogo nunca carrega as pranchas. O que elas não trazem, ou o que a revisão rejeitou, foi desenhado à mão em `tools/art/forge.py`: escudo, maça, espadão, varinha, cetro, arco curto, arco recurvo e as molduras de raridade.

## 3. Sistemas da V1.7 e onde ficam

| Sistema | Regras | Interface |
|---|---|---|
| Itens, raridades, afixos, arquétipos | `src/rpg/items.ts` | `ui/v17/screens/inventory.ts`, `heroPanel.ts`, `kit.ts` (`itemSlot`) |
| Baús, chances, pity | `src/rpg/loot.ts` | `screens/loot.ts` |
| Cubo Arcano (síntese 9 → 1) | `src/rpg/synthesis.ts` | `screens/cube.ts` |
| Runas da conta | `src/rpg/runes.ts` | `screens/runes.ts` |
| Talentos e habilidades | `src/rpg/talents.ts`, `src/rpg/skills.ts` | `screens/talents.ts` |
| Composição de atributos | `src/rpg/heroBuild.ts` | `screens/status.ts` |
| Portais e prestígio | `src/rpg/portals.ts` | `screens/portals.ts` |
| Escrita no estado | `src/rpg/controller.ts` (`RpgController`) | todas as telas |
| Save e validação | `src/save/*`, `src/rpg/validate.ts`, `src/rpg/state.ts` | — |

## 4. IDs persistentes

A lista completa está em [`V1_8_IDS.md`](V1_8_IDS.md), gerada a partir do código.

| Grupo | Quantidade | Formato do ID |
|---|---|---|
| Modelos de equipamento | 21 | `w_sword`, `o_shield`, `armor`… (`templateId` gravado em cada item) |
| Talentos | 30 por herói (90) | `warrior.juramento.p1`, `mage.<ramo>.<nó>`, `archer.<ramo>.<nó>` |
| Habilidades principais | 15 | `darion_oath_cut`, `selene_time_prison`, `nyra_shadow_step`… |
| Runas da conta | 49 + raiz | `rune.<ramo>.<n>`, `rune.root` |
| Raridades | 7 | `common` … `ancestral` |

**O que fica gravado em cada item do save:** `id`, `templateId`, `name`, `icon`, `rarity`, `itemLevel`, `seed`, `base`, `affixes`, `locked`, entre outros.

- **Ícone:** como cada item guarda `icon` (ex.: `sword_fire`), trocar a arte exige que a interface resolva o ícone pelo manifesto (`templateId` + raridade + `seed`, de forma determinística), e não pelo caminho gravado. O campo antigo continua no save, sem uso, e nenhum item fica inválido.
- **Nome:** o `name` também está gravado. Para renomear itens antigos sem mexer no `id`, o nome exibido passa a vir do mesmo gerador determinístico. Alternativa: uma migração aditiva v3 → v4 que só reescreve `name`, idempotente. A decisão fica para a Etapa B.

## 5. Assets em uso (`public/assets/ui/v17/`)

| Pasta | Arquivos | Origem | Problema encontrado |
|---|---|---|---|
| `items/` | 44 | recortes das artes da V1.7 (mockups) | Pouca variedade. **Os três arcos usam o mesmo `bow_long`**, o cetro reaproveita `staff_moon`, o orbe usa `lantern` e o espadão usa `spear_blood`. Cada raridade só troca a moldura. |
| `chests/` | 7 | arte 06 | Só o estado fechado. Não há estado aberto. |
| `runes/` | 49 ícones + emblemas | arte 02 | Ícones próprios, mas pequenos (recorte de mockup). |
| `talents/` | 30 Nyra + 3 emblemas | arte 03 | **Só a Nyra tem ícones próprios.** |
| `icons/` | atributos, marcadores do mapa | artes 01–07 | — |

**Reaproveitamento de ícones entre sistemas:** 85 ícones distintos em uso, **45 compartilhados**.

| Herói | Ícones distintos | Origem |
|---|---|---|
| Dárion | 27 | todos reaproveitados da Árvore de Runas (`runes/cmb_*`, `runes/boss_*`…) |
| Selene | 25 | também da Árvore de Runas (`runes/ess_*`, `runes/env_*`…) |
| Nyra | 30 | próprios |

Pior ainda: 4 ápices usam os **emblemas de ramo da Árvore de Runas** como ícone de talento (`warrior.retaliacao.apex` → `emblem_chefes`, `mage.arcano.apex` → `emblem_essencia`, `mage.tempo.apex` → `emblem_exploracao`, `mage.veu.apex` → `emblem_saque`).

É exatamente o problema de "genérico" apontado no pedido. As habilidades principais usam o ícone do próprio nó raiz, o que é aceitável (o nó *é* a habilidade).

## 6. Ramos da Árvore de Runas: código × direção de arte

A direção pede 6 grupos visuais. O código tem 7 ramos. Proposta de associação, sem mudar mecânica:

| Ramo no código | Grupo visual da V1.8 |
|---|---|
| `exploracao` Exploração | Exploração (bússolas, mapas, portais, marcos) |
| `saque` Saque | Economia (moedas, bolsas, baús, relíquias) |
| `combate` Combate | Combate (espadas, impactos, marcas) |
| `chefes` Chefes (dano e redução contra chefes) | Sobrevivência (escudos, corações, fortificações) |
| `essencia` Essência | Essência (cristais, runas, fragmentos) |
| `prestigio` Prestígio (travado) | Prestígio (coroas, ampulhetas, Infinito) |
| `ambiente` Ambiente (travado) | **sem grupo na direção.** Fica com os ícones atuais até haver arte própria. |

## 7. Corrosão

Existia **só como aba travada** no Cubo Arcano (`screens/cube.ts`, ícone `runes/boss_skull`). Nunca teve regra, receita, estado no save nem efeito em itens. A remoção é só visual e de texto, e não precisa de migração (ver CHANGELOG).

## 8. Slots e categorias

**Slots funcionais:** elmo, armadura, luvas, botas, amuleto, 2 brincos, 2 braceletes, 2 anéis, arma principal e arma secundária. O escudo, o grimório, o orbe e a aljava ocupam a arma secundária.

**Capa, cinto e relíquia** aparecem travados no boneco, sem efeito. Eles **não ganham função na V1.8** sem aprovação. Se a prancha trouxer arte de capas e cintos, ela fica no manifesto como `candidate`, ligada aos slots travados.

## 9. Riscos e restrições confirmados

- Sprites de combate (Dárion HD, Nyra) não dependem de nenhum asset de `ui/v17`. A troca de ícones não as afeta.
- Os ícones da interface são `<img>` no DOM. O canvas de combate e o parallax não carregam nenhum deles.
- As chances exibidas já vêm de `CHEST_TIERS`, `chestChance` e `chestRarityTable`, e batem com a tabela do pedido (50 / 30 / 14 / 4,5 / 1,2 / 0,28 / 0,02, chance-base de 30% e pity 40/150).

## 10. Infraestrutura preparada nesta etapa (sem depender das pranchas)

- **Manifesto central** `src/rpg/visual/assets.ts`, com os dados gerados em `manifest.generated.ts` por `tools/art/build_manifest.py`:
  - 217 assets da V1.7 registrados com status `legacy`, origem (prancha + retângulo), categoria e dimensões reais;
  - `kit.asset()` resolve tudo pelo manifesto, então nenhum caminho fica espalhado pelas telas.
- **Validação** `tests/visualAssets.test.ts`:
  - IDs e caminhos únicos;
  - arquivos presentes, com as dimensões que o manifesto registra;
  - nenhum arquivo servido fora do registro;
  - todas as referências de equipamentos, talentos, habilidades, runas e baús resolvidas;
  - todos os caminhos citados nas telas resolvidos;
  - Corrosão ausente do Cubo.
- **Agente de direção de arte** `.claude/agents/diretor-de-arte.md`: revisa cada lote de recortes e cada tela antes da aprovação (ver `docs/V1_8_DIRECAO_DE_ARTE.md`).
