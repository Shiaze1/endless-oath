# ENVIRONMENT.md — Sistema ambiental, parallax e progressão visual (V1.5)

Mapa 01 — **Floresta Amazônica** (andares 1–50). Código em `src/rendering/environment/`.

## 1. Auditoria do parallax

| Camada | Arquivo | Fator | Modo |
|---|---|---|---|
| Horizonte | `01_horizonte.png` | 0,05 | loop |
| Fundo profundo | `02_fundo_profundo.png` | 0,15 | loop (contém a água e as cachoeiras) |
| Cenário intermediário | `03_cenario_intermediario.png` | 0,35 | **segmentos** (recortes virtuais) |
| Terreno | `04_terreno.png` | 1,00 | loop |
| Primeiro plano | `05_primeiro_plano.png` | 1,20 | loop |

- Texturas de 2124×360 com chão em y = 300. Os fatores e as dimensões oficiais foram mantidos e têm teste automático.
- **Divergência registrada:** o repositório não continha a integração da V1.4; havia apenas o laboratório do pacote `Amazonia_Parallax_V1_4.7z`. A base foi integrada seguindo o renderizador de referência do pacote: offset = câmera × fator, escala única = altura do canvas ÷ 360 e `imageSmoothingEnabled` desligado. A suavização só é ativada quando a escala fica abaixo de 1, em telas muito pequenas.
- **Escala lógica:** a faixa de combate passou de 96 para 90 px lógicos, com o chão em 75 (= 300 ÷ 4). 1 px lógico = 4 px de arte. `computeViewport(largura, dpr, alturaMáx)` prefere escalas em que k = escala·dpr/4 seja inteiro (pixels nítidos) e respeita a altura disponível (celular em paisagem). Personagens, HUD e combate não foram alterados.

### PNGs preservados (SHA-256)

Os hashes foram comparados em três pontos: arquivo original do pacote, `public/` e `dist/`. Há também o teste `tests/environment.test.ts`, que roda a cada `npm test`.

```
41aad71c02f91a70b4a0bf9de057b692fc6b1b19df488067fb79dfb0f8480a52  01_horizonte.png
b1ed552b31967b050ee4e6385b4c3ac822733e1a3283b8f972fcf9056c1e1553  02_fundo_profundo.png
082db0cbf0f742b1b1c40ae1df571725671fc02d90c5797ec6912c49cb77695b  03_cenario_intermediario.png
bda08803f1fac9b1cf62dbad37ed33a7406535f72b0f0d241312aa5a378d313d  04_terreno.png
dea6a1aa2fcf9ada8eed053d5ff6c6e9cc70762b638f31adad41a8214059ef48  05_primeiro_plano.png
```

Nenhum pixel foi alterado: nada foi redimensionado, recolorido ou espelhado em arquivo. Os efeitos de luz e clima são aplicados em tempo de desenho e não são gravados nas texturas.

## 2. Correção da cabana

**Problema.** A camada 3 em loop repetia a cabana, o píer e a canoa a cada 2124 ÷ 0,35 ≈ 6069 px de mundo.

**Análise da camada 3.**
- A única faixa de colunas totalmente transparentes é 1247–1433.
- A cabana está entrelaçada com a copa da árvore e os arbustos, então não existe recorte retangular que separe a cabana do restante.
- Nenhuma coluna fica escondida atrás do terreno: o terreno só é opaco a partir da linha 302, e a camada 3 desce até a linha 281.
- Por isso a camada 3 **não tem segmentos naturais seguros**. `AMAZONIA_NATURAL_SEGMENTS` está vazio e essa limitação está declarada.

**Solução** (`drawImage` com retângulo de origem; o PNG não é modificado):
- `mid_special_start` corresponde ao intervalo [0, 1247) da camada 3. É desenhado uma única vez, na coordenada de mundo 0, que é o início da jornada. É o ponto de interesse `cabana_ribeirinha_inicio`, único e persistente: ao voltar a câmera, ele reaparece exatamente no mesmo lugar.
- `mid_special_full` vai de [1434 → 2124) e continua em [0 → 1247). É um recorte contínuo com bordas limpas dos dois lados, usado pelo ponto de interesse configurável `cabana_ribeirinha_retorno`.
  - Vem **desativado por padrão** (`enabled: false`).
  - Quando ativado: slot de 60 000 px, probabilidade 0,5, distância mínima de 40 000, no máximo 3 aparições, andares 2–10.
- Fora dos segmentos especiais, a camada 3 simplesmente não é desenhada. A transparência resultante é legítima, porque horizonte, fundo profundo (floresta e cachoeiras), terreno e primeiro plano cobrem toda a cena. As capturas em `docs/screenshots/v1.5/posicoes_camera.jpg` mostram isso nas posições 0, 600, 1800, 4000, 10 000, 60 000 e 1 000 000.
- **Para enriquecer:** uma camada intermediária apenas com natureza, ou a cabana como sprite separado (ver §8).

## 3. Arquitetura

```
EnvironmentRenderer (DOM / Canvas)
 ├─ AssetLibrary              carrega só os assets marcados como disponíveis e confere as dimensões
 ├─ WorldCamera               posição de mundo derivada do progresso (andar, abates); anda só para frente, reposiciona ao reviver
 ├─ EnvironmentDirector       bioma, fase com transição gradual, clima, hora virtual, tranquilidade, qualidade
 │   ├─ EnvironmentTransition blendForProgress + VisualSmoother
 │   ├─ WeatherSystem         janelas determinísticas por semente; adia mudanças durante o combate
 │   └─ Lighting              quadros-chave de hora + clima + corrupção → LightingState
 ├─ LandmarkManager           pontos de interesse determinísticos (únicos, por slot, distância mínima, máximo de aparições)
 ├─ ProceduralDecorationSystem decorações por segmento de 1024 px, cache LRU de 48
 └─ AmbientLifeSystem         emissores e agendador central de eventos, pools fixos
```

- A coordenada de mundo vem de `worldXForProgress(andar, abates) = ((andar−1)·5 + abates)·120`. Não há nada a salvar: o mesmo progresso sempre gera a mesma paisagem.
- O ambiente lê o estado do jogo mas nunca escreve nele. Há um teste confirmando que a simulação do jogo fica idêntica com e sem o ambiente.
- A semente da jornada é `GameState.journeySeed`, separada do RNG de combate.

### Ordem de renderização

1. Horizonte
2. Fundo profundo
3. Ambiente de fundo: brilhos na água, spray das cachoeiras, pássaros distantes, libélulas
4. Camada 3 (segmentos e pontos de interesse)
5. Raios solares, faixas de névoa
6. Ambiente intermediário: pólen, vaga-lumes, partículas de corrupção, borboletas, umidade
7. Terreno, decorações, luz ambiente (multiply), brilho do pôr do sol, névoa clara
8. Personagens
9. Golpes
10. Primeiro plano e decorações de primeiro plano
11. Ambiente de primeiro plano: folhas, respingos de chuva
12. Ambiente de tela: chuva, tom de tela, vinheta de corrupção
13. Indicadores de combate (partículas e números)
14. HUD e banner

## 4. Fases, clima e horário

| Fase | Andares | Natureza | Mistério | Corrupção | Fauna | Clima (limpo/chuva/névoa) |
|---|---|---|---|---|---|---|
| Amazônia Viva | 1–10 | 0,95 | 0,10 | 0,05 | 1,0 | 75/15/10 |
| Mata Profunda | 11–25 | 0,75 | 0,40 | 0,10 | 0,8 | 50/25/25 |
| Mata Esquecida | 26–40 | 0,45 | 0,65 | 0,35 | 0,5 | 45/20/35 |
| Fronteira Perdida | 41–50 | 0,25 | 0,85 | 0,60 | 0,3 | 45/25/30 |

- **Transição:** a mistura começa 2 andares antes da fronteira (`PHASE_BLEND_FLOORS`) e é suavizada no tempo (constante de 3 s). Exemplo medido na fronteira 10→11, com o par natureza/corrupção:

  | Andar | Natureza | Corrupção |
  |---|---|---|
  | 9 | 0,95 | 0,05 |
  | 10 | 0,85 | 0,08 |
  | 10,5 | 0,78 | 0,09 |
  | 11 | 0,75 | 0,10 |

- **Dia virtual:** 24 minutos de jogo, começando às 9h. Os momentos são amanhecer (com névoa matinal), dia, pôr do sol (com brilho) e noite (escurecimento multiply e vaga-lumes).
- **Clima:**
  - Janelas de 300 s, mistura de 10 s.
  - Uma troca é adiada enquanto houver combate, por até 25 s.
  - Períodos de tranquilidade em janelas de 120 s reduzem a fauna e as partículas.
- **Corrupção inicial:** um tom violeta leve, mais partículas e uma vinheta a partir da Mata Esquecida. Nos andares iniciais quase não há corrupção, e isso é testado.

## 5. Configurações disponíveis (`src/rendering/environment/config/`)

| Arquivo | Conteúdo |
|---|---|
| `amazonia.config.ts` | textura, camadas e fatores, segmentos, água e cachoeiras (posições reais na camada 2), fases |
| `weather.config.ts` | quadros-chave do dia, climas, tom de corrupção, duração do dia, janelas de clima |
| `ambient.config.ts` | eventos com intervalo mínimo e máximo: folhas 4–12 s, borboletas 15–35 s, pássaros 30–90 s, libélulas 30–90 s, araras 60–180 s, tucanos 90–240 s, capivaras 180–480 s, macacos 180–420 s; e os emissores |
| `landmarks.config.ts` | os 2 pontos de interesse da cabana e 12 pontos de interesse raros (decorativos) |
| `decorations.config.ts` | 6 decorações procedurais |
| `quality.config.ts` | os níveis off, low, medium e high |
| `assets.config.ts` | metadados de todos os assets: dimensões, quadros, origem, profundidade, bioma, disponibilidade, sha256 |
| `biomes.ts` | registro de biomas. Um bioma novo é uma nova entrada; os andares acima de 50 mantêm a Amazônia até o próximo mapa existir |

**Qualidade:**
- Pode ser escolhida no menu Masmorra → Ambiente, pelo parâmetro de URL `?ambient=off|low|medium|high` ou pelo valor salvo em `localStorage` (`ed.ambientQuality`).
- Padrão: alta no desktop, média em telas de toque, baixa com `prefers-reduced-motion`.

**Depuração:** `?envdebug` expõe `window.__envDebug`, com câmera, clima, hora, progresso, qualidade e estatísticas. Só existe com o parâmetro.

## 6. Desempenho

- **Pools fixos:** 320 partículas e 14 agentes, alocados uma vez. Os tetos por qualidade são 0/60/160/320 partículas e 0/4/8/14 agentes. Há culling fora da tela. Os gradientes ficam em cache e são recriados só ao redimensionar.
- **Sem DOM por quadro.** A animação e o ambiente param com a aba oculta (`visibilitychange` e `requestAnimationFrame`).
- **Pendência honesta:** ao nascer, as partículas usam objetos literais temporários, e `loopTilePositions` cria um array pequeno por camada. Isso gera pouco lixo, sem crescimento de memória medido.
- **Precisão:** as coordenadas são `number` (double). As posições foram testadas com câmera em 4,25 milhões e em 1 bilhão, com cobertura contínua e posições inteiras.

**Medição real** no Chromium headless deste ambiente (1280×800, qualidade alta, velocidade 4×, jogo progredindo de verdade):

| Medida | Valor |
|---|---|
| Duração | **185 s** reais, ≈ 12 min de jogo |
| Amostras | 37 janelas de 120 quadros |
| Quadro p50 | 16,70 ms |
| Quadro p95 | 16,75 ms |
| Pior quadro | 16,8 ms (60 fps estáveis, limitado pelo vsync) |
| Heap JS | 10,0 MB no início e no fim (sem crescimento) |
| Erros no console | 0 |

**Sessão longa simulada (teste):** 2 h de jogo passando por todas as fases, sem nunca exceder os tetos dos pools.

Esses números vêm de um headless em servidor. Não foram feitas medições em dispositivos móveis físicos.

**Medição V1.6** (mesmo método e ambiente, agora com o shell DOM do redesign, save automático e toast de patente ativos):

| Medida | V1.5 | V1.6 |
|---|---|---|
| Duração | 185 s | 185 s |
| Quadro p50 | 16,70 ms | 16,70 ms |
| Quadro p95 | 16,75 ms | 16,80 ms |
| Pior quadro | 16,8 ms | 133,3 ms (pico isolado, ver abaixo) |
| Heap JS | 10,0 MB | 3,4 → 3,7 MB (máx. 5,4 MB, sem crescimento sustentado) |
| Nós DOM | — | 347 (estável) |
| Erros no console | 0 | 0 |

**Pico isolado:** um único quadro de 133 ms em 185 s. Não reproduz entre execuções. Os saves foram descartados como causa (gravação ≈ 0,6 ms), e pré-decodificar as imagens (`img.decode()`) não mudou nada (experimento revertido). A explicação mais provável é a coleta de lixo ou o agendamento do headless. Não há causa no jogo comprovada, e o pico fica registrado como pendência a observar em dispositivos reais.

## 7. Persistência

O ambiente não grava nada próprio. A paisagem é função de (`journeySeed`, andar, abates), e o clima é função de (`journeySeed`, tempo de jogo). Desde a V1.6, `journeySeed` vai para o save local junto com o restante do `GameState` (ver [ARCHITECTURE.md §9](ARCHITECTURE.md)), de modo que a paisagem e o clima continuam iguais depois de recarregar. A qualidade do ambiente é uma preferência separada (`localStorage`), incluída nas configurações do save.

## 8. Assets de arte necessários

Todos ficam como `available: false` em `assets.config.ts`; os recursos correspondentes ficam desligados até a arte existir. As imagens de referência enviadas (ficha de personagens e lista de fauna) foram usadas só como referência e **não** como sprites.

**Prioridade alta**
- Camada intermediária só de natureza, 2124×360, com bordas que fechem em loop. Resolve a variação da camada 3 sem a cabana.
- Cabana, píer e canoa como sprite separado com transparência.

**Fauna** (sprite sheets laterais, transparentes)

| Animação | Tamanho | Quadros |
|---|---|---|
| Arara voando | 48×32 | 6 |
| Tucano voando | 40×28 | 6 |
| Capivara andando | 56×36 | 8 |
| Macaco balançando | 40×48 | 8 |
| Sapo pulando | 20×16 | 6 |
| Peixe saltando | 20×20 | 6 |

**Pontos de interesse raros:** árvore milenar, tronco colossal, clareira, formação rochosa, estátua coberta, santuário esquecido, cristais violetas, ruínas antigas, cais abandonado, placa antiga, cerca quebrada e muro deteriorado.

**Decorações:** flores tropicais, samambaias, cipós, pedras com musgo, vegetação corrompida e estacas quebradas.

Já funcionam sem novos assets, desenhados como pixel art procedural mínima: pássaros distantes, borboletas, libélulas, folhas, pólen, brilhos e spray de água, chuva, vaga-lumes, umidade, partículas de corrupção, raios solares e névoa.

## 9. Limitações

- A camada 3 não tem segmentos naturais (§2). Fora do início, a cena usa as outras quatro camadas.
- Fauna em sprite, pontos de interesse raros e decorações estão prontos no código, mas inativos por falta de arte.
- A vegetação animada (balanço) depende de sprites separados e também está inativa.
- A escala dos personagens não foi alterada (por restrição). Frente à arte, o herói fica com cerca de 144 px de altura sobre 360 (18 px × escala 2 × 4); uma revisão de proporção cabe à direção.
- Os climas são filtros provisórios, conforme o `PROMPT_CLAUDE.md` da V1.4.
