# BRAND.md — Endless Oath

Identidade oficial do projeto a partir da V1.6. Substitui o nome provisório **Endless Dungeon** em todas as etapas seguintes.

| Item | Valor |
|---|---|
| Nome | **ENDLESS OATH** |
| Gênero | Dark Fantasy Idle RPG |
| Direção artística | Dark Fantasy Pixel Art |
| Slogan principal | *One oath. Countless battles. No end.* |
| Slogan secundário | *Death is temporary. Progress is eternal.* |
| Domínios pretendidos | endlessoath.com (alternativo: endlessoathidle.com) — **a confirmar**; nenhuma URL definitiva foi gravada no código ou nas metas |

## Aplicação

- Logotipo em texto (serifada de sistema: Georgia/Cambria): "ENDLESS" em branco envelhecido, "OATH" em carmesim, slogan em dourado. Não há placa de imagem: a placa do pacote V1.6 (`logo_placa.png`) trazia o nome antigo gravado na arte e foi retirada do build. Uma arte de logotipo nova deve seguir as mesmas cores e ser entregue com o nome correto.
- Paleta e molduras seguem a direção visual existente (grafite, bronze envelhecido, dourado, carmesim). O rebranding não muda a direção artística nem os assets ambientais.
- Título da página: "Endless Oath — Dark Fantasy Idle RPG". Metas `description`, `application-name`, `og:title` e `og:description`. Sem `og:url`/`canonical` até a confirmação do domínio.

## Referências antigas mantidas de propósito

"Dungeon"/"Masmorra" continuam onde descrevem a **mecânica** (andares de masmorra), não a marca:

- Menu e tela **Masmorra**; textos de andares, regiões e marcos.
- Módulo `src/dungeon/` (`Dungeon`, `dungeonData`, `worldMap`), `GameState.dungeon`, `GameConfig.dungeon.enemiesPerFloor`, eventos e tipos relacionados.
- Prefixo `ed-` das classes CSS e chaves `ed.*` do `localStorage` (ex.: `ed.compact`, qualidade do ambiente): identificadores internos estáveis; renomear quebraria preferências salvas sem ganho visível.
- Histórico em `docs/CHANGELOG.md` (versões anteriores foram publicadas como Endless Dungeon) e o cenário procedural "masmorra" usado como fallback do renderer.
