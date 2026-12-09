# ARCHITECTURE.md — Endless Oath

## 1. Princípios arquiteturais

Modular · escalável · tipada · testável · documentada · independente da interface · preparada para Cloudflare.
Não concentrar toda a lógica em um único arquivo. Não misturar cálculos de combate com componentes visuais.

## 2. Tecnologias

- **Frontend:** TypeScript, Vite, HTML5, CSS3, Canvas 2D (cenário e animações).
- **Backend (Fase 7):** Cloudflare Workers, D1, R2.
- **Hospedagem:** Cloudflare Pages.
- **Testes:** Vitest; testes automatizados de sistemas críticos; testes de integração da API.

Dependências adicionais devem ser justificadas antes da inclusão.
Dependências atuais (somente desenvolvimento): `typescript`, `vite`, `vitest`. Nenhuma dependência de runtime.

## 3. Estrutura de pastas (estado atual)

```
docs/                 Documentação oficial (inclui VISUAL_DIRECTION.md — Adendo V1.1)
src/
  core/               GameEngine, GameClock, EventBus, GameConfig, GameState, GameEvents, Random
  combat/             CombatEngine, DamageCalculator, Combatant, CombatTypes
  characters/         Stats, Appearance (corpo + camadas visuais), heroAppearance
  classes/            ClassTypes, classData (classes jogáveis + prévias bloqueadas)
  enemies/            EnemyTypes, enemyData (catálogo), EnemyFactory (escalonamento)
  equipment/          rarities (tabela de raridades — estrutura preparada para a Fase 3)
  dungeon/            Dungeon (andares, checkpoint), dungeonData (regiões, marcos)
  progression/        Experience (fórmula de XP), HeroStats (atributos finais)
  economy/            Wallet (ouro)
  rendering/          Renderer (faixa de combate), CombatHud (HUD no canvas), sprites (camadas),
                      icons, pixelFont (fonte bitmap), pixelGrid (grades → canvas), background (fallback)
    environment/      V1.5 — EnvironmentRenderer, EnvironmentDirector, WorldCamera, LandmarkManager,
                      ProceduralDecorationSystem, AmbientLifeSystem, WeatherSystem, Lighting,
                      EnvironmentTransition, AssetLibrary; config/ (dados por bioma)
public/assets/        Arte original entregue (environments/amazonia/parallax — PNGs intocados)
  rpg/                V1.7 — regras puras: items, loot (baús/pity), synthesis (Cubo), runes, talents,
                      skills, portals, balance, heroBuild (composição de atributos), state, validate;
                      controller (RpgController: única porta de escrita da interface)
  ui/                 MenuSystem, menus (8 menus), Tooltip, pixelText, dom, styles.css
    v17/              V1.7 — ScreenManager (palco 1672×941 escalado; celular empilhado com abas),
                      kit (painel, botões, slots, medidores), heroes, heroPanel; screens/ (as 7 telas)
  main.ts             Inicialização, redimensionamento e loop requestAnimationFrame
tests/                Testes Vitest
index.html
```

Pastas previstas e ainda não criadas (para não gerar arquivos vazios): `skills/`, `inventory/`, `prestige/`, `offline/`, `saves/`, `functions/api/`, `migrations/`, `wrangler.toml`.

## 4. Responsabilidades dos módulos

| Módulo | Responsabilidade |
| --- | --- |
| core | Ciclo de atualização, relógio de passo fixo, configuração, eventos, estado global, RNG determinístico |
| combat | Ataques, dano, defesa, críticos, esquiva, intervalos de ataque, morte de entidades. Não conhece a interface |
| characters | Estrutura de atributos (`Stats`) e operações (somar, escalar) |
| classes | Configuração das classes, orientada por dados |
| skills | (Fase 4) registro, desbloqueio, níveis, recargas, efeitos |
| enemies | Dados, escalonamento por andar, categorias, recompensas |
| equipment / inventory | (Fase 3) geração, raridades, equipar, vender, comparar |
| dungeon | Andares, regiões, grupos de inimigos, progressão, checkpoints |
| progression | Experiência, níveis, atributos finais do herói |
| economy | Ouro e transações internas seguras |
| prestige / offline / saves | (Fases 2 e 6) |
| rendering | Canvas, sprites, animações, efeitos visuais |
| rendering/environment | Bioma, parallax, pontos de interesse, clima, luz e vida ambiente decorativos (ver [ENVIRONMENT.md](ENVIRONMENT.md)). Só lê o progresso; nunca altera o estado |
| rpg | V1.7: regras puras e deterministas (sem DOM). `RpgController` aplica as ações ao estado e salva; a interface nunca escreve no estado direto |
| ui | Painéis, HUD, interações. `ui/v17`: telas da V1.7 montadas em componentes DOM reutilizáveis. As artes entram só como recortes (molduras, ícones, cenários); textos e números são DOM com dados reais. Cada tela tem `update()` com assinatura, e só redesenha quando o estado muda |

## 5. Estado do jogo

`GameState` (src/core/GameState.ts) é a única fonte de verdade, tipada e versionada (`version`, hoje 2). Contém herói (com `attributes`: pontos livres e investidos), carteira, masmorra, fase do combate, estatísticas e o estado do RNG (`rngState`, serializável). O estado é alterado apenas pelos sistemas do motor; renderização e UI somente leem.

## 6. Motor de combate

- `GameClock` converte tempo real em **passos fixos** (`GameConfig.simulationStep` = 1/20 s), multiplicados pela velocidade escolhida (1x/2x/4x) e com limite de recuperação por quadro. O dano nunca depende do FPS.
- `GameClock.simulate(segundos)` executa tempo exato sem limite — base para testes, simulação acelerada e progresso offline.
- `stepDuel` (combat/CombatEngine.ts) acumula tempo por combatente e resolve ataques quando o intervalo `1 / attackSpeed` é atingido.
- `GameEngine.step(dt)` é uma máquina de estados: `spawning → fighting → victory → spawning`, ou `fighting → defeat → (revive) → spawning`.
- O motor publica eventos (`GameEvents`) via `EventBus`. O `Renderer` apenas representa visualmente eventos já calculados.
- RNG determinístico (mulberry32) com estado no `GameState`: mesma semente ⇒ mesmos resultados.

## 7. Renderização e interface

> Direção visual: [VISUAL_DIRECTION.md](VISUAL_DIRECTION.md) (Adendo V1.1).

- **Faixa de combate persistente:** canvas fixo no rodapé, altura lógica 90 px (chão em 75), largura lógica 180–720 px conforme o contêiner, escala inteira de pixels (2–6×) multiplicada pelo `devicePixelRatio`, preferindo escalas em que a arte de 360 px fica com fator inteiro e respeitando a altura disponível. `computeViewport` é puro e testado.
- **Ambiente (V1.5):** `EnvironmentRenderer` desenha o bioma em pixels de dispositivo nas etapas da ordem oficial (fundo → intermediário/terreno → [personagens] → primeiro plano/tela); o Renderer intercala personagens, golpes, indicadores e HUD. Detalhes em [ENVIRONMENT.md](ENVIRONMENT.md).
- **HUD no canvas** (`CombatHud.ts`): desenhada após as entidades, só lê o estado.
- **Sprites por camadas:** `Appearance { body, layers: { armor, helmet, weapon, offhand } }`. Todas as camadas compartilham o quadro 16×18 e a paleta de personagem; o resultado composto (normal + flash) fica em cache por combinação. Animação de corpo por quadros (`idle`, `walk`).
- **Arte em grade:** sprites, ícones e cenário são grades de caracteres + paleta (`pixelGrid.ts`), pré-renderizados em canvases. Substituíveis por sprite sheets mantendo as interfaces.
- **Fonte bitmap** 3×5 própria para todo texto do canvas e títulos de menus.
- **Menus HTML:** um `MenuView` por menu, construído sob demanda e mantido em cache; valores dinâmicos atualizados por `Bindings` (`data-bind`) sem recriar o DOM. Tooltips delegados em um único elemento.
- **Acessibilidade (V1.6):** auditoria com axe-core 4 (regras WCAG 2.1 A/AA) com 0 violações em quatro cenários: desktop, desktop com Personagem aberto, desktop com Configurações aberto e celular 390×844. A página tem um `h1` só para leitores de tela e um único `banner`. Os medidores usam `role="progressbar"` com rótulo e limites, e os slots vazios usam `role="img"` com rótulo. O modal prende o foco, fecha com Esc e devolve o foco ao botão de origem. O aviso de patente é anunciado por uma região `aria-live`. Não foram feitos testes com leitores de tela reais.
- Lógica, renderização, entrada e estado permanecem separados: Renderer e menus apenas leem o `GameState` e escutam eventos; a única ação de entrada atual é a velocidade do relógio.

## 8. Dados e configurações

- `core/GameConfig.ts`: passos, fases, tamanho dos andares, fórmulas de XP e escalonamento.
- `classes/classData.ts`, `enemies/enemyData.ts`, `dungeon/dungeonData.ts`: catálogos com IDs únicos e estáveis.
- Novo inimigo = nova entrada em `ENEMIES` + inclusão no `enemyPool` de uma região + sprite.

## 9. Salvamento local (Fase 2) — `src/save/`

- **Envelope** em `localStorage['ed.save']`: `{ format: 'endless-oath-save', schemaVersion, savedAt, gameVersion, payload: { state, settings } }`. O `state` é o `GameState` completo, incluindo RNG, `journeySeed`, recorde e pontos de atributo.
- **Validação em tempo de execução** (`validateState.ts`): números finitos e não negativos, limites (vida ≤ máxima, recorde ≥ andar, pontos ≤ concedidos pelo nível), ids de classe e inimigo conhecidos, uint32 no RNG. Nada vindo do disco chega ao motor sem passar por aqui, e um estado inválido nunca é gravado.
- **Migrações** (`migrations.ts`): um passo por versão do `GameState`, apenas aditivas. Versões futuras são recusadas sem ser alteradas.
- **V1.7 (estado v3):** o passo v2 → v3 cria `state.rpg`: itens, baús, runas, talentos, portais e prestígio. Mantém nível, XP e recorde, sem compensação. É idempotente, e `rpg/validate.ts` confere a camada RPG na carga. A sequência dos baús usa um RNG próprio (`loot.rngState`), separado do combate.
- **Backup:** antes de cada gravação, o save válido anterior é copiado para `ed.save.backup`. Na carga, a ordem é principal → backup → jogo novo. Um save principal ilegível é copiado para `ed.save.corrupt` e nunca é apagado automaticamente.
- **Falhas de armazenamento** (cota, modo privado, acesso bloqueado) não derrubam o jogo; aparecem no rodapé e nas Configurações.
- **Quando salva:** a cada 15 s; ao subir de nível ou de andar (intervalo mínimo de 3 s); ao distribuir pontos; em `pagehide` e em `visibilitychange` oculto; logo após carregar (o que consome o progresso offline).
- **Progresso offline** (`offline.ts`) roda antes de a interface existir, no mesmo `GameEngine.step`, então o renderer não recebe uma enxurrada de eventos.
- Preferências (qualidade, modo compacto) seguem nas chaves próprias; o envelope guarda uma cópia que só é restaurada se o navegador as perder.

## 10. Backend Cloudflare (Fase 7, parcial)

**Estrutura**
- `server/index.ts`: o Worker repassa `/api/*` a um único Durable Object (`GameStore`, nome `global`) com SQLite. O resto vem dos assets estáticos.
- `server/service.ts` (`GameService`): toda a regra; não depende do Cloudflare e é testado em `tests/online.test.ts` com um repositório em memória.
- `server/sqlRepo.ts`: as tabelas `players` (conta, hash da senha, save, colunas de resumo para a lista) e `sessions` (hash do token).
- `src/online/protocol.ts`: regras e tipos compartilhados por cliente e servidor.

**Rotas**
- Jogador: `POST /api/auth/register|login|logout`, `GET /api/me`, `PUT /api/save`.
- Administrador: `POST /api/admin/login`, `GET /api/admin/players?q=`, `GET|PUT /api/admin/players/:id`, `POST /api/admin/players/:id/reset|delete`. Reset e delete exigem o `RESET_PASSWORD` no corpo.

**Sincronização** (`src/online/client.ts`)
- O jogo continua local-first e envia o save a cada 30 s, ao salvar à força e ao sair.
- Cada edição do administrador incrementa `adminRevision`. Um envio com revisão antiga recebe 409 `admin-changed` com o save do servidor, e o jogo adota esse save e recarrega.
- Ao abrir, o jogo adota o save do servidor se a revisão do administrador mudou ou se o do servidor é mais novo.
- O servidor migra e valida todo save recebido (`validateGameState`) e recusa saves acima de 64 KB.

**Ainda não feito**
- O servidor ainda não recalcula a economia: ouro e XP enviados pelo cliente são aceitos se o save for válido.
- Rankings com dados validados.

## 11. Regras de código

1. TypeScript com tipagem rigorosa (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`).
2. Evitar `any`.
3. Evitar duplicação de lógica.
4. Funções pequenas e específicas.
5. Sem dependências circulares.
6. Interfaces e tipos compartilhados.
7. Separar configuração de implementação.
8. Testes para fórmulas e sistemas críticos.
9. Não remover funcionalidades existentes sem autorização.
10. Atualizar documentação quando a arquitetura mudar.
