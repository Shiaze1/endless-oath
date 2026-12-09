# GAME_BALANCE.md — Endless Oath

## 1. Princípios

Progressão longa e recompensadora; números sem crescimento descontrolado; desafios sem dificuldade aleatória injusta; todas as fórmulas centralizadas (`src/core/GameConfig.ts` e funções específicas).

## 2. Atributos iniciais (provisórios)

### Guerreiro (`src/classes/classData.ts`)

| Atributo | Valor |
| --- | --- |
| Nível | 1 |
| Vida máxima | 120 |
| Mana máxima | 30 |
| Ataque | 12 |
| Poder mágico | 0 |
| Defesa | 5 |
| Defesa mágica | 2 *(valor provisório definido na implementação)* |
| Velocidade de ataque | 1 ataque/s |
| Chance crítica | 5% |
| Dano crítico | 150% |

**Crescimento por nível (provisório, Fase 1):** Vida +14, Mana +2, Ataque +2,2, Defesa +1,2, Defesa mágica +0,5.
Motivo: sem algum ganho por nível o loop da Fase 1 travaria imediatamente. Será revisto/substituído pelos pontos de atributo da Fase 2.

## 3. Experiência

`XP(n) = round(50 × n^1,55)` — `progression/Experience.ts`. Múltiplas subidas de nível em um único ganho são resolvidas e o excedente é mantido.

## 4. Escalonamento dos inimigos (`enemies/EnemyFactory.ts`)

- Vida: `HP(f) = HP_base × 1,12^(f-1)` (arredondado)
- Ataque: `ATK(f) = ATK_base × 1,09^(f-1)`
- Defesa: `DEF(f) = DEF_base × 1,06^(f-1)` *(adicionado na implementação)*
- Ouro: `round(Ouro_base × 1,10^(f-1))`, mínimo 1
- XP: `round(XP_base × 1,08^(f-1))`, mínimo 1

Chefes terão multiplicadores próprios (Fase 5).

### Slime Verde (primeiro inimigo)

Vida 40 · Ataque 7 · Defesa 2 · 0,8 ataque/s · Crítico 3% (150%) · XP 12 · Ouro 5.

## 5. Dano (`combat/DamageCalculator.ts`)

```
bruto     = Ataque × Multiplicador da habilidade   (ataque básico = 1)
final     = bruto × 100 / (100 + Defesa)
crítico   = final × Multiplicador crítico
resultado = max(1, round(...))   — 0 se esquivado
```

Validações: valores não finitos ou negativos são tratados como 0; chances limitadas a [0, 75%]; multiplicador crítico ≥ 1. Esquiva é testada antes do crítico.

## 6. Masmorra

- 5 inimigos por andar (`GameConfig.dungeon.enemiesPerFloor`).
- Vida e mana restauradas ao concluir um andar (`healOnFloorClear`).
- Morte: retorna ao início do andar atual (último alcançado), contagem de inimigos zerada; ouro, XP, nível preservados; vida restaurada.
- Fases: surgimento 0,8 s · pós-vitória 0,6 s · derrota 2,5 s.

## 7. Economia

Ouro concedido por inimigo derrotado (§4). Sem gastos na Fase 1. Custos de melhorias (Fase 2) crescerão por nível sem gerar valores negativos, infinitos ou impossíveis.

## 8. Equipamentos e baús (V1.7)

Substitui a tabela inicial da Fase 3. Fonte: `src/rpg/loot.ts`. Decisões em [V1_7_DECISOES.md](V1_7_DECISOES.md).

- **Chance de baú por andar concluído:** 30% + 5 p.p. por andar sem baú, multiplicada pelos bônus relativos (runas de Saque, dificuldade), até o limite de `CAPS.chestChance`.
- **Raridade do baú:** pesos 50 / 30 / 14 / 4,5 / 1,2 / 0,28 / 0,02 (Comum → Ancestral), só entre as faixas liberadas pelo andar. Ao liberar uma faixa, a raridade passa a ter chance; o baú não fica garantido.

| Raridade | Libera no andar | Itens por baú | Raridade mínima dos itens |
|---|---|---|---|
| Comum | 1 | 1 | Comum |
| Incomum | 11 | 1–2 | Comum |
| Raro | 26 | 2–3 | Incomum |
| Épico | 51 | 3–4 | Raro |
| Lendário | 76 | 4–5 | Épico |
| Mítico | 101 | 5–6 | Lendário |
| Ancestral | 126 | 6–8 | Mítico |

- **Pity:** Épico ou melhor após 40 baús elegíveis sem um; Lendário ou melhor após 150.
- **Chefe:** a primeira vitória em cada andar de chefe, por dificuldade, dá um baú bônus.
- **Cubo Arcano:** 9 itens da mesma raridade (abaixo de Ancestral), com diferença de nível ≤ 10, viram 1 item da raridade seguinte no nível médio. Custo: `3 × 2^tier` de essência mais ouro. A desmontagem rende `2^tier` de essência.
- **Nível máximo:** 101. Pontos de talento: 60 por herói. Pontos de runa: 1 a cada 7 recordes + 3 por marco de bioma.

## 9. Simulação de referência (Fase 1, semente 1, velocidade 1x)

| Tempo | Andar | Nível | Ouro | Mortes |
| --- | --- | --- | --- | --- |
| 1 min | 3 | 2 | 73 | 0 |
| 5 min | 7 | 4 | 389 | 5 |
| 10 min | 9 | 6 | 841 | 14 |
| 30 min | 12 | 9 | 2.978 | 52 |
| 60 min | 15 | 13 | 6.713 | 116 |

Leitura: há uma "parede suave" a partir do andar ~7, esperada sem melhorias. O ouro acumulado servirá às melhorias da Fase 2, que devem quebrar essa parede.

## 10. Pontos de atributo (Fase 2, provisório)

- **3 pontos por nível ganho** (`GameConfig.progression.attributePointsPerLevel`). O crescimento automático por nível **continua igual**; os pontos são um modificador separado.
- Fórmula: atributos finais = base da classe + crescimento × (nível − 1) + Σ pontos × valor por ponto. O valor por ponto fica em `src/progression/Attributes.ts`.

| Atributo | Por ponto | Atributo | Por ponto |
|---|---|---|---|
| Vida máxima | +6 | Defesa mágica | +0,6 |
| Mana máxima | +3 | Vel. de ataque | +0,01/s |
| Ataque físico | +1 | Chance crítica | +0,2% |
| Poder mágico | +1 | Dano crítico | +1% |
| Defesa física | +0,6 | Esquiva | +0,2% |

- Crítico e esquiva continuam limitados a 75% pelo cálculo de dano.
- A distribuição é inteira, não negativa e atômica. O ganho de vida/mana máxima é somado à vida/mana atual, como na subida de nível. Não há redistribuição nem reset pago.
- Migração do estado v1 para o v2: os pontos dos níveis já alcançados (3 × (nível − 1)) entram como pontos livres. Os atributos não são recalculados nem reduzidos, e nenhum ganho é aplicado duas vezes.

**Comparação** (fórmula anterior = "nenhum"; sementes 1–3, 1×; maior andar alcançado):

| Investimento automático | 1 h | 8 h | Nível em 8 h |
|---|---|---|---|
| nenhum (= Fase 1) | 15 | 23 | 35 |
| tudo em ataque | 18–19 | 29 | 45 |
| tudo em vida | 17 | 26 | 34 |
| misto (1 atq, 1 vida, resto defesa) | 18 | 28 | 38 |

Ganho de 13–26% no recorde em 8 h, sem alterar a curva base. Valores a revisar com equipamentos (Fase 3).

## 11. Progressão offline (Fase 2, básica)

- Mesmo motor determinístico, a **1×** (a velocidade escolhida não vale offline), com **limite de 8 h**. Ausências menores que 60 s são ignoradas; relógio voltando no tempo = 0.
- Roda em lotes de 6000 passos (≈ 5 min simulados) sem travar a página; 8 h = 576 000 passos, ~0,1 s em teste.
- Calculado uma vez: o resultado é salvo logo em seguida e o resumo (inimigos, ouro, XP, níveis, pontos, recorde, derrotas) aparece uma única vez.
- Bônus, relatório avançado e limites maiores ficam para a Fase 6. A fórmula de prestígio só será definida depois de conhecer a economia real.

## 12. Regras de teste de balanceamento

1. Registrar a fórmula anterior. 2. Registrar a nova. 3. Simular cenários. 4. Testar níveis baixos. 5. Intermediários. 6. Altos. 7. Impacto nas classes. 8. Impacto nos equipamentos. 9. Atualizar este documento.
