# VISUAL_DIRECTION.md — Adendo oficial V1.1

> Esta direção visual **substitui** as orientações visuais anteriores do GAME_DESIGN.md e da ARCHITECTURE.md.

## Referência

A principal referência de apresentação, HUD, personagens, menus, inventário e composição visual é **TBH: Task Bar Hero**.
Não reproduzir seus assets, personagens, ícones, interfaces exclusivas ou identidade visual. Endless Dungeon tem identidade original, usando apenas características gerais de apresentação semelhantes.

## 1. Identidade artística

Pixel art 2D · personagens pequenos e expressivos · silhuetas reconhecíveis · inimigos com identidade própria · equipamentos com aparência diferenciada · animações curtas e fluidas · efeitos de ataque, dano, magia e morte · paleta coerente · ambientes compactos e detalhados.

## 2. HUD

Compacta e integrada ao cenário de combate: vida do personagem, vida do inimigo, nível, experiência, ouro, andar, indicadores de combate, recompensas recentes. Evitar grandes painéis permanentes que escondam o cenário.

## 3. Menus

Menus expansíveis para Personagem, Equipamentos, Inventário, Habilidades, Classes, Masmorra, Estatísticas e Prestígio, com painéis organizados, ícones, tooltips e informações detalhadas.

## 4. Inventário

Grade visual. Cada item: ícone pixel art, identificação de raridade, nível, atributos, informações ao passar o cursor, comparação com o equipamento atual.

## 5. Personagens e equipamentos

Sprites próprios. Equipamentos equipados modificam a aparência do personagem sempre que possível. Arquitetura com combinação de sprites e camadas de equipamentos.

## 6. Apresentação no navegador

Área principal compacta de combate + menus expansíveis. Em vez da barra de tarefas real do Windows, reproduzir o conceito de uma **área de jogo persistente dentro do navegador**. Interface responsiva, mantendo a identidade em telas menores.

## 7. Regra de qualidade

Sem emojis como assets definitivos · sem ícones genéricos quando houver necessidade de sprites próprios · sem mistura de estilos · todos os elementos devem parecer parte do mesmo jogo.

---

## Implementação atual (v0.2.0)

| Requisito | Como foi atendido |
| --- | --- |
| Área de jogo persistente | Barra fixa no rodapé da página (`.game-bar`): faixa de combate em canvas + dock de menus. Sempre visível; os menus abrem como janelas acima dela. |
| HUD integrada | Desenhada **dentro do canvas** (`rendering/CombatHud.ts`): painel do herói (nome, nível, vida, XP), painel do inimigo (nome, nível, vida), placa de andar com marcadores de progresso e ouro, feed de recompensas recentes. Nenhum painel HTML permanente. |
| Indicadores de combate | Números flutuantes, "CRÍTICO!" com dano ampliado, "ESQUIVA", efeito de corte, flash branco no impacto, recuo, partículas, faixas de andar concluído/derrota, "NÍVEL X!". |
| Exploração | Entre encontros o herói caminha (animação de passos) e o cenário rola em paralaxe contínua. |
| Tipografia | Fonte bitmap 3×5 original (`rendering/pixelFont.ts`) com acentos do português, usada no canvas e nos títulos HTML (renderizados em canvas). Texto corrido dos menus usa monoespaçada do sistema. |
| Ícones | Conjunto original em pixel art (`rendering/icons.ts`), usado no canvas e nos menus via `<img>` com `image-rendering: pixelated`. Nenhum emoji. |
| Personagem em camadas | `characters/Appearance.ts` define corpo + camadas por slot visual (`armor`, `helmet`, `weapon`, `offhand`). `rendering/sprites.ts` compõe e armazena em cache. A Fase 3 só precisa mapear itens para ids de camada. |
| Menus | 8 menus em `ui/menus.ts`, um aberto por vez (`ui/MenuSystem.ts`), fechamento por botão/Esc, tooltips delegados (`ui/Tooltip.ts`) para mouse, teclado e toque. Conteúdo de fases futuras aparece bloqueado, com a fase indicada. |
| Inventário | Grade 8×4 (6 colunas no celular), filtros por raridade com cores oficiais (`equipment/rarities.ts`) e tooltips. Itens reais na Fase 3. |
| Responsividade | Escala inteira de pixels (mín. 2×), largura lógica de 180 a 480 px conforme o contêiner; layout de menus adaptado abaixo de 640 px. |

### Paleta principal

| Uso | Cor |
| --- | --- |
| Fundo / contorno | `#120c16` / `#0b0710` / `#1a1220` |
| Painéis | `#1d1524`, `#261c2f`, borda `#4a3a56`, realce `#6d5a7d` |
| Texto / secundário | `#f2ead8` / `#a99bb5` |
| Ouro / XP / perigo / destaque | `#ffd23f` / `#7bd389` / `#ff6b6b` / `#c7372f` |
| Raridades | Comum `#b8b2a7` · Incomum `#5bd15b` · Raro `#4f9cf0` · Épico `#b06bf0` · Lendário `#ff9f1c` · Mítico `#ff4f6a` · Ancestral `#3fe0d0` |

### Pendências visuais conhecidas

- Arte definitiva: os sprites atuais são provisórios (originais, desenhados em grade). Podem ser substituídos por sprite sheets em `public/assets` mantendo as interfaces `SpriteSheet`/`Appearance`.
- Fonte para texto corrido dos menus: hoje é a monoespaçada do sistema. Proposta: gerar uma fonte web original a partir da fonte bitmap do jogo (sem dependência externa).
- Silhuetas das classes bloqueadas usam o corpo base; cada classe receberá corpo/camadas próprios na Fase 4.
