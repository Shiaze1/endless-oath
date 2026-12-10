# CHANGELOG

## [Não lançado]

### Adicionado — V1.10 (horda de inimigos)
- **Enxame com ritmo**:
  - 4 ondas de 3 inimigos e um líder por andar (o chefe a cada 10); todo inimigo em campo ataca;
  - tempo do andar cresce com o ritmo, e estourar só recomeça o andar;
  - XP e ouro por ponto de vida iguais aos do formato antigo;
  - Chuva de Sombras e Colapso Astral acertam os outros inimigos.
  - Detalhes e simulação em `docs/V1_10_HORDA.md`.
- **4 inimigos novos da Amazônia**, em pixel art original: Larva-de-Cipó (lacaio), Sapo-Flecha Corrompido (ágil), Besouro-Couraça (blindado) e Macaco-Uivador Sombrio (bruto).
- **Combate**:
  - inimigos em fila, que avançam quando o da frente cai;
  - chefe desenhado maior;
  - o HUD mostra a onda atual, o tempo do andar e quantos inimigos esperam atrás do alvo;
  - aviso "TEMPO ESGOTADO".
- `npm run sim:horde`: simulador da horda com o motor real.

### Adicionado — V1.9 (Selene HD e efeitos das habilidades)
- **Selene, a Arquivista do Vazio**: prancha HD em `hero.mage`, aprovada pelo jogador e **jogável** no menu Heróis.
  - Na primeira vez em campo entra no nível do herói em campo, como a Nyra.
  - 384×224 por célula, pivô 144,184, corpo 140 px, os mesmos valores do pacote. Origem em `art-source/selene-v1.9/`.
  - Retrato e corpo inteiro nas telas.
  - Ataque básico com orbe arcano saindo do cristal do cajado.
  - O painel Atributos mostra Poder mágico quando a Maga está em campo.
- **Efeitos das 15 habilidades** (atlas de 12 quadros 256×192 e ícone 64 px, em `public/assets/rpg/skills/`):
  - ligados por ID em `src/rpg/visual/skillVisuals.ts` e desenhados por `src/rendering/effects/skillVfx.ts`;
  - nascem do evento `skill:cast`; os sustentados duram exatamente o status real (barreira, lentidão, marca, sangramento, esquiva, redução de dano), sem empilhar;
  - projéteis somem no impacto; a Retaliação aparece só quando o bloqueio devolve o golpe;
  - tudo some ao trocar de alvo, de herói, ao morrer ou reviver; movimento reduzido deixa os efeitos mais discretos.
  - Teste novo: mesma semente e mesmo tempo dão exatamente o mesmo jogo com os efeitos ligados ou desligados.
- **Barra de habilidades do HUD**:
  - mostra as habilidades reais do herói em campo, com ícone, véu de recarga, aviso de falta de mana e tooltip;
  - o painel Habilidades deixou de dizer "Fase 4 em breve".

### Adicionado — V1.8 (arte RPG)
- **319 assets em pixel art de verdade** (`public/assets/rpg/`), redesenhados a partir das 4 pranchas, que ficam guardadas em `art-source/rpg-v1.8/` e não são servidas:
  - grade nativa de 32 px (baús em 48 px), exportada em escala inteira e exibida com `image-rendering: pixelated`;
  - 80 equipamentos e 96 armas em 13 arquétipos (escudo, maça, espadão, varinha, cetro, arco curto e recurvo autorais);
  - 14 baús (fechado e aberto), 46 runas, 64 talentos e 7 molduras de raridade.
- **Inventário**: a arte do item vem do manifesto por arquétipo + raridade + semente, sem mudar o save nem os IDs.
  - O mesmo item mostra sempre o mesmo desenho.
  - Moldura de raridade com forma de canto própria por raridade.
- **Câmara do Saque**:
  - a abertura mostra o baú da raridade aberta, que treme, abre e solta um clarão;
  - "Pular Animação" e movimento reduzido continuam valendo;
  - todos os ícones de baú usam a arte nova.
- **Talentos, 15 habilidades e runas da conta** com ícones novos, mapeados por ID em `src/rpg/visual/nodeArt.ts`. Os 39 nós sem desenho próprio seguem no legado e estão listados em `docs/V1_8_ICONES_FALTANTES.md`.
- **Revisão do Diretor de Arte** aplicada (`docs/V1_8_DIRECAO_DE_ARTE.md` §10). Capturas e comparações antes/depois em `docs/screenshots/v1_8/`.

### Adicionado — V1.8 (heróis)
- **Nyra jogável e troca de herói** (menu **Heróis**, antes "Classes"):
  - Dárion e Nyra ficam desbloqueados, inclusive em saves antigos. Selene continua bloqueada até ter prancha de combate.
  - Cada herói guarda o próprio nível, XP, pontos de atributo, equipamento, talentos e habilidades.
  - Andar, recorde, ouro, baús, runas e prestígio são da conta.
  - Na primeira vez em campo, o herói chega no nível de quem sai, com os pontos de atributo desse nível livres.
  - Trocar recomeça a luta do andar atual, sem recompensa nem perda.
- A prancha da Nyra foi aprovada e passa a ser usada em combate sempre que ela está em campo.
- HUD, Personagem, Equipamentos e Habilidades mostram o herói em campo (nome, retrato aprovado, habilidades reais), não mais o sprite procedural do Guerreiro.

### Corrigido — V1.8
- **Dárion HD em jogo**: a prancha HD do Dárion estava como candidata e só carregava com `?sheets=candidate` ou `?hero=darion`. Sem esses parâmetros, o combate mostrava o cavaleiro procedural antigo. A prancha foi aprovada e agora carrega sempre para o Guerreiro. 

### Adicionado — V1.7 (expansão RPG)
- **Camada RPG** (`src/rpg/`), com estado do jogo v3 e migração idempotente dos saves atuais:
  - itens em 7 raridades, com afixos, nível de item e arquétipos de arma;
  - baús por faixa de andar e pity;
  - Cubo Arcano (síntese de 9 itens → 1 da raridade seguinte);
  - Árvore de Runas da conta, permanente;
  - Árvores de Talentos e habilidades ativas por herói;
  - portais com 7 atos, dificuldades e prestígio;
  - composição de atributos com origem de cada bônus.
- **Sete telas novas** reproduzindo as artes da V1.7 em componentes HTML/CSS/TypeScript reutilizáveis (`src/ui/v17/`), com versão para celular:
  - Inventário do Herói;
  - Árvore de Runas;
  - Talentos;
  - Cubo Arcano;
  - Portais do Infinito;
  - Câmara do Saque;
  - Status do Herói.
  Abrem pelo HUD ou pelo link `#tela=<id>`.
- Nível máximo inicial **101**.
- Decisões de balanceamento registradas em `docs/V1_7_DECISOES.md`.
- `tools/shots/` com seed de save e capturas automáticas (desktop e celular) de todas as telas.

### Adicionado
- **Contas de jogador:**
  - "Entrar" e "Criar conta" com apelido e senha na primeira visita ou em Configurações → Conta;
  - quem prefere pode jogar sem conta;
  - ao criar a conta, o progresso do navegador vira o progresso da conta;
  - o save sincroniza com o servidor a cada 30 s e ao sair.
- **Painel do administrador** em `/admin`:
  - lista todos os jogadores, com busca e ordenação;
  - edita conta, progresso, atributos, masmorra e estatísticas, ou o save inteiro em JSON;
  - "Redefinir progresso" e "Excluir jogador" pedem a senha de redefinição, separada da senha do painel;
  - o jogo do jogador adota a edição e avisa.
- Servidor no mesmo Worker: API `/api/*`, Durable Object com SQLite, senhas com PBKDF2 e sessões com hash. Exige os segredos `ADMIN_PASSWORD` e `RESET_PASSWORD` (ver `docs/DEPLOY.md`).
- **Tiros e golpes saindo dos personagens:**
  - a Nyra dispara a flecha do arco no quadro em que a corda solta;
  - o Dárion lança uma onda de corte dourada no arco da espada;
  - nos acertos críticos: flecha sombria (Nyra) ou Onda do Juramento (Dárion), com a animação de habilidade;
  - o dano, o brilho, a pose do alvo e a morte aparecem quando o efeito chega. A simulação não muda.
- **Todas as animações das pranchas em uso:**
  - corrida no começo do caminho entre os encontros e caminhada no fim;
  - defesa nos golpes fracos;
  - habilidade nos críticos;
  - esquiva nos desvios.
- **Dárion HD, candidato** a herói da classe inicial (`?sheets=candidate` ou `?hero=darion`). Atlas de 3072×2464 em células de 384×224, com corpo de 140 px. A configuração segue o manifesto do pacote, e o pacote original fica em `art/darion_hd/`. O Guerreiro procedural continua sendo o padrão até a aprovação.
- **Nyra, a Ceifadora das Sombras, em prévia no jogo** (`?hero=nyra`). É uma prancha candidata recortada à mão da prancha conceitual e montada na prancha padrão 192×192, com idle, andar, corrida, disparo, habilidade, defesa, esquiva, dano e morte. Só muda o visual: a classe jogada, os números e o save continuam os mesmos. A prancha técnica continua necessária.
- `tools/concept_to_sheet.py` e `tools/specs/`: montam a prancha padrão a partir de poses indicadas à mão. Aceitam fundo escuro ou cor-chave (magenta), usam escala única, pés no pivô e geram PNG indexado e imagem de revisão.
- O herói mostra a animação de esquiva quando desvia, se a prancha tiver esse quadro.

### Corrigido
- Pranchas: a morte toca até o último quadro. O herói fica caído até voltar, e os inimigos esmaecem depois da animação. Saiu o avanço duplo no ataque, já que os quadros têm o próprio passo.

## [0.4.0] — V1.6 (Endless Oath, redesign do HUD e Fase 2)

### Alterado
- **Rebranding oficial: ENDLESS OATH** (antes "Endless Dungeon"), Dark Fantasy Idle RPG. Logotipo em texto, título e metas da página, slogans, `package.json`, README e documentos. Identificadores internos (`ed-*`, `ed.*`, `src/dungeon/`) e usos mecânicos de "Masmorra" mantidos. Ver `docs/BRAND.md`.

### Adicionado
- **Fase 2:**
  - save local versionado com validação, migração, backup e autosave;
  - pontos de atributo (3 por nível) com distribuição na tela de Personagem;
  - progresso offline a 1× com limite de 8 h e resumo único.
- Redesign visual do HUD entregue (integrado sem reinterpretação; ver `docs/REDESIGN_HUD.md`).
- Nomes dos heróis: Dárion (Cavaleiro), Selene (Maga), Nyra (Ceifadora/Arqueira).
- Estrutura de pranchas de personagens: manifesto por personagem, prancha padrão 192×192 (8×11), validação (tamanho, SHA-256, pivô, escala 126–144 px), cadeia de substituição de animações, modo `?sheets=candidate` e slots para Guerreiro, Ceifadora (conceito), Mago, Assassino e Slime Verde. Sprites procedurais continuam até a aprovação. Ver `docs/CHARACTERS.md`.
- Shell RPG escuro com HUD no DOM (`HudViewModel` puro), patentes cosméticas, Salão dos Imortais, configurações e modo compacto.
- Camada candidata 03b (natureza) no plano 0,35 da Amazônia, depois da cabana.
- Aviso de nova patente (toast clicável que abre o Salão dos Imortais, anunciado em `aria-live`).
- Deploy no Cloudflare Pages: `public/_headers` (CSP e cache), `.node-version` e `docs/DEPLOY.md`.

### Corrigido
- Paisagem 844×390: a base do canvas ficava fora da tela no redesign (regra para alturas ≤ 460 px).
- Acessibilidade: auditoria axe com 0 violações (h1, banner duplicado, atributos ARIA dos medidores e slots).

### Desempenho
- Benchmark de 185 s: p50 16,70 ms, p95 16,80 ms, heap 3,4 → 3,7 MB, 347 nós DOM, 0 erros. Houve um pico isolado de 133 ms, não reproduzível (ver `docs/ENVIRONMENT.md` §6).

## [0.3.0] — V1.5 (sistema ambiental, parallax e progressão visual)

### Adicionado
- Mapa 01 **Floresta Amazônica** (andares 1–50): parallax de 5 camadas com os PNGs originais (2124×360, chão 300, fatores 0,05/0,15/0,35/1,00/1,20), sem alteração de pixels — hashes SHA-256 conferidos em teste.
- `src/rendering/environment/`: EnvironmentRenderer, EnvironmentDirector, WorldCamera, LandmarkManager, ProceduralDecorationSystem (LRU), AmbientLifeSystem (pools + agendador), WeatherSystem, Lighting, EnvironmentTransition, AssetLibrary; configurações por dados em `config/`.
- 4 fases (Amazônia Viva, Mata Profunda, Mata Esquecida, Fronteira Perdida) com transição gradual de 2 andares.
- Dia virtual (amanhecer, dia, pôr do sol, noite), clima determinístico (limpo, chuva, névoa) adiado durante o combate, períodos de tranquilidade, corrupção inicial.
- Vida ambiente procedural: folhas, pólen, borboletas, pássaros distantes, libélulas, brilho e spray da água (posições reais), chuva com respingos, umidade, vaga-lumes, partículas de corrupção, raios solares e faixas de névoa.
- Qualidade do ambiente off/low/medium/high (menu Masmorra, `?ambient=`, `localStorage`), padrão reduzido com `prefers-reduced-motion`.
- `GameState.journeySeed` (semente visual separada do RNG de combate).
- `docs/ENVIRONMENT.md`, capturas em `docs/screenshots/v1.5/`, 25 novos testes.

### Corrigido
- Repetição da cabana/píer/canoa: a camada 3 deixa de ser um loop e passa a usar recortes virtuais; a cabana é um ponto de interesse único no início da jornada (reaparição configurável, desligada por padrão).

### Alterado
- Faixa de combate: altura lógica 90 (chão 75 = 300/4), largura até 720, escala escolhida para manter a arte nítida e respeitar a altura da tela.
- Cenário procedural de masmorra mantido apenas como fallback se a arte não carregar.
- Região inicial renomeada para Floresta Amazônica; regiões futuras atualizadas.

## [0.2.0] — Adendo V1.1 (direção visual)

### Alterado
- Apresentação reconstruída como **área de jogo persistente**: faixa de combate fixa no rodapé + dock de menus; painéis laterais permanentes removidos.
- HUD movida para dentro do canvas: painéis de herói e inimigo, placa de andar com marcadores e ouro, feed de recompensas.
- Cenário de masmorra refeito em tile contínuo (estandartes, correntes, tochas animadas) que rola enquanto o herói caminha entre encontros.
- Guerreiro redesenhado em estilo pequeno/expressivo e composto por camadas (corpo, armadura, elmo, espada, escudo), com animação de caminhada.

### Adicionado
- Fonte bitmap 3×5 original com acentos do português.
- Conjunto de ícones pixel art originais (menus, HUD, slots de equipamento, cadeado, moeda, etc.).
- 8 menus expansíveis (Personagem, Equipamentos, Inventário, Habilidades, Classes, Masmorra, Estatísticas, Prestígio) com tooltips; conteúdo de fases futuras exibido como bloqueado.
- Efeitos: corte de espada, texto de esquiva, crítico ampliado, faixa de nível.
- Tabela de raridades com cores oficiais (estrutura para a Fase 3); prévias de classes bloqueadas; regiões futuras e intervalo de chefes como dados.
- `docs/VISUAL_DIRECTION.md`; 8 novos testes (fonte, viewport, integridade das camadas, raridades).


## [0.1.0] — Fases 0 e 1

### Adicionado
- Projeto Vite + TypeScript estrito + Vitest; scripts `dev`, `build`, `typecheck`, `test`.
- Documentação oficial em `docs/`.
- Núcleo: `GameEngine` (máquina de estados do loop), `GameClock` (passo fixo, velocidades 1x/2x/4x), `EventBus` tipado, `GameConfig` central, `GameState` versionado, RNG determinístico serializável.
- Combate automático independente do Canvas: velocidade de ataque, dano com mitigação por defesa, críticos, esquiva, morte de entidades.
- Guerreiro (classe inicial) e Slime Verde (primeiro inimigo) orientados por dados.
- Masmorra: 5 inimigos por andar, avanço de andar, recorde, região inicial (então “Catacumbas”), retorno ao início do andar ao morrer.
- Ouro, experiência e subida de nível com crescimento automático provisório.
- Renderização pixel art: cenário de masmorra com tochas, sprites provisórios, animações de ataque/dano/morte/surgimento, barras de vida, números flutuantes, indicador de crítico, partículas e faixas de andar/derrota.
- HUD: andar, recorde, região, progresso do andar, ouro, HP, XP, atributos, estatísticas e registro de recompensas.
- 21 testes (dano, XP, atributos, escalonamento, masmorra, relógio, motor, determinismo, morte/checkpoint).

### Decisões de implementação (sujeitas à aprovação da direção)
- Crescimento automático de atributos por nível (provisório até os pontos de atributo da Fase 2).
- Atributos provisórios definidos: Defesa mágica inicial do Guerreiro (2) e escalonamento de defesa dos inimigos (1,06^(f-1)).
- Restauração de vida ao concluir andar.
