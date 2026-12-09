# V1.8 — Ícones faltantes

Nós de talento e runas que ainda **não** têm desenho V1.8 próprio. Hoje eles mostram o ícone legado da V1.7: o jogo nunca fica sem imagem, e o ID do nó não muda.
Lista gerada a partir dos dados reais (`TALENT_ART`/`RUNE_ART` em `src/rpg/visual/nodeArt.ts` contra `NODES`/`RUNE_NODES`).

Regras para quem desenhar: grade nativa de **32 px**, exportada a 64 px (×2, vizinho mais próximo), sem texto pintado.
Talentos são ladrilho com fundo, na paleta do herói. Runas são o símbolo sobre fundo transparente.
Nyra nunca com foice nem espada. Selene sempre lida como mulher. Pipeline: `tools/art/v18_build.py`.

## Talentos

| ID | Nome | Herói | Efeito (rank 1) | Paleta | Símbolo sugerido | Dimensão | Prioridade |
|---|---|---|---|---|---|---|---|
| `warrior.juramento.s2` | Caçador de Tiranos | Dárion | +5% de Dano contra chefes | ouro, bronze, carmesim, aço | coroa partida sob a espada do juramento | 32 → 64 | Média |
| `warrior.retaliacao.p1` | Espinhos | Dárion | +3% de Defesa | ouro, bronze, carmesim, aço | escudo com espinhos de ferro | 32 → 64 | Baixa |
| `warrior.retaliacao.e2` | Sede de Batalha | Dárion | +0,5 p.p. de Roubo de vida | ouro, bronze, carmesim, aço | cálice de sangue com lâmina | 32 → 64 | Média |
| `warrior.retaliacao.e3` | Golpe Brutal | Dárion | +6 p.p. de Dano crítico | ouro, bronze, carmesim, aço | maça esmagando elmo | 32 → 64 | Média |
| `warrior.retaliacao.s1` | Vingança | Dárion | +5% de Poder de habilidades | ouro, bronze, carmesim, aço | punho em chamas carmesins | 32 → 64 | Média |
| `warrior.retaliacao.s2` | Matador de Chefes | Dárion | +6% de Dano contra chefes | ouro, bronze, carmesim, aço | caveira de chefe cravada por espadão | 32 → 64 | Média |
| `warrior.retaliacao.apex` | Juiz Implacável | Dárion | +5 p.p. de Chance de crítico | ouro, bronze, carmesim, aço | balança da justiça com espada (juiz) | 32 → 64 | Alta |
| `mage.arcano.e3` | Sobrecarga | Selene | +5 p.p. de Dano crítico | violeta, azul-noturno, ciano, prata | orbe rachado transbordando energia ciano | 32 → 64 | Média |
| `mage.arcano.s2` | Ruína dos Reis | Selene | +5% de Dano contra chefes | violeta, azul-noturno, ciano, prata | coroa dissolvendo em estrelas | 32 → 64 | Média |
| `mage.tempo.p3` | Eco Arcano | Selene | +5% de Regeneração de mana | violeta, azul-noturno, ciano, prata | onda de som arcana em espiral | 32 → 64 | Baixa |
| `mage.tempo.e1` | Grilhões | Selene | +10% de potência em Prisão Temporal | violeta, azul-noturno, ciano, prata | correntes de luz em volta de uma ampulheta | 32 → 64 | Média |
| `mage.tempo.e3` | Paradoxo | Selene | +3% de Poder de habilidades | violeta, azul-noturno, ciano, prata | relógio partido em dois tempos | 32 → 64 | Média |
| `mage.tempo.s2` | Instante Eterno | Selene | +2 p.p. de Chance de crítico | violeta, azul-noturno, ciano, prata | gota congelada no ar (instante parado) | 32 → 64 | Média |
| `mage.veu.p2` | Manto Arcano | Selene | +4% de Defesa | violeta, azul-noturno, ciano, prata | capa estrelada da maga (silhueta feminina) | 32 → 64 | Baixa |
| `mage.veu.e1` | Véu Espesso | Selene | +12% de potência em Barreira do Véu | violeta, azul-noturno, ciano, prata | véu em camadas sobre a cúpula | 32 → 64 | Média |
| `mage.veu.e2` | Dreno Astral | Selene | +0,5 p.p. de Roubo de vida | violeta, azul-noturno, ciano, prata | mão drenando fio de luz astral | 32 → 64 | Média |
| `mage.veu.e3` | Égide | Selene | +4% de Vida | violeta, azul-noturno, ciano, prata | égide prateada com runa da lua | 32 → 64 | Média |
| `mage.veu.s1` | Santuário | Selene | +5% de Defesa | violeta, azul-noturno, ciano, prata | círculo de proteção com vela | 32 → 64 | Média |
| `mage.veu.apex` | Guardiã do Véu | Selene | +8% de Vida | violeta, azul-noturno, ciano, prata | Selene de perfil sob o véu (feminina, prata e ciano) | 32 → 64 | Alta |
| `archer.precisao.p3` | Corda Tensa | Nyra | +2% de Velocidade de ataque | carmesim, magenta, violeta escuro, preto | corda de arco esticada com flecha (sem seta de upgrade) | 32 → 64 | Baixa |
| `archer.precisao.e1` | Ponta Serrilhada | Nyra | +10% de potência em Flecha Sombria | carmesim, magenta, violeta escuro, preto | ponta de flecha serrilhada carmesim | 32 → 64 | Média |
| `archer.precisao.s1` | Vento a Favor | Nyra | +3% de Velocidade de ataque | carmesim, magenta, violeta escuro, preto | pena levada pelo vento | 32 → 64 | Média |
| `archer.sombras.p3` | Vórtice | Nyra | +1 p.p. de Redução de recarga | carmesim, magenta, violeta escuro, preto | vórtice de sombra negro e magenta | 32 → 64 | Baixa |
| `archer.sombras.s1` | Areia Negra | Nyra | +5% de Poder de habilidades | carmesim, magenta, violeta escuro, preto | areia negra escorrendo da mão | 32 → 64 | Média |
| `archer.sombras.apex` | Ceifadora | Nyra | +8% de Ataque | carmesim, magenta, violeta escuro, preto | Nyra encapuzada com arco e lua carmesim (sem foice) | 32 → 64 | Alta |
| `archer.caca.p1` | Rastreio | Nyra | +2% de Ataque | carmesim, magenta, violeta escuro, preto | pegadas na neve com olho | 32 → 64 | Baixa |
| `archer.caca.p3` | Garras | Nyra | +4 p.p. de Dano crítico | carmesim, magenta, violeta escuro, preto | marcas de garra carmesins | 32 → 64 | Baixa |
| `archer.caca.e2` | Pluma Rubra | Nyra | +15% de potência em Marca do Caçador | carmesim, magenta, violeta escuro, preto | pluma vermelha presa à flecha | 32 → 64 | Média |
| `archer.caca.e3` | Redemoinho | Nyra | +3% de Poder de habilidades | carmesim, magenta, violeta escuro, preto | redemoinho de folhas e flechas | 32 → 64 | Média |
| `archer.caca.s1` | Corrida Selvagem | Nyra | +3% de Velocidade de ataque | carmesim, magenta, violeta escuro, preto | lobo correndo em silhueta | 32 → 64 | Média |
| `archer.caca.apex` | Predadora | Nyra | +10% de Dano contra chefes | carmesim, magenta, violeta escuro, preto | olhos de predadora na escuridão com arco | 32 → 64 | Alta |

## Runas da conta

| ID | Nome | Ramo | Efeito | Paleta | Símbolo sugerido | Dimensão | Prioridade |
|---|---|---|---|---|---|---|---|
| `rune.exploracao.4` | Cume Conquistado | exploracao | +3% de Experiência por nível para toda a conta. | cor do ramo (moldura do nó) | montanha com bandeira no cume (massa de rocha visível) | 32 → 64 | Alta |
| `rune.ambiente.0` | Broto | ambiente | Abre com o sistema de descobertas do cenário. | cor do ramo (moldura do nó) | broto | 32 → 64 | Baixa (ramo bloqueado) |
| `rune.ambiente.1` | Cogumelo | ambiente | Abre com o sistema de descobertas do cenário. | cor do ramo (moldura do nó) | cogumelo | 32 → 64 | Baixa (ramo bloqueado) |
| `rune.ambiente.2` | Ventania | ambiente | Abre com o sistema de descobertas do cenário. | cor do ramo (moldura do nó) | rajada de vento | 32 → 64 | Baixa (ramo bloqueado) |
| `rune.ambiente.3` | Cascata | ambiente | Abre com o sistema de descobertas do cenário. | cor do ramo (moldura do nó) | cascata | 32 → 64 | Baixa (ramo bloqueado) |
| `rune.ambiente.4` | Sol Nascente | ambiente | Abre com o sistema de descobertas do cenário. | cor do ramo (moldura do nó) | sol nascente | 32 → 64 | Baixa (ramo bloqueado) |
| `rune.ambiente.5` | Cristais da Terra | ambiente | Abre com o sistema de descobertas do cenário. | cor do ramo (moldura do nó) | cristais da terra | 32 → 64 | Baixa (ramo bloqueado) |
| `rune.ambiente.6` | Floco Eterno | ambiente | Abre com o sistema de descobertas do cenário. | cor do ramo (moldura do nó) | floco de neve | 32 → 64 | Baixa (ramo bloqueado) |

## Rejeitados na revisão (ficam no manifesto como `rejected`, nunca vão para a tela)

| Asset | Motivo |
|---|---|
| `rpg/equipment/boots/boots_10` | recolor de boots_09 (ancestral cai no desenho mais próximo) |
| `rpg/runes/account/montanha` | rocha apagada na pixelização; `rune.exploracao.4` fica no legado |
| `rpg/talents/selene/atomo` | símbolo científico moderno, anacrônico |
| `rpg/talents/shared/setas` | só setas, lê como emoji de upgrade |

## Ajustes pedidos pela direção de arte (ainda candidatos)

- Luvas e botas: forma pouco distinta entre raridades. A moldura de raridade já resolve a leitura; redesenhar garras, placas e espinhos do épico em diante.
- Elmo, armadura e amuleto 10 (ancestral): lembram demais o lendário 05. Pedem uma forma "pré-Ruptura", em pedra clara e azul.
- Baú mítico (contorno some no fundo escuro) e ancestral fechado (perdeu anjos e halo): retocar.
- Runas `acampamento` (tem "zZZ" pintado), `pedra_runica` (cantos escuros) e `lingotes` (genérico). `camadas` e `bau_mais` usam a seta como parte do símbolo: decisão pendente.
- Talentos de Selene e Nyra: aproximar da paleta oficial (Selene com mais ciano e prata; Nyra com mais carmesim e preto). `passo_fantasma` e `mente_estelar` precisam ler como femininos. `pentagrama` é risco de classificação etária.
- Talentos comuns `braco` e `trevo`: pôr marca do juramento para não lerem como emoji.
- Arco longo: a corda se perdeu na pixelização.
