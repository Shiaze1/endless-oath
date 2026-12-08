# GAME_BALANCE.md — Endless Dungeon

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

## 8. Equipamentos — chances de raridade (iniciais, Fase 3)

Comum 65% · Incomum 22% · Raro 9% · Épico 3% · Lendário 0,8% · Mítico 0,18% · Ancestral 0,02% (total 100%).

## 9. Simulação de referência (Fase 1, semente 1, velocidade 1x)

| Tempo | Andar | Nível | Ouro | Mortes |
| --- | --- | --- | --- | --- |
| 1 min | 3 | 2 | 73 | 0 |
| 5 min | 7 | 4 | 389 | 5 |
| 10 min | 9 | 6 | 841 | 14 |
| 30 min | 12 | 9 | 2.978 | 52 |
| 60 min | 15 | 13 | 6.713 | 116 |

Leitura: há uma "parede suave" a partir do andar ~7, esperada sem melhorias. O ouro acumulado servirá às melhorias da Fase 2, que devem quebrar essa parede.

## 10. Progressão offline / Prestígio

Regras de limite e relatório na Fase 6. Fórmula de prestígio somente após conhecer a economia real.

## 11. Regras de teste de balanceamento

1. Registrar a fórmula anterior. 2. Registrar a nova. 3. Simular cenários. 4. Testar níveis baixos. 5. Intermediários. 6. Altos. 7. Impacto nas classes. 8. Impacto nos equipamentos. 9. Atualizar este documento.
