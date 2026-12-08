# CHANGELOG

## [0.1.0] — Fases 0 e 1

### Adicionado
- Projeto Vite + TypeScript estrito + Vitest; scripts `dev`, `build`, `typecheck`, `test`.
- Documentação oficial em `docs/`.
- Núcleo: `GameEngine` (máquina de estados do loop), `GameClock` (passo fixo, velocidades 1x/2x/4x), `EventBus` tipado, `GameConfig` central, `GameState` versionado, RNG determinístico serializável.
- Combate automático independente do Canvas: velocidade de ataque, dano com mitigação por defesa, críticos, esquiva, morte de entidades.
- Guerreiro (classe inicial) e Slime Verde (primeiro inimigo) orientados por dados.
- Masmorra: 5 inimigos por andar, avanço de andar, recorde, região Catacumbas, retorno ao início do andar ao morrer.
- Ouro, experiência e subida de nível com crescimento automático provisório.
- Renderização pixel art: cenário de masmorra com tochas, sprites provisórios, animações de ataque/dano/morte/surgimento, barras de vida, números flutuantes, indicador de crítico, partículas e faixas de andar/derrota.
- HUD: andar, recorde, região, progresso do andar, ouro, HP, XP, atributos, estatísticas e registro de recompensas.
- 21 testes (dano, XP, atributos, escalonamento, masmorra, relógio, motor, determinismo, morte/checkpoint).

### Decisões de implementação (sujeitas à aprovação da direção)
- Crescimento automático de atributos por nível (provisório até os pontos de atributo da Fase 2).
- Atributos provisórios definidos: Defesa mágica inicial do Guerreiro (2) e escalonamento de defesa dos inimigos (1,06^(f-1)).
- Restauração de vida ao concluir andar.
