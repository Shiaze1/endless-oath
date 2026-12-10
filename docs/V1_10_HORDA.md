# V1.10 — Horda de inimigos ("Enxame com ritmo")

Decisões do jogador:
- formato **Enxame com ritmo**, o mais bem avaliado na simulação da V1.7 (§4 de `V1_7_AUDITORIA.md`);
- arte desenhada por mim em pixel art;
- primeira leva com **Lacaio, Bruto, Blindado e Ágil**.

## Regras

- **Ondas.** Cada andar tem 4 ondas de 3 inimigos, a cada 8 s × ritmo, e um **líder** sozinho aos 32 s × ritmo.
  - Se o campo esvaziar antes, a próxima onda chega na hora.
  - O plano é fixo por andar, determinístico pelo número do andar. Não usa o RNG do combate.
- **Chefe.** Nos múltiplos de 10, o líder é o chefe: vida ×4, ataque ×1,35, recompensa ×3. Ele é desenhado 1,5× maior.
- **Alvo.** O herói bate no inimigo da frente. Quando ele cai, o próximo da fila vira o alvo.
  - Lentidão, marca, sangramento e atordoamento recomeçam no alvo novo, como antes na troca de inimigo.
- **Todos atacam.** Todo inimigo em campo ataca o herói.
  - Cada inimigo extra tira 15% do ataque de todos, com mínimo de 40%, porque atacantes simultâneos multiplicam o dano (V1.7 §4).
- **Tempo do andar.** 60 s × ritmo, com +50% no andar do chefe. O ritmo vale ×1 até o andar 25, ×2 no 100, ×4 no 300 e ×7 no 600, interpolado.
  - **Estourar o tempo recomeça o andar:** sem morte, sem baú, sem outra penalidade, e o herói volta com a vida cheia.
  - O offline segue a mesma regra, porque roda o motor de verdade.
- **Abates.** O andar termina quando a última onda cai. A meta de abates é 13. O baú continua sendo por andar concluído.
- **Recompensa.** Cada abate vale a recompensa do slime do andar × a fração de vida do inimigo (Larva 0,4, Macaco 1,6).
  - XP e ouro por ponto de vida derrubado são os mesmos do formato antigo, então o ganho por hora não cai porque o andar ficou mais longo.
- **Habilidades em área.** Chuva de Sombras e Colapso Astral acertam o alvo e mais 60% em cada outro inimigo em campo, com defesa e esquiva próprias.
- **Saves antigos.** Um save com um inimigo só recomeça o andar atual já com ondas. Saves no meio da horda continuam na mesma onda.
- **Troca de herói e portal.** O andar recomeça.

## Inimigos da Amazônia

Os números são multiplicadores sobre o Slime Verde (HP 40 / ATK 7 / DEF 2).

| Inimigo | Papel | HP / ATK / DEF | Detalhe | A partir do andar |
|---|---|---|---|---|
| Larva-de-Cipó | lacaio | 0,4 / 0,45 / 0,5 | vem em grupo | 1 |
| Sapo-Flecha Corrompido | ágil | 0,6 / 0,9 / 0,5 | esquiva 25%, 1,4 ataque/s | 6 |
| Besouro-Couraça | blindado | 0,9 / 0,8 / 3,0 | defesa alta; magia passa pela defesa mágica baixa | 11 |
| Macaco-Uivador Sombrio | bruto | 1,6 / 1,3 / 1,0 | 0,6 ataque/s, golpes fortes | 16 |
| Slime Verde | comum | 1 / 1 / 1 | líder dos andares 1–10 | 1 |

- **Composição.** Em cada onda, um lugar pode virar Sapo (40%, andar 6+) e outro pode virar Besouro (25%, andar 11+).
- **Líder:** Slime até o 10; Besouro do 11 ao 15; do 16 em diante, Macaco ou Besouro.
- **Arte:** sprites originais em pixel art no mesmo estilo e escala do Slime (grade desenhada à mão, exibida a 2×), virados para o herói.
  - Ficam em `src/rendering/sprites.ts`.
  - Folha em `docs/screenshots/v1_10/inimigos_amazonia.webp`.
  - São **candidatos** à revisão visual.

## Simulação com o motor real

Rodar com:

```bash
npm run sim:horde
```

Fonte: `tools/sim/horde.ts`. Condições: nível recomendado do andar, talentos gastos no limite e equipamento completo no nível do herói.

|---|---|---|---|---|---|---|---|
| 1 | 1 | 13 | 60 s | 100% · 21 s · 46% | 100% · 13 s · 86% | 100% · 12 s · 93% | 100% · 11 s · 97% |
| 5 | 3 | 13 | 60 s | 100% · 22 s · 36% | 100% · 13 s · 85% | 100% · 11 s · 93% | 100% · 11 s · 96% |
| 10 | 6 | 13 | 90 s | 0% · — s · —% · ☠6 | 100% · 21 s · 45% | 100% · 18 s · 73% | 100% · 16 s · 84% |
| 15 | 8 | 13 | 60 s | 83% · 24 s · 18% · ☠1 | 100% · 16 s · 66% | 100% · 15 s · 83% | 100% · 14 s · 88% |
| 20 | 10 | 13 | 90 s | 0% · — s · —% · ☠6 | 100% · 29 s · 28% | 100% · 23 s · 67% | 100% · 21 s · 83% |
| 25 | 12 | 13 | 60 s | 0% · — s · —% · ☠6 | 100% · 23 s · 63% | 100% · 16 s · 86% | 100% · 15 s · 93% |
| 30 | 14 | 13 | 102 s | 0% · — s · —% · ☠6 | 100% · 33 s · 34% | 100% · 20 s · 82% | 100% · 17 s · 92% |
| 40 | 17 | 13 | 121 s | 0% · — s · —% · ☠6 | 100% · 28 s · 55% | 100% · 23 s · 86% | 100% · 17 s · 95% |
| 50 | 20 | 13 | 135 s | 0% · — s · —% · ☠6 | 100% · 33 s · 29% | 100% · 28 s · 74% | 100% · 25 s · 86% |
| 75 | 25 | 13 | 108 s | 0% · — s · —% · ☠6 | 100% · 29 s · 45% | 100% · 23 s · 81% | 100% · 22 s · 91% |
| 100 | 31 | 13 | 180 s | 0% · — s · —% · ☠6 | 100% · 38 s · 26% | 100% · 31 s · 80% | 100% · 27 s · 92% |
| 150 | 41 | 13 | 246 s | 0% · — s · —% · ☠6 | 100% · 49 s · 29% | 100% · 39 s · 84% | 100% · 32 s · 96% |
| 200 | 50 | 13 | 294 s | 0% · — s · —% · ☠6 | 100% · 50 s · 26% | 100% · 40 s · 85% | 100% · 36 s · 95% |
| 300 | 65 | 13 | 360 s | 0% · — s · —% · ☠6 | 100% · 74 s · 21% | 100% · 56 s · 90% | 100% · 46 s · 97% |

## archer
| Andar | Nível | Inimigos | Tempo limite | sem itens | comum | raro | épico |
|---|---|---|---|---|---|---|---|
| 1 | 1 | 13 | 60 s | 100% · 19 s · 40% | 100% · 13 s · 84% | 100% · 11 s · 96% | 100% · 10 s · 98% |
| 5 | 3 | 13 | 60 s | 100% · 20 s · 33% | 100% · 13 s · 82% | 100% · 11 s · 96% | 100% · 11 s · 97% |
| 10 | 6 | 13 | 90 s | 0% · — s · —% · ☠6 | 100% · 16 s · 61% | 100% · 14 s · 84% | 100% · 13 s · 91% |
| 15 | 8 | 13 | 60 s | 50% · 22 s · 13% · ☠3 | 100% · 15 s · 76% | 100% · 13 s · 90% | 100% · 12 s · 95% |
| 20 | 10 | 13 | 90 s | 0% · — s · —% · ☠6 | 100% · 24 s · 34% | 100% · 18 s · 79% | 100% · 16 s · 91% |
| 25 | 12 | 13 | 60 s | 17% · 26 s · 1% · ☠5 | 100% · 16 s · 69% | 100% · 14 s · 91% | 100% · 13 s · 95% |
| 30 | 14 | 13 | 102 s | 0% · — s · —% · ☠6 | 100% · 22 s · 47% | 100% · 17 s · 88% | 100% · 15 s · 93% |
| 40 | 17 | 13 | 121 s | 0% · — s · —% · ☠6 | 100% · 19 s · 66% | 100% · 16 s · 93% | 100% · 13 s · 97% |
| 50 | 20 | 13 | 135 s | 0% · — s · —% · ☠6 | 100% · 24 s · 42% | 100% · 20 s · 82% | 100% · 18 s · 92% |
| 75 | 25 | 13 | 108 s | 0% · — s · —% · ☠6 | 100% · 24 s · 57% | 100% · 20 s · 88% | 100% · 16 s · 94% |
| 100 | 31 | 13 | 180 s | 0% · — s · —% · ☠6 | 100% · 29 s · 33% | 100% · 24 s · 83% | 100% · 22 s · 94% |
| 150 | 41 | 13 | 246 s | 0% · — s · —% · ☠6 | 100% · 34 s · 30% | 100% · 27 s · 85% | 100% · 23 s · 95% |
| 200 | 50 | 13 | 294 s | 0% · — s · —% · ☠6 | 100% · 37 s · 29% | 100% · 27 s · 87% | 100% · 24 s · 94% |
| 300 | 65 | 13 | 360 s | 0% · — s · —% · ☠6 | 100% · 48 s · 29% | 100% · 37 s · 89% | 100% · 33 s · 96% |

## mage
| Andar | Nível | Inimigos | Tempo limite | sem itens | comum | raro | épico |
|---|---|---|---|---|---|---|---|
| 1 | 1 | 13 | 60 s | 100% · 21 s · 25% | 100% · 16 s · 73% | 100% · 14 s · 85% | 100% · 14 s · 92% |
| 5 | 3 | 13 | 60 s | 100% · 22 s · 14% | 100% · 16 s · 68% | 100% · 14 s · 84% | 100% · 14 s · 91% |
| 10 | 6 | 13 | 90 s | 0% · — s · —% · ☠6 | 100% · 21 s · 36% | 100% · 18 s · 69% | 100% · 17 s · 79% |
| 15 | 8 | 13 | 60 s | 0% · — s · —% · ☠6 | 100% · 19 s · 54% | 100% · 16 s · 81% | 100% · 16 s · 89% |
| 20 | 10 | 13 | 90 s | 0% · — s · —% · ☠6 | 100% · 25 s · 18% | 100% · 21 s · 69% | 100% · 19 s · 83% |
| 25 | 12 | 13 | 60 s | 0% · — s · —% · ☠6 | 100% · 19 s · 53% | 100% · 18 s · 82% | 100% · 16 s · 91% |
| 30 | 14 | 13 | 102 s | 0% · — s · —% · ☠6 | 100% · 24 s · 36% | 100% · 20 s · 75% | 100% · 18 s · 89% |
| 40 | 17 | 13 | 121 s | 0% · — s · —% · ☠6 | 100% · 22 s · 48% | 100% · 18 s · 85% | 100% · 16 s · 95% |
| 50 | 20 | 13 | 135 s | 0% · — s · —% · ☠6 | 67% · 29 s · 16% · ☠2 | 100% · 24 s · 66% | 100% · 20 s · 87% |
| 75 | 25 | 13 | 108 s | 0% · — s · —% · ☠6 | 100% · 24 s · 37% | 100% · 19 s · 78% | 100% · 19 s · 85% |
| 100 | 31 | 13 | 180 s | 0% · — s · —% · ☠6 | 100% · 33 s · 14% | 100% · 24 s · 71% | 100% · 21 s · 89% |
| 150 | 41 | 13 | 246 s | 0% · — s · —% · ☠6 | 100% · 35 s · 25% | 100% · 27 s · 79% | 100% · 23 s · 93% |
| 200 | 50 | 13 | 294 s | 0% · — s · —% · ☠6 | 100% · 36 s · 20% | 100% · 31 s · 75% | 100% · 24 s · 91% |
| 300 | 65 | 13 | 360 s | 0% · — s · —% · ☠6 | 100% · 42 s · 24% | 100% · 32 s · 87% | 100% · 27 s · 95% |

**Leitura:**
- Com equipamento comum, a vida chega a 14–30% nos andares de chefe e nos mais duros, então há perigo real. Raro e épico ficam confortáveis.
- O tempo nunca estoura com equipamento; ele só segura um herói fraco demais.
- Sem itens, o herói não passa do andar 10, como antes. Não houve mudança na curva dos inimigos.

## Pendente / próximos passos

- Curandeiro, Totem, Explosivo, Divisor, elites com afixo e chefes próprios (Jiboia, Onça) com fases: não estavam na primeira leva.
- Arte das outras regiões, que reaproveita os mesmos papéis com temas novos.
