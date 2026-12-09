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
| `hero.warrior` | **Dárion** — Cavaleiro (classe inicial, hoje "Guerreiro" no jogo) | planejado | idle 6, walk 8, run 8, attack 6, skill 8, block 4, dodge 5, hurt 3, death 7 |
| `hero.archer.ceifadora` | **Nyra** — Ceifadora das Sombras (Arqueira) | conceito | idle 6, walk 8, run 8, attack 5, shoot 7, skill 8, block 4, dodge 5, hurt 3, death 7 |
| `hero.mage` | **Selene** — Maga | planejado | idle 6, walk 8, run 8, attack 6, cast 8, skill 8, block 4, dodge 5, hurt 3, death 7 |
| `hero.assassin` | Assassino | planejado | igual ao Guerreiro |
| `enemy.green_slime` | Slime Verde | planejado | idle 6, walk 6, attack 6, hurt 3, death 6 (corpo 96 px) |

Os personagens atuais (Guerreiro e Slime procedurais) são provisórios.

Notas sobre Nyra, a Ceifadora:
- É a direção visual aprovada da futura classe arqueira (Fase 4), não uma skin do Guerreiro.
- As pranchas conceituais do pacote V1.6 (`referencias/personagens/ceifadora_*.png`) não são atlas técnicos: têm fundo ornamentado e poses soltas. Não devem ser recortadas automaticamente.
- Ela precisa ser redesenhada na prancha padrão.
- Classes novas só ficam jogáveis na Fase 4. Ter uma prancha aprovada não libera a classe.

## Como receber uma prancha (ou uma alteração)

1. Salvar o PNG em `public/assets/characters/heroes/<nome>.png` (ou `enemies/`).
2. No manifesto, preencher:
   - `file`;
   - `sha256` (comando: `sha256sum arquivo.png`);
   - as contagens em `animations` (`standardAnimations({...})`);
   - `status: 'candidate'`.
3. Rodar `npm test`. O teste confere tamanho do PNG, SHA-256, linhas, quadros, pivô, altura do corpo e animações obrigatórias.
4. Ver em movimento com `?sheets=candidate` (ex.: `http://localhost:5173/?sheets=candidate`). Sem o parâmetro, o jogo continua com o sprite atual.
5. Depois de aprovar visualmente, mudar para `status: 'approved'`.

Para alterar uma prancha já aprovada (novos quadros, outro ritmo, ajuste de pivô): trocar o PNG, atualizar o `sha256` e as contagens, e repetir os passos 3–5. Nada no motor de combate muda.

Problemas de carregamento ou validação aparecem no console como `[pranchas]`. O personagem afetado continua com o sprite procedural.
