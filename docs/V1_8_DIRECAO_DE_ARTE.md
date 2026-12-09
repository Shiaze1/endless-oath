# V1.8 — Direção de arte dos sistemas RPG

Referência do agente **diretor-de-arte** (`.claude/agents/diretor-de-arte.md`) e de quem prepara os recortes. Resume o pedido da V1.8 e o liga aos dados reais do jogo.

## 1. Fluxo de aprovação

1. **Recorte.** Cada prancha ganha um spec em `tools/specs/ui_v18_*.json`, com retângulo por asset, modo de fundo, `status: "candidate"` e metadados (`category`, `characterId`, `rarity`, `family`, `variant`).
2. **Exportação.** Os recortes saem em PNG RGBA para `public/assets/rpg/...`. A prancha completa fica em `art-source/rpg-v1.8/`, que o jogo não carrega. A versão em resolução original também é guardada.
3. **Manifesto.** `python3 -I tools/art/build_manifest.py` atualiza `src/rpg/visual/manifest.generated.ts`, e `npx vitest run tests/visualAssets.test.ts` valida o resultado.
4. **Revisão.** O diretor de arte roda `tools/art/review_sheet.py` sobre o lote, abre a folha e a prancha e dá o veredito por asset.
5. **Aplicação.**
   - Só asset `approved` substitui um `legacy` nas telas.
   - `rejected` fica registrado, com motivo, e não é usado.
   - Asset ausente vira **pendente de arte**, na lista de faltantes. Nunca é trocado por um substituto genérico.
6. **Prova na tela.** Captura real da tela (desktop e celular) e revisão do diretor de arte antes do commit final.

## 2. Regras técnicas

| Regra | Detalhe |
|---|---|
| Pixel-perfect | `image-rendering: pixelated` nos ícones, escala inteira sempre que possível e `imageSmoothingEnabled = false` no canvas. |
| Fundo | Remover só o fundo conectado à borda (*flood fill* / cor-chave). **Nunca** apagar preto globalmente: contornos e sombras pertencem ao objeto. |
| Área de exportação | Equipamentos, acessórios, talentos e runas: 64×64. Armas: 64 ou 96. Materiais: 48. Baús: 96, e até 256 em destaque. O objeto é centralizado sem deformar; a margem transparente é padronizada por lote. |
| Interpolação | Proibido inventar detalhe por *upscale*. Se a resolução da prancha não basta, exporta-se no tamanho nativo e a interface escala por inteiro. |
| Texto | Nenhum texto pintado no ícone. Nomes e números são HTML. |
| Moldura | A moldura de raridade é um componente separado (`itemSlot`) e não pode cobrir detalhes do objeto. |
| IDs | Os IDs de item, talento, habilidade e runa não mudam. A arte nova entra pelo manifesto. |

## 3. Heróis

| Herói | Classe | Paleta | Motivos | Proibido |
|---|---|---|---|---|
| Dárion | Guerreiro (Cavaleiro) | dourado, bronze, carmesim, aço | espadas, escudos, fortificações, juramentos, impactos, estandartes | — |
| Selene | Maga, **personagem feminina** | violeta, azul-noturno, ciano, prata | grimórios, runas, cristais, distorção temporal, fendas, constelações | representação masculina |
| Nyra | Arqueira, Ceifadora das Sombras | carmesim, magenta, violeta escuro, preto | flechas, arcos, marcas, sombras, evasão, precisão | foice, espada |

As sprites de combate (Dárion HD e Nyra) **não mudam** com o equipamento.

## 4. Arquétipos de arma

Cada arquétipo tem silhueta própria.

| Dárion | Selene | Nyra |
|---|---|---|
| Espada e escudo | Cajado | Arco longo |
| Espadão | Varinha e grimório | Arco curto |
| Maça e escudo | Cetro e orbe | Arco recurvo, com aljava e flechas na arma secundária |

**Hoje:** os três arcos usam o mesmo `bow_long`, o cetro usa `staff_moon`, o orbe usa `lantern` e o espadão usa `spear_blood`. Todos precisam de arte própria.

## 5. Raridades: forma antes da cor

| Raridade | Identidade (deve aparecer na forma e no material) |
|---|---|
| Comum | ferro simples, madeira, couro; funcional, poucos ornamentos |
| Incomum | material reforçado, pequenos ornamentos |
| Raro | aço refinado, cristais, elementos regionais |
| Épico | silhueta elaborada, runas, energia discreta |
| Lendário | peça histórica, ornamentos dourados, identidade individual |
| Mítico | formas sobrenaturais, materiais impossíveis, Véu e Ruptura |
| Ancestral | relíquia anterior à Ruptura, formato exclusivo, artefato único |

Teste: em escala de cinza, as sete ainda se distinguem. As cores dos indicadores seguem `RARITIES` (`src/rpg/items.ts`), não a prancha.

## 6. Baús

Cada raridade tem estado **fechado** e **aberto**. As identidades:

| Baú | Identidade |
|---|---|
| Comum | madeira com ferro |
| Incomum | madeira verde com bronze |
| Raro | aço azulado com cristal |
| Épico | runas arcanas, energia violeta |
| Lendário | ouro, tecido carmesim, símbolos históricos |
| Mítico | material abissal, energia sobrenatural |
| Ancestral | relicário monumental |

A transição entre os estados pode ser procedural (brilho, partículas, *crossfade*). Ela não é apresentada como animação quadro a quadro. As chances vêm de `src/rpg/loot.ts`.

## 7. Runas da conta

A árvore pertence à **conta** e é permanente. O código tem 7 ramos; os 6 grupos visuais da direção ficam assim:

| Ramo no código | Grupo visual |
|---|---|
| Exploração | Exploração: bússolas, mapas, portais, marcos |
| Saque | Economia: moedas, bolsas, baús, relíquias |
| Combate | Combate: espadas, impactos, marcas |
| Chefes | Sobrevivência: escudos, corações, fortificações |
| Essência | Essência: cristais, runas, fragmentos |
| Prestígio | Prestígio: coroas, ampulhetas, Infinito |
| Ambiente | sem grupo; fica com os ícones atuais até ganhar arte própria |

Estados visuais dos nós:
- bloqueado;
- disponível;
- parcial;
- completo;
- selecionado;
- requisito não atendido;
- custo insuficiente.

Os ícones precisam continuar legíveis com o zoom afastado (55%).

## 8. Famílias de equipamento

Famílias só de nome e arte. **Não dão bônus de conjunto.**

| Família | Identidade sugerida | Faixa |
|---|---|---|
| Errante | couro gasto, ferro simples | Comum |
| Ferro do Juramento | aço com o selo do juramento | Incomum / Raro |
| Guardião das Raízes | madeira viva, bronze, folhas (Amazônia) | Raro |
| Vigília das Ruínas | pedra, aço antigo, ruínas | Raro / Épico |
| Cristal do Véu | cristal violeta-ciano, prata | Épico |
| Relíquias Abissais | metal negro, energia abissal | Mítico |
| Ordem Carmesim | aço, ouro e tecido carmesim | Lendário |
| Legado do Infinito | artefatos anteriores à Ruptura | Ancestral |

**Colunas da prancha de equipamentos (V1.8, `TOP_FAMILY` em `tools/art/v18_build.py`):**

| Coluna | Família | Raridade |
|---|---|---|
| 1 | errante | Comum |
| 2 | ferro_juramento | Incomum |
| 3 | vigilia_ruinas | Raro |
| 4 | guarda_dourada | Raro |
| 5 | ordem_carmesim | Lendário |
| 6 | reliquias_abissais | Mítico |
| 7 | cristal_veu | Épico |
| 8 | lua_abissal | Mítico |
| 9 | cristal_gelido | Épico |
| 10 | legado_infinito | Ancestral |

- A coluna 4 era "Guardião das Raízes", mas a prancha mostra ouro e capa vermelha, sem madeira: foi renomeada.
- "Guardião das Raízes" segue sem arte. Está na lista de faltantes.

**Nomes:** separar nome, raridade, nível, afixos e descrição narrativa. Evitar nomes longos ou combinações sem sentido.

## 9. O que reprovar

As listas completas estão no agente. Resumo:
- ícone minimalista ou emoji;
- recolor apresentado como item novo;
- arquétipo trocado (maça como espada, por exemplo);
- Nyra com foice;
- halo de fundo;
- contorno apagado;
- borrão;
- texto pintado;
- probabilidade ilustrativa;
- o mesmo símbolo repetido em nós diferentes para preencher a árvore.

## 10. Primeira revisão (V1.8, agente diretor-de-arte)

Veredito: **aprovado com ajustes**.

- **Candidatos aprovados para a tela:** equipamento, baús, runas e talentos.
- **Rejeitados e já resolvidos.** As armas derivadas da prancha eram a mesma silhueta reduzida ou esticada:
  - espadão, varinha, cetro, arco curto e recurvo foram redesenhados à mão em `forge.py`, com silhueta própria;
  - os grimórios 10–18 (duplicatas) saíram;
  - boots_10, a runa `montanha` e os talentos `atomo` e `setas` ficam como `rejected` no manifesto.
- **Ajustes pendentes:** estão em `docs/V1_8_ICONES_FALTANTES.md`.
- **Molduras de raridade** (`rpg/frames/rarity_*`): componente independente do ícone. Cada raridade tem uma forma de canto própria (lisa, pontos, colchetes, losangos, coroa, espinhos, asas), para a raridade não depender só de cor.
