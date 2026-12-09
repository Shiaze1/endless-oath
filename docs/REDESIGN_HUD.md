# Endless Oath — Redesign visual integrado (base 50f7ff5)

## Escopo
Alteração direta do projeto recebido, sem reconstruir o jogo. A referência visual é a segunda proposta aprovada de interface, adaptada à marca Endless Oath e aos dados que realmente existem na versão 0.3.0.

### Arquivos alterados
- `index.html`: estrutura da grade; barra de recursos; atalhos funcionais; painéis de equipamento e habilidades bloqueadas; crônica; ornamentos do menu e marca.
- `src/ui/styles.css`: camada final de estilos, responsividade, molduras ornamentadas, fundo, ícones, hierarquia, barras e controles.
- `src/ui/MenuSystem.ts`: uso dos ícones ilustrados na navegação; funcionalidades existentes mantidas.
- `src/ui/shell/Shell.ts`: abates e mortes lidos do GameState; tipos de slots com ilustrações decorativas bloqueadas.
- `src/main.ts`: apenas altura panorâmica do canvas na página desktop; nenhum algoritmo do motor ou renderer alterado.
- `src/ui/extraMenus.ts`: esclarecimento e bloqueio de botões de save enquanto não houver hooks do sistema de save.
- `public/assets/ui/oath/`: moldura 9-slice, ornamentos SVG, cenário do castelo, cabeçalho, decoração lateral, ícones e silhuetas de slots. Recortes das próprias artes do projeto e ornamentos novos. Não são sprites de personagens.

### Decisões
- A coluna de painéis inferiores pertence à mesma coluna do combate, eliminando o vazio provocado pela altura da coluna direita. Em telas menores a grade passa a uma coluna e o menu horizontal fica no topo.
- O HUD usa os mesmos bindings e estado do motor. Não há segunda simulação, moedas novas, inventário fictício, habilidades ativadas nem ranking fictício.
- As silhuetas dos slots representam seus tipos, não itens possuídos. As classes futuras permanecem bloqueadas; não alterar Nyra (arqueira), Selene (maga) ou Dárion (cavaleiro) nesta etapa.
- A página usa fontes locais do sistema (Georgia/Times/Segoe UI), sem enviar arquivos de fontes nem depender de serviços externos. A fonte bitmap do canvas permanece intacta.
- As seis texturas PNG de parallax da Amazônia (cinco originais + 03b) foram comparadas com as do ZIP original por SHA-256 e são idênticas. Todo código de core, combat, rendering, characters, classes, dungeon, progression e todos os testes originais permanecem idênticos.
- Nome ENDLESS OATH. O branding é composto em HTML/CSS, sem reutilizar logotipo de nome antigo.

## Validação executada
- TypeScript 5.8.3 global, `strict`, opções do tsconfig original, apenas `src` e um shim temporário de tipos Vite: aprovado sem erros. O projeto original declara versões diferentes; isto não substitui o typecheck oficial.
- Chromium headless, código real transpiling para bundle temporário inline e assets incorporados em data URIs exclusivamente para teste: carregamento do jogo, 14 botões laterais, leitura de HP e andar, controle de velocidade 4x, abrir Salão dos Imortais, fechar por Escape, alternar modo compacto, desktop 1648x928 e mobile 390x844 (sem overflow horizontal). Zero exceções JavaScript durante o ensaio. As imagens de validação foram capturadas do jogo executando e não são mockups gerados.
- A navegação HTTP local foi bloqueada pelo ambiente. `npm ci --offline` falhou por dependências ausentes no cache; `npm ci` com rede não concluiu. Não foi possível executar `npm test` e `npm run build` oficiais; os 77 testes mencionados são o relatório da base, não uma nova execução. Validar no ambiente do Claude antes de mesclar.
- Não foi realizado teste prolongado de 185 s, teste físico de mobile, persistência de localStorage nem deploy Cloudflare. Save local ainda pendente da Fase 2.

## Aplicar no repositório atual
O ZIP completo contém o projeto existente e a alteração integrada. Não contém node_modules, dist, .git ou arquivos de credenciais. Se houver commits posteriores a 50f7ff5, prefira o ZIP de patch visual: copie apenas seus arquivos para uma branch de integração, revise conflitos e preserve mudanças posteriores. Execute `npm ci`, `npm test`, `npm run build`, `npm run dev`. Compare visualmente o resultado com as capturas entregues. Não sobrescreva o motor nem o parallax; não ative funcionalidades futuras apenas para imitar a referência.

A reprodução é próxima, não pixel a pixel. A arte conceitual contém conteúdo inexistente e personagens não finalizados, por isso a implementação preserva o Guerreiro e Slime Verde atuais e usa apenas funcionalidades reais.
