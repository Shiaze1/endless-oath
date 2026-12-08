# ROADMAP.md — Endless Dungeon

Legenda: ✅ concluído · 🔶 parcial / provisório · ⬜ pendente

## Fase 0 — Preparação ✅

Objetivo: criar a base do projeto.

- ✅ Criar projeto Vite.
- ✅ Configurar TypeScript (modo estrito).
- ✅ Configurar estrutura de pastas.
- ✅ Configurar scripts (`dev`, `build`, `typecheck`, `test`).
- ✅ Configurar testes (Vitest).
- ✅ Criar documentação.
- ✅ Criar primeira execução local.

Critério de conclusão: projeto executável, organizado e sem erros.

## Fase 1 — Primeiro combate ✅

Objetivo: construir o primeiro loop jogável.

- ✅ Criar tela principal.
- ✅ Criar cenário de masmorra.
- ✅ Criar sprite provisório do Guerreiro.
- ✅ Criar primeiro inimigo (Slime Verde).
- ✅ Implementar barras de vida.
- ✅ Implementar combate automático.
- ✅ Implementar cálculo de dano.
- ✅ Implementar velocidade de ataque.
- ✅ Implementar morte do inimigo.
- ✅ Implementar morte do personagem.
- ✅ Implementar retorno ao checkpoint.
- ✅ Implementar ouro.
- ✅ Implementar experiência.
- ✅ Implementar avanço de andar.

Critério de conclusão: jogador consegue entrar, combater, vencer, perder e continuar jogando.

## Adendo V1.1 — Direção visual ✅

- ✅ Área de jogo persistente (faixa de combate fixa + dock).
- ✅ HUD compacta integrada ao cenário.
- ✅ Menus expansíveis (8) com ícones pixel art e tooltips.
- ✅ Grade visual de inventário (vazia até a Fase 3).
- ✅ Personagem composto por camadas de equipamento.
- ✅ Fonte bitmap e ícones próprios; nenhum emoji.
- ✅ Layout responsivo.

## V1.5 — Sistema ambiental e parallax (Floresta Amazônica, andares 1–50) ✅

- ✅ Parallax de 5 camadas integrado com os PNGs originais intactos (hashes verificados) e fatores oficiais.
- ✅ Repetição da cabana corrigida com recortes virtuais; cabana como ponto de interesse único do início; retorno configurável (desligado).
- ✅ Câmera de mundo derivada do progresso; LandmarkManager e decorações determinísticos.
- ✅ Vida ambiente (folhas, pólen, borboletas, pássaros, libélulas, água, chuva, vaga-lumes, corrupção) com pools e agendador central.
- ✅ Dia virtual, clima (limpo, chuva, névoa), pôr do sol, noite, névoa matinal, corrupção inicial.
- ✅ 4 fases da Amazônia com transição gradual.
- ✅ Qualidade off/low/medium/high e movimento reduzido.
- ⬜ Arte pendente: camada intermediária só de natureza, cabana separada, fauna em sprite, pontos de interesse raros, decorações (ver ENVIRONMENT.md §8).

## Fase 2 — Personagem e progressão ⬜

- 🔶 Sistema de nível (subida de nível automática já existe — ver GAME_BALANCE §3).
- 🔶 Sistema de experiência (fórmula implementada).
- 🔶 Atributos (estrutura completa; crescimento automático provisório por classe).
- ⬜ Pontos de atributo.
- ⬜ Melhorias.
- 🔶 Interface de personagem (menu Personagem existe, somente leitura).
- ⬜ Salvamento local.
- ⬜ Carregamento de progresso.
- ⬜ Testes de progressão.

Critério de conclusão: personagem consegue evoluir e manter seu progresso após fechar o navegador.

## Fase 3 — Equipamentos ⬜

Categorias · raridades (tabela e cores prontas) · geração de atributos · inventário · equipar · desequipar · comparação · venda · recompensas · interface visual.

Critério: equipamentos modificam corretamente os atributos do personagem e permanecem salvos.

## Fase 4 — Classes e habilidades ⬜

Guerreiro · Mago · Arqueiro · Assassino · desbloqueios · troca de classe · habilidades ativas · habilidades passivas · recargas · efeitos · interface de habilidades.

Critério: cada classe possui identidade de combate e suas habilidades funcionam corretamente.

## Fase 5 — Masmorra e conteúdo ⬜

Catálogo de inimigos · elites · chefes · regiões · escalonamento · tabelas de recompensa · marcos · desbloqueios de conteúdo.

Critério: a progressão da masmorra funciona de forma consistente e expansível.

## Fase 6 — Sistemas avançados ⬜

Prestígio · moeda especial · melhorias permanentes · especializações · equipamentos míticos · equipamentos ancestrais · efeitos exclusivos · conquistas · estatísticas · progresso offline.

Critério: o jogo possui sistemas de longo prazo além da progressão básica.

## Fase 7 — Cloudflare ⬜

Pages · Workers · D1 · autenticação · API de salvamento · sincronização · validação de dados · rankings · domínio · testes de segurança.

Critério: jogadores conseguem acessar suas contas e manter o progresso na nuvem.

## Fase 8 — Polimento e produção ⬜

Animações · interface · responsividade · otimização de renderização · testes de salvamento · testes de progresso offline · correção de bugs · balanceamento · testes em dispositivos · lançamento.

Critério: versão estável e pronta para receber jogadores.

## Regra de avanço

Não iniciar uma fase nova enquanto houver erros críticos na fase atual. É permitido preparar estruturas futuras, mas não implementar funcionalidades fora de escopo sem aprovação.
