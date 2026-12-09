# V1.7 — Etapa A: auditoria, simulação e decisões pendentes

> Documento de análise. **Nada no jogo mudou.** As fórmulas candidatas existem só no simulador (`tools/sim/balance.ts`, `npm run sim`), e os números completos estão em [`V1_7_SIMULACAO.md`](V1_7_SIMULACAO.md). A produção (etapas B–H) espera a aprovação das decisões da seção 6.

## 1. Base registrada

| Item | Valor |
|---|---|
| Repositório / branch | `Shiaze1/endless-oath`, `claude/v1-6-fechamento` |
| Commit auditado | `619ae7d` (contas, sincronização e painel do administrador) |
| Versão do jogo | 0.4.0 |
| Esquema do save | `SAVE_SCHEMA_VERSION = 1` (envelope `ed.save`, com backup) |
| Testes | 117 passando (Vitest); `tsc` estrito do cliente e do servidor limpo |
| Build | `npm run build` aprovado (jogo + `/admin`) |
| Base citada na especificação | `50f7ff5` existe no repositório antigo `QUIOSQUE`, não neste. O jogo foi transferido depois. |

**Entrou depois da base `50f7ff5`:**
- V1.6: HUD universal, save versionado, atributos, progresso offline de 8 h e patentes;
- camada 03b da Amazônia;
- Dárion HD e Nyra como pranchas candidatas;
- tiros e golpes saindo dos personagens, com todas as animações;
- contas de jogador, sincronização do save e painel `/admin` (Worker com Durable Object SQLite).

Todos esses sistemas ficam preservados.

## 2. O que o código tem hoje, comparado ao que a especificação supõe

| Tema | No código | Consequência para a V1.7 |
|---|---|---|
| Classes | Só `warrior` jogável. `mage`, `archer` e `assassin` são prévias bloqueadas. | Dárion = `warrior`, Selene = `mage`, Nyra = `archer` (a Nyra já usa a prancha `hero.archer.ceifadora` em prévia). O `assassin` não aparece na V1.7: **decidir se fica como prévia**. |
| Inimigos | Um só: Slime Verde (HP 40 / ATK 7 / DEF 2 / 0,8 ataque/s). Sem elite e sem chefe. | Chefe e elite são novos. A Amazônia precisa de mais inimigos (ideias na seção 5). |
| Equipamento | Só a tabela de raridades (`src/equipment/rarities.ts`), com as mesmas 7 cores e os mesmos pesos 65/22/9/3/0,8/0,18/0,02. | Todo o sistema de itens é novo. |
| Habilidades | Mana existe nos atributos, mas nada a consome. | Habilidades e talentos são novos. |
| Pontos | 3 pontos de atributo por nível. | A especificação não fala deles. **Decidir se continuam** junto com talentos e runas (ver seção 6). |
| Offline | 8 h, 1×, em lotes, relógio para trás não dá prêmio. | Já está como a especificação pede. |
| Morte | O herói revive no mesmo andar, com ouro, XP e nível mantidos. | A simulação mostra que esse "farm por morte" mascara as paredes (seção 3.1). |
| Servidor | Aceita qualquer save válido enviado pelo cliente. | Não serve para ranking competitivo. A especificação já proíbe ranking só com dados do cliente. |
| Regiões | 7 regiões com os mesmos intervalos da especificação. Só a Amazônia (1–50) está pronta. | Portais e marcos de bioma podem usar `worldMap.ts` como está. |

## 3. Resultados da simulação (motor real, sem Canvas)

### 3.1 O jogo atual já trava no andar ~34

Motor real, 20 seeds, 24 h simuladas, pontos distribuídos igualmente entre vida, ataque e defesa:

- andar 20 em 1,5 h; andar 25 em 4,2 h; andar 30 em 11,3 h;
- **nenhuma seed passa do andar 34 em 24 h**: nível P50 67 e **2.353 mortes**.

O herói chega ao nível 46 no andar 30, contra R(30) = 14. Ele só avança porque morre e repete, ganhando XP dos abates antes de cada morte. Esse é o problema que a V1.7 quer resolver, e ele já está no ar hoje.

### 3.2 A curva proposta (1,55 / 1,15 / 0,90) ainda bate numa parede

Herói Dárion no nível R(f), espada e escudo, kit completo de 13 peças no nível R(f), qualidade 1,0, chefe nos múltiplos de 10, 200 seeds. Maior andar concluído em ≥ 95% das seeds:

| Itens | Proposto V1.7 | Ajustado (1,30 / 0,85 / 0,90) |
|---|---|---|
| Sem itens | 5 (o chefe do 10 vence) | 5 |
| Comum | ~26 | ~75 |
| Raro | ~75 | ~300 |
| Épico | ~75 | **600** |
| Lendário | ~100 | **600** |

- Com a curva proposta, nem o lendário passa do andar ~100–120. A meta da especificação ("sem exigir ancestral para concluir a campanha") não fecha.
- **A causa principal é o ataque dos inimigos**, que cresce mais rápido que a vida e a defesa vindas do nível e dos itens. A vida dos inimigos pesa menos. A grade completa está no `npm run sim -- --grid`.
- Na curva ajustada, o TTK de um comum com raro no andar 600 fica em ~21 s, dentro da faixa avançada de 8–30 s da especificação.
- **Ressalva:** a simulação ainda não tem talentos, habilidades, runas nem prestígio. Esses sistemas somam poder ao herói. A recomendação é adotar a curva ajustada como ponto de partida e recalibrar quando eles existirem.

Algumas hipóteses minhas, porque a especificação deixa em aberto:
- **câmbio entre atributos:** usei o dos pontos de atributo (1 ATK = 0,6 DEF = 6 HP);
- **afixos:** contei cada um como +10% do orçamento-base, que é o teto da especificação.

### 3.3 Conferências numéricas

- **Gráfico do HP do Slime:** confere (214 / 338 / 482 / 642 nos andares 20 / 30 / 40 / 50), e há continuidade no andar 10.
- **XP por abate:**
  - há um salto de 24 para 100 entre os andares 10 e 11 (×4), que a especificação pede para suavizar;
  - seguindo só a XP de abates, o herói está no nível 4 no andar 10, contra R = 6. Do andar 25 em diante a âncora acerta: 11/12, 20/20, 35/35 … 100/101.
- **Ouro proposto:** fica abaixo do atual a partir do andar ~20 (21 contra 31). Hoje o ouro não tem uso, então nada quebra, mas os custos de respec e do Cubo precisam ser medidos nessa escala.
- **Frequência de baús:**
  - 30% de base com pity de +5 p.p. dá **36,9% efetivos** (1 baú a cada 2,7 andares);
  - com +25% das runas, 43,1%;
  - o teto de 75% chega após 9 conclusões sem baú.
- **Pesos:** baús e itens somam 100. A tabela por andar e a raridade dos itens dentro de cada baú estão em `V1_7_SIMULACAO.md` §3.3.
- **Pity de raridade quase nunca dispara:**
  - P(nenhum épico+ em 100 baús) = 0,21%;
  - P(nenhum lendário+ em 500) = 0,05%.
  
  Ele vale como rede de segurança. Se a ideia era uma garantia sentida pelo jogador, os limites teriam de ser ~40 e ~150.
- **Runas:**
  - um ramo custa 21 pontos; a árvore inteira, 147;
  - com Prestígio bloqueado sobram 126 gastáveis;
  - até o andar 600 o jogador ganha 120 + 18 = **138 pontos**, o que completa quase toda a árvore e ainda sobram 12;
  - pouca escolha: sugiro 1 ponto a cada 6–7 recordes, ou mais nós.
- **Talentos:** 84 ranks por herói. O modelo preferido (50 + 10 = 60) é coerente com "escolher 2 ramos e meio".

## 4. Ondas de inimigos com tempo por andar (pedido novo)

Simulação no modelo ajustado, com a mesma regra de um alvo de hoje: o herói bate no inimigo mais antigo, e **todos os inimigos em campo atacam o herói**. "Ritmo do andar" é o TTK de um comum com raro no nível R(f) dividido por 3 s: ×1 até o andar 25, ×2 no 100, ×4 no 300, ×7 no 600.

| Formato | Carga* | Resultado |
|---|---|---|
| Clássico (5 seguidos, sem tempo) | 5 | Referência: épico conclui até o 600. |
| 3 ondas (2+2 comuns, depois elite ou chefe), **limite fixo de 60 s** | 5,8 | Bom até o andar ~120 com raro. **No 300 e no 600, todos estouram o tempo ou morrem.** |
| Enxame (3 lacaios a cada 8 s, depois elite), limite fixo de 60 s | 6,6 | Igual: o tempo fixo não acompanha o TTK, que cresce de propósito. |
| Cerco (1 comum a cada 6 s, 8 no total), limite de 60 s | 8 | Pesado demais: estoura o tempo já no 100. |
| **3 ondas com ritmo do andar** | 5,8 | Épico conclui até o 300; no 600, 55%. Dois atacantes ao mesmo tempo pesam. |
| **Enxame com ritmo do andar** | 6,6 | **O melhor:** raro até o 300, épico até o 600 (15% de vida sobrando). |

\* Carga = vida total do andar medida em inimigos comuns.

**Conclusões:**
1. **O tempo de cada andar precisa crescer com o ritmo do andar.** Com tempo fixo, o fim do jogo vira só derrotas por tempo.
2. **Inimigos simultâneos multiplicam o dano recebido.** Ondas funcionam melhor com lacaios fracos (~40% HP, ~45% ATK) e um elite no fim do que com vários inimigos comuns juntos. Como regra inicial: em ondas, o ATK de cada inimigo cai ~15% por inimigo extra em campo.
3. **Ondas dão alvos reais às habilidades em área** (Chuva de Sombras, Colapso Astral). Isso resolve o "AoE fictício" que a especificação proíbe no combate de um alvo.
4. **Estouro de tempo, proposta:** o andar não conta como concluído e recomeça; não conta morte, não dá baú e não tem outra penalidade. O offline usa a mesma regra.
5. **Abates:** com ondas, o andar deixa de ser "5 abates". Proposta: o andar termina quando a última onda cai. O contador de abates conta todo inimigo morto, e a chance de baú continua sendo por andar concluído, sem mudança.
6. **Chefe:** substitui o elite da última onda nos múltiplos de 10. O tempo do andar do chefe ganha +50%.

O formato recomendado é o **Enxame com ritmo**:
- andares comuns: 3–4 ondas curtas de lacaios e um elite no fim;
- de 10 em 10 andares: o chefe sozinho na última onda;
- barra de tempo no HUD;
- implementar atrás de uma *feature flag*, depois do inventário, para comparar com o clássico em jogo de verdade.

## 5. Ideias de inimigos (sem arte por enquanto)

**Arte provisória:**
- o próprio Slime tingido por tipo, com o nome e um ícone do papel acima da barra de vida (⚔ elite, 👑 chefe, ✚ curandeiro, 🛡 blindado);
- ou silhuetas procedurais simples no Canvas (círculo, losango, triângulo) com a cor do papel.

O renderer já recebe `sprite` por inimigo, então trocar pela arte final depois é só dado.

Todos os números são multiplicadores sobre o inimigo comum do andar. As mecânicas usam só o que o motor tem ou terá com as ondas: alvo único do herói, vários atacantes, esquiva, defesa e crítico.

### 5.1 Papéis (servem em qualquer bioma)

| Papel | HP / ATK / DEF | Mecânica | Por que é interessante |
|---|---|---|---|
| Lacaio | 0,4 / 0,45 / 0,5 | Nenhuma; vem em grupo. | Enche as ondas sem matar o herói. |
| Bruto | 1,6 / 1,3 / 1,0 | Ataque lento (0,6/s), golpes fortes. | Testa vida e bloqueio. |
| Blindado | 0,9 / 0,8 / 3,0 | Defesa alta. | Valoriza ataque alto e dano mágico, que usa a defesa mágica. |
| Ágil | 0,6 / 0,9 / 0,5 | Esquiva de 25%, ataque rápido (1,4/s). | Valoriza crítico e acerto; Nyra brilha. |
| Curandeiro | 0,7 / 0,3 / 0,8 | Cura 8% da vida do aliado mais ferido a cada 4 s (só em ondas). | Pede prioridade de alvo. Regra: o herói prioriza curandeiros, configurável. |
| Totem | 1,2 / 0 / 1,5 | Não ataca; +15% ATK nos aliados enquanto vivo. | Escolha entre matar o totem primeiro ou correr. |
| Explosivo | 0,5 / 0,6 / 0,5 | Ao morrer, causa 1,5× o próprio ATK no herói (com defesa e esquiva). | Pune ficar com pouca vida. |
| Divisor | 1,0 / 0,8 / 1,0 | Ao morrer, vira 2 lacaios. | Cria "ondas dentro da onda", sem abates extras no contador do andar. |
| Elite | 1,8 / 1,2 / 1,2 | 1 afixo sorteado: Veloz (+30% vel.), Vampírico (roubo de 10%), Espinhoso (reflete 10%) ou Fúria (+40% ATK abaixo de 30% de vida). | Variedade com regras simples e determinísticas. |
| Chefe | 4,0 / 1,35 / 1,3 | Fases a 66% e 33% de vida: na primeira, invoca 2 lacaios; na segunda, +20% de velocidade. Controle dura metade, com imunidade de 3 s (regra da V1.7). | Marco de 10 andares. |

### 5.2 Amazônia (andares 1–50): nomes e temas

| Andares | Inimigo | Papel |
|---|---|---|
| 1+ | Slime Verde (o atual) | comum |
| 1+ | Larva-de-Cipó | lacaio, divisor nos andares 20+ |
| 6+ | Sapo-Flecha Corrompido | ágil; o veneno vira dano por segundo quando houver efeitos |
| 11+ | Besouro-Couraça | blindado |
| 16+ | Macaco-Uivador Sombrio | bruto; o grito dá +10% de velocidade aos aliados |
| 21+ | Cogumelo Esporento | explosivo |
| 26+ | Xamã das Raízes | curandeiro |
| 31+ | Totem de Pedra-Musgo | totem |
| 10, 30, 50 | Jiboia Ancestral | chefe; aperto: 1,5 s sem atacar, metade contra o herói com bloqueio |
| 20, 40 | Onça-Pintada Corrompida | chefe; salto rápido + Ágil |

As outras regiões (Cidade, Minas, Ruínas, Floresta Corrompida, Fortaleza, Castelo) reaproveitam os mesmos papéis com temas novos. Exemplos: Golem de Cristal (blindado), Espectro de Vidro (ágil), Sentinela Rúnica (totem), Cavaleiro Abissal (chefe). A arte entra quando o bioma entrar.

**Nada disso entra no jogo** antes da aprovação. A primeira implementação seria de dados (`enemyData.ts` + papéis), com arte provisória e atrás de uma *feature flag*.

## 6. Decisões para aprovar antes da produção

1. **Curva de inimigos:** adotar a ajustada (HP 1,30 / ATK 0,85 / DEF 0,90) como ponto de partida, ou manter a proposta (1,55 / 1,15 / 0,90) e compensar com itens mais fortes.
2. **XP de 10 para 11:** suavizar o salto (proposta: rampa linear entre a XP atual do andar 10 e a âncora do andar 20).
3. **Fórmulas que chegaram truncadas no texto** (confirmar a minha leitura):
   - XP até o 10: `12 × 1,08^(f−1)`;
   - ouro: `baseGold × 1,10^min(f−1, 9) × max(1, x^1,35)`;
   - essência do Cubo: `3 × 2^tier`;
   - "XP máximo 101" = nível máximo 101.
4. **Essência e matéria de desmontagem** são a mesma moeda ou duas? Confirmei que não há lucro no ciclo desmontar → sintetizar com a regra de 9 → 1.
5. **Pontos de atributo** (3 por nível): continuam, somados a talentos e runas, ou são convertidos? Se continuarem, a simulação já os inclui.
6. **Pity de raridade:** manter 100/500, que é só rede de segurança, ou baixar para ~40/150, que o jogador sente.
7. **Runas:** reduzir os pontos (1 a cada 6–7 recordes) ou aumentar a árvore, para que haja escolha.
8. **Talentos:** confirmar o modelo de 60 pontos (50 por nível + 10 de marcos).
9. **Prestígio:** a tabela pula P2 e P4. Ficam com valores interpolados ou não existem?
10. **Assassino:** continua como prévia ou sai da tela de classes?
11. **Ondas:** aprovar o Enxame com ritmo como experimento atrás de *feature flag*, depois do inventário.
12. **Saves atuais:** quem está no ar hoje pode estar muito acima de R(f) (a simulação mostra nível 46 no andar 30). Proposta: manter nível, XP e recorde na migração, sem compensação, e deixar a nova curva valer dali em diante.

Com as respostas, a ordem segue a especificação: B (inventário, equipamento, composição de atributos e save) → C (baús) → D (Cubo) → E (talentos e habilidades) → F (runas) → G (portais, dificuldades e prestígio com *feature flags*) → H (interface e arte em todas as etapas). Cada etapa terá testes, commits próprios e uma nova rodada do simulador.
