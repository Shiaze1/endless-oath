# V1.7 — Decisões adotadas

As perguntas da seção 6 de [`V1_7_AUDITORIA.md`](V1_7_AUDITORIA.md) ficaram por conta do desenvolvimento ("você pode tomar as decisões, o jogo ainda não foi pro ar"). Este documento registra o que foi escolhido, onde está no código e como mudar. Os números das artes de referência são só ilustrativos. Os valores valem pelas fórmulas abaixo.

## Decisões

| # | Tema | Decisão | Onde está |
|---|---|---|---|
| 1 | Curva de inimigos | Curva ajustada a partir do andar 11: expoentes HP 1,30 · ATK 0,85 · DEF 0,90 sobre as bases 1,12 / 1,09 / 1,06. | `src/rpg/balance.ts` (`ENEMY_EXPONENTS`) |
| 2 | XP do 10 para o 11 | Rampa linear do valor do andar 10 até a âncora do andar 20. A partir do 21, a XP fica ancorada ao nível recomendado R(f) (50 abates por janela de 10 andares). | `xpPerKill` em `balance.ts` |
| 3 | Fórmulas truncadas | Leitura confirmada: XP até o 10 = `12 × 1,08^(f−1)`; ouro = `base × 1,10^min(f−1, 9) × max(1, x^1,35)`; essência do Cubo = `3 × 2^tier`; nível máximo **101** (`LEVEL_CAP`). | `balance.ts`, `synthesis.ts` |
| 4 | Moeda | Uma moeda só: **Essência Arcana**. A desmontagem rende `2^tier`, e a síntese custa `3 × 2^tier` mais ouro. O ciclo desmontar → sintetizar não dá lucro. | `items.ts`, `synthesis.ts` |
| 5 | Pontos de atributo | Continuam (3 por nível), somados a talentos e runas. | `GameConfig.progression.attributePointsPerLevel` |
| 6 | Pity de raridade | Épico ou melhor garantido após **40** baús elegíveis sem um; Lendário ou melhor após **150**. O pity só vale quando a faixa do andar já libera essa raridade. | `PITY_EPIC`, `PITY_LEGENDARY` em `loot.ts` |
| 7 | Runas | 1 ponto a cada **7** recordes de andar (até o 600) + 3 por marco de bioma (50, 120, 200, 300, 450, 600). Os ramos Prestígio e Ambiente ficam travados. A árvore é da **conta** e permanente: não existe "Resetar Temporada". Redistribuir custa ouro a partir do andar 25. | `runes.ts` |
| 8 | Talentos | 60 pontos por herói: `floor((L−1)/2)` por nível + 2 em cada marco (20, 40, 60, 80, 100). Cada herói tem a própria árvore. | `talentPointsForLevel` em `talents.ts` |
| 9 | Prestígio P2 e P4 | Interpolados: Pesadelo (P2) HP ×2,35 / ATK ×1,43 / recompensa ×1,58; Infernal (P4) HP ×4 / ATK ×1,8 / recompensa ×2,1. O bônus permanente é +2% de Ataque, Vida e Defesa por prestígio, com retorno decrescente depois do 10. O primeiro prestígio abre no andar 600. | `DIFFICULTIES`, `prestigeStatBonus` em `portals.ts` |
| 10 | Assassino | A prévia sai da tela de classes. Os três heróis da V1.7 são Dárion (Guerreiro), Selene (Maga) e Nyra (Arqueira). | `classData.ts` |
| 11 | Ondas de inimigos | Adiadas. Existem só no simulador (`tools/sim`) e entram atrás de *feature flag* numa etapa futura. O andar continua com 5 inimigos (o 5º é o chefe nos andares múltiplos de 10). | `tools/sim/balance.ts` |
| 12 | Saves existentes | Sem compensação. A migração v2 → v3 mantém nível, XP e recorde, e é idempotente: rodar de novo não muda nada. A nova curva vale dali em diante. | `src/save/`, `rpg/state.ts` |

## Regras da direção de arte respeitadas nas telas

- **Baús:** sete raridades (Comum → Ancestral). Cada faixa de andar só **libera a chance** de uma raridade: baús raros continuam raros depois de liberados (aviso "IMPORTANTE" na Câmara do Saque e no mapa).
- **Armas:** três arquétipos por classe. A arma muda atributos e efeitos; o sprite de batalha não muda.
- **Heróis:** Dárion, Selene (maga) e Nyra (arqueira de cabelo prateado) preservados. A Selene ainda não tem arte aprovada e aparece com a silhueta "arte pendente", em vez do retrato ilustrativo do mockup.
- **Portais:** seguem os 7 atos/biomas. Só a Floresta Amazônica tem mapa pintado; os outros atos mostram o aviso "Mapa em produção", mas os andares já podem ser jogados.
- **Painéis sem sistema no jogo:** "Resistências" e "Bônus Situacionais" (Status do Herói) descrevem mecânicas que não existem. Os lugares deles mostram **Origem dos Atributos** e **Arma e Habilidades**, com dados reais, em vez de números inventados.
- **Espaços travados:** Capa, Cinto e Relíquia aparecem com cadeado e não têm efeito nesta versão.
