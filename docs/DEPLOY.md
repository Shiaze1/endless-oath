# DEPLOY.md — Publicar o Endless Oath no Cloudflare Pages

> **Publicação atual:** Cloudflare **Workers** com assets estáticos, ligado ao repositório `Shiaze1/endless-oath`, branch `main`.
> - Build: `npm run build`.
> - Deploy: `npx wrangler deploy`, que lê o `wrangler.jsonc` da raiz (pasta `dist`; arquivo ausente responde 404).
> - Endereço provisório: `endless-oath.<conta>.workers.dev`.
>
> Se o painel mostrar "disconnected from your Git account", os envios para a `main` deixam de publicar. Para corrigir:
> 1. Libere o repositório no app "Cloudflare Workers and Pages", em GitHub → Settings → Applications.
> 2. Se não bastar, desconecte e conecte o repositório de novo no Cloudflare.
>
> A seção sobre Pages abaixo continua valendo como alternativa.

O jogo é um site estático (Vite → `dist/`), sem backend nesta fase. O save fica no navegador do jogador (localStorage). Ranking, contas e sincronização só chegam na Fase 7 (Workers/D1).

## Configuração do projeto no Cloudflare Pages

Painel Cloudflare → **Workers & Pages** → **Create** → **Pages** → **Connect to Git** → repositório `Shiaze1/QUIOSQUE`.

| Campo | Valor |
|---|---|
| Project name | `endless-oath` (vira `endless-oath.pages.dev`) |
| Production branch | a branch com o jogo (hoje `claude/intelligent-ride-r1yvld`; ou `main`, se o jogo for mesclado nela) |
| Framework preset | Vite (ou "None") |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Root directory | `/` (vazio) |
| Variável de ambiente | `NODE_VERSION` = `22` (o arquivo `.node-version` já pede 22) |

- O `npm run build` faz typecheck e build de produção.
- Os testes (`npm test`) não rodam no build da Cloudflare: rode-os antes de publicar.
- A cada `git push` na production branch, o Pages publica sozinho.
- Outras branches viram pré-visualizações (`<branch>.endless-oath.pages.dev`).

> O repositório QUIOSQUE tem outras branches de projetos diferentes. Para que elas não gerem pré-visualizações deste projeto, vá em **Settings → Builds → Branch control** e limite as pré-visualizações às branches do jogo (ou desative-as).

## O que já está preparado no repositório

- `.node-version`: Node 22 no build.
- `public/_headers` (copiado para `dist/`):
  - segurança: CSP só com recursos do próprio site, sem iframes de terceiros, `nosniff`, `Referrer-Policy`, `Permissions-Policy`;
  - cache: pacotes JS/CSS com hash, imutáveis por 1 ano; imagens do jogo por 1 dia; `index.html` sempre revalidado.
- O CSP foi testado no navegador com o build real: zero violações em todos os menus, no canvas e no save.
- Caminhos absolutos (`/assets/...`): o site deve ficar na raiz do domínio (`*.pages.dev` ou domínio próprio), não numa subpasta.

## Domínio próprio (quando confirmado)

Os domínios `endlessoath.com` / `endlessoathidle.com` ainda estão **a confirmar**. Depois do registro:

1. Pages → projeto → **Custom domains** → **Set up a custom domain** → `endlessoath.com` (e `www`, se quiser).
2. Se o domínio estiver na Cloudflare, o DNS é criado automaticamente; senão, crie o CNAME indicado.
3. Só então adicionar `og:url`/`canonical` no `index.html` (ver `docs/BRAND.md`).

## Publicação manual (alternativa, sem Git)

```bash
npm ci
npm test
npm run build
npx wrangler pages deploy dist --project-name endless-oath
```

Requer login (`npx wrangler login`) ou um token de API com permissão "Cloudflare Pages: Edit".

## Checklist antes de publicar

- [ ] `npm test` passou
- [ ] `npm run build` passou
- [ ] Abrir a URL publicada: jogo carrega, combate roda, menus abrem, rodapé mostra "Salvo agora"
- [ ] Recarregar a página: o progresso continua
- [ ] Testar no celular (vertical e deitado)
