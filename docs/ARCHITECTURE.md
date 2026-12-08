# ARCHITECTURE.md — Endless Dungeon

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
docs/                 Documentação oficial
src/
  core/               GameEngine, GameClock, EventBus, GameConfig, GameState, GameEvents, Random
  combat/             CombatEngine, DamageCalculator, Combatant, CombatTypes
  characters/         Stats (atributos compartilhados por todas as entidades)
  classes/            ClassTypes, classData (catálogo de classes)
  enemies/            EnemyTypes, enemyData (catálogo), EnemyFactory (escalonamento)
  dungeon/            Dungeon (andares, checkpoint), dungeonData (regiões)
  progression/        Experience (fórmula de XP), HeroStats (atributos finais)
  economy/            Wallet (ouro)
  rendering/          Renderer (Canvas), sprites (pixel art provisória), background
  ui/                 Hud (painéis HTML), styles.css
  main.ts             Inicialização e loop requestAnimationFrame
tests/                Testes Vitest
index.html
```

Pastas previstas e ainda não criadas (para não gerar arquivos vazios): `skills/`, `equipment/`, `inventory/`, `prestige/`, `offline/`, `saves/`, `public/assets/`, `functions/api/`, `migrations/`, `wrangler.toml`.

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
| ui | Painéis, HUD, interações |

## 5. Estado do jogo

`GameState` (src/core/GameState.ts) é a única fonte de verdade, tipada e versionada (`version`). Contém herói, carteira, masmorra, fase do combate, estatísticas e o estado do RNG (`rngState`, serializável). O estado é alterado apenas pelos sistemas do motor; renderização e UI somente leem.

## 6. Motor de combate

- `GameClock` converte tempo real em **passos fixos** (`GameConfig.simulationStep` = 1/20 s), multiplicados pela velocidade escolhida (1x/2x/4x) e com limite de recuperação por quadro. O dano nunca depende do FPS.
- `GameClock.simulate(segundos)` executa tempo exato sem limite — base para testes, simulação acelerada e progresso offline.
- `stepDuel` (combat/CombatEngine.ts) acumula tempo por combatente e resolve ataques quando o intervalo `1 / attackSpeed` é atingido.
- `GameEngine.step(dt)` é uma máquina de estados: `spawning → fighting → victory → spawning`, ou `fighting → defeat → (revive) → spawning`.
- O motor publica eventos (`GameEvents`) via `EventBus`. O `Renderer` apenas representa visualmente eventos já calculados.
- RNG determinístico (mulberry32) com estado no `GameState`: mesma semente ⇒ mesmos resultados.

## 7. Renderização

- Canvas 2D com resolução lógica 320×180, desenhado a 3× internamente com `imageSmoothingEnabled = false` e `image-rendering: pixelated` (pixels nítidos e texto legível).
- Sprites provisórios definidos como grades de caracteres + paleta (`rendering/sprites.ts`), pré-renderizados em canvases (versão normal e "flash" de dano). Serão substituíveis por sprite sheets em `public/assets` mantendo a interface `SpriteSheet`.
- Interface HTML/CSS para painéis. Lógica, renderização, entrada e estado separados.

## 8. Dados e configurações

- `core/GameConfig.ts`: passos, fases, tamanho dos andares, fórmulas de XP e escalonamento.
- `classes/classData.ts`, `enemies/enemyData.ts`, `dungeon/dungeonData.ts`: catálogos com IDs únicos e estáveis.
- Novo inimigo = nova entrada em `ENEMIES` + inclusão no `enemyPool` de uma região + sprite.

## 9. Salvamento local (Fase 2)

Camada de persistência independente: salvamento automático, carregamento, validação, versão, migração, tratamento de dados corrompidos, sem salvar estados intermediários inconsistentes. LocalStorage inicialmente.

## 10. Backend Cloudflare (Fase 7)

Workers (API), D1 (usuários, progresso, rankings, histórico), R2 (assets). O servidor valida operações sensíveis; não confiar em ouro, XP, recompensas ou equipamentos enviados pelo cliente; não expor segredos; rankings com dados validados.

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
