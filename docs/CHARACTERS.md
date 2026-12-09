# CHARACTERS.md — Pranchas de personagens (Endless Oath)

Como as pranchas técnicas (sprite sheets) de heróis e inimigos entram no jogo. Enquanto uma prancha não for aprovada, o personagem continua com o sprite procedural atual. Hoje: Guerreiro em camadas e Slime Verde.

## Regras

- A prancha é só apresentação. Os quadros não decidem dano, acerto, hitbox nem o relógio da simulação. O renderer escolhe o quadro a partir de eventos que o motor já resolveu (ataque, dano, morte, caminhada).
- Escala aprovada: corpo em pé com **144 px de arte** (40% da cena de 360 px). A validação aceita 126–144 px (opção 35–40% em estudo) e recusa qualquer outra altura.
- 1 px lógico = 4 px de arte, a mesma unidade dos cenários. Desenhar 1:1, sem redimensionar.
- Pixel art dark fantasy, vista lateral, identidade original por classe. Não copiar assets de terceiros.
- Fundo transparente, sem texto, sem moldura e sem sombra no chão (o jogo desenha a sombra).
- Heróis olham para a **direita**. O jogo espelha quando necessário; o campo `facing` diz para onde a arte olha.

## Prancha padrão

Modelo: [`docs/templates/prancha_personagem_192.png`](templates/prancha_personagem_192.png), gerado por `tools/character_sheet_template.py`. O modelo é um guia opaco: desenhe numa camada separada e exporte só essa camada.

| Item | Valor |
|---|---|
| Quadro | 192 × 192 px |
| Grade | 8 colunas × 11 linhas → PNG 1536 × 2112 |
| Pivô (pés) | (96, 184) dentro de cada quadro: linha verde = chão, cruz vermelha = pivô |
| Altura do corpo | 144 px (linha dourada); guia de 126 px (linha dourada fraca) |
| Linhas | 0 idle · 1 walk · 2 run · 3 attack · 4 shoot · 5 cast · 6 skill · 7 block · 8 dodge · 9 hurt · 10 death |

- Cada animação começa na coluna 0 da sua linha. Colunas e linhas não usadas ficam vazias.
- Obrigatórias para ativar: **idle, attack, hurt, death**.
- As demais são opcionais e caem na cadeia de substituição: run → walk → idle; shoot/cast/skill → attack; block/dodge/hurt → idle; death → hurt.
- Ritmo padrão (fps): idle 6, walk 10, run 12, attack 14, shoot 12, cast 10, skill 12, block 8, dodge 12, hurt 10, death 8.
- O ritmo pode ser ajustado por animação, assim como as marcações visuais (`impact`, `release`, `footstep`, `cast`) para efeitos futuros.
- O sistema aceita outro tamanho de quadro: basta declarar `frameWidth`/`frameHeight`/`columns`/`rows`/`pivot` no manifesto.

## Slots preparados

Definidos em `src/characters/sheets/characterSheets.config.ts`.

| Id | Personagem | Estado | Plano mínimo de quadros |
|---|---|---|---|
| `hero.warrior` | **Dárion** — Cavaleiro (classe inicial, hoje "Guerreiro" no jogo) | **candidata HD** (células 384×224) | idle 5, walk 4, run 4, attack 3, skill 4, block 3, dodge 3, hurt 3, death 4 |
| `hero.archer.ceifadora` | **Nyra** — Ceifadora das Sombras (Arqueira) | **candidata** (recorte curado) | hoje: idle 5, walk 4, run 4, attack 3, skill 5, block 3, dodge 4, hurt 3, death 4. Meta da prancha técnica: idle 6, walk 8, run 8, attack 5, shoot 7, skill 8, block 4, dodge 5, hurt 3, death 7 |
| `hero.mage` | **Selene** — Maga | planejado | idle 6, walk 8, run 8, attack 6, cast 8, skill 8, block 4, dodge 5, hurt 3, death 7 |
| `hero.assassin` | Assassino | planejado | igual ao Guerreiro |
| `enemy.green_slime` | Slime Verde | planejado | idle 6, walk 6, attack 6, hurt 3, death 6 (corpo 96 px) |

Os personagens atuais (Guerreiro e Slime procedurais) são provisórios.

Notas sobre Dárion HD:
- **Pacote de origem:** `art/darion_hd/` (fora do build). Contém:
  - a prancha original;
  - o manifesto;
  - `preparar_atlas.py`;
  - retrato, conceito de corpo inteiro e as cinco poses especiais de habilidade (`extras/`);
  - GIFs de prévia.

  O atlas do jogo é `public/assets/characters/heroes/darion.png` (3072×2464).
- **Células maiores** (384×224, pivô 144,184, corpo 140 px), para a espada, a capa e o corpo caído caberem. A altura do herói e a escala de 4 px de arte por unidade continuam as mesmas. Um teste confere a configuração contra o manifesto do pacote.
- **Ver no jogo:** `?sheets=candidate` (todas as candidatas da classe jogada) ou `?hero=darion`. Sem parâmetro, o Guerreiro procedural continua.
- **Movimentos:** ver "Quando cada animação toca", abaixo. A linha de habilidade usa poses reaproveitadas, e as cinco poses especiais são só referência.
- **Retrato:** o jogo ainda não tem retrato por classe na tela de Personagem, então o retrato fica guardado em `art/darion_hd/extras/portrait.png`.
- **Ajustes do renderer, que valem para qualquer prancha:**
  - o avanço extra do ataque foi removido, porque os quadros já trazem o passo à frente;
  - a morte toca até o último quadro antes do esmaecimento dos inimigos.

Notas sobre Nyra, a Ceifadora:
- É a direção visual aprovada da futura classe arqueira (Fase 4), não uma skin do Guerreiro.
- **Prancha candidata provisória:** `public/assets/characters/heroes/nyra_ceifadora.png`. Foi recortada à mão da prancha conceitual `referencias/personagens/ceifadora_animacoes.png`, com os recortes listados em `tools/specs/nyra_ceifadora.json`. O processo:
  - fundo removido;
  - todas as poses na mesma escala (0,906), de modo que o idle fique com 144 px;
  - pés no pivô e quadril centralizado;
  - PNG indexado.

  Ela serve para ver a personagem em movimento até a prancha técnica chegar.
- **Ver no jogo:** `?hero=nyra` (ex.: `https://<site>/?hero=nyra`). É só visual: a Nyra veste o herói atual, e os números, o nome e o save continuam os da classe jogada. Sem o parâmetro, nada muda.
- **Limitações do recorte:**
  - poucos quadros (andar 4, ataque 3), então o movimento é mais "duro";
  - pequenas diferenças de desenho entre as poses (a fonte é conceitual);
  - os efeitos das habilidades ficam cortados na borda do quadro de 192 px;
  - não há quadros de corrida longa nem de multi-tiro.
- **A prancha técnica continua necessária.** Quando ela chegar, troca-se o PNG e as contagens (passos abaixo), sem mudar código.
- Classes novas só ficam jogáveis na Fase 4. Ter uma prancha aprovada não libera a classe.

### Recortar poses de uma prancha solta (`tools/concept_to_sheet.py`)

Quando a arte chega fora da grade padrão (prancha conceitual, grade irregular ou fundo de cor-chave), as poses são indicadas à mão num arquivo JSON em `tools/specs/`. Cada caixa é `[x0, y0, x1, y1]` na imagem de origem. A ferramenta monta a prancha padrão:

```
python3 tools/concept_to_sheet.py tools/specs/<id>.json origem.png public/assets/characters/heroes/<id>.png --review revisao.png
```

Fundos aceitos:
- `dark-flood`: fundo escuro com fumaça, cortado no contorno do personagem;
- `key`: cor sólida, como magenta `[255, 0, 255]`, com remoção do halo.

Cada quadro aceita um ajuste fino `nudge: [dx, dy]`. A imagem de revisão mostra a linha do pivô (vermelha), a altura de 144 px (amarela) e o eixo central (azul). O relatório lista o que ficou fora do quadro.

## Quando cada animação toca (todas as pranchas)

Todas as animações seguem eventos que o motor já resolveu. Nenhuma muda dano, tempo ou sorte.

| Animação | Quando toca |
|---|---|
| `idle` | herói parado ou em combate, entre um ataque e outro |
| `run` | herói correndo na primeira parte do caminho até o próximo inimigo (enquanto falta mais de 45% da distância) |
| `walk` | herói andando no fim desse caminho, chegando ao inimigo |
| `attack` | ataque normal |
| `skill` | **acerto crítico**, com o efeito mais forte |
| `block` | golpe fraco recebido (até 6% da vida máxima e sem crítico): aparado no escudo ou na armadura. O dano continua aparecendo |
| `hurt` | outros golpes recebidos |
| `dodge` | desvio (o motor registrou esquiva) |
| `death` | morte: toca até o fim. O herói fica caído até voltar, e o inimigo esmaece |
| `shoot`, `cast` | sem uso por enquanto: as pranchas atuais trazem o disparo na linha `attack` |

### Tiros e golpes que saem do personagem (`effects`)

Cada prancha pode declarar, para `attack` e para `skill`:
- o **tipo** do efeito;
- o **quadro de saída**;
- a **origem** na arma, em px de arte a partir do pivô;
- a **velocidade**.

O efeito sai da arma exatamente nesse quadro e voa até a frente do alvo. O número de dano, o brilho, a pose de dano ou de defesa do alvo e a morte só aparecem **quando ele chega**. O motor já resolveu o golpe antes; a demora fica só na tela.

| Personagem | Ataque | Crítico (`skill`) |
|---|---|---|
| Nyra | flecha (sai no quadro 3, quando a corda solta) | flecha sombria violeta com rastro |
| Dárion | onda de corte dourada (sai no quadro 2, no arco da espada) | Onda do Juramento: dourada, com borda carmesim, maior e com rastro |

Os efeitos são desenhados em código, na mesma resolução das pranchas, em `src/rendering/effects/projectiles.ts`. O Guerreiro procedural, usado quando não há prancha, continua com o corte desenhado sobre o inimigo.

## Como receber uma prancha (ou uma alteração)

1. Salvar o PNG em `public/assets/characters/heroes/<nome>.png` (ou `enemies/`).
2. No manifesto, preencher:
   - `file`;
   - `sha256` (comando: `sha256sum arquivo.png`);
   - as contagens em `animations` (`standardAnimations({...})`);
   - `status: 'candidate'`.
3. Rodar `npm test`. O teste confere tamanho do PNG, SHA-256, linhas, quadros, pivô, altura do corpo e animações obrigatórias.
4. Ver em movimento com `?sheets=candidate` (ex.: `http://localhost:5173/?sheets=candidate`). Para ver uma prancha de herói no herói atual, qualquer que seja a classe, use `?hero=<alias>` (ex.: `?hero=nyra`). Sem os parâmetros, o jogo continua com o sprite atual.
5. Depois de aprovar visualmente, mudar para `status: 'approved'`.

Para alterar uma prancha já aprovada (novos quadros, outro ritmo, ajuste de pivô): trocar o PNG, atualizar o `sha256` e as contagens, e repetir os passos 3–5. Nada no motor de combate muda.

Problemas de carregamento ou validação aparecem no console como `[pranchas]`. O personagem afetado continua com o sprite procedural.
