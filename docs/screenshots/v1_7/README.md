# Capturas da V1.7

Capturas reais do jogo: Playwright e Chromium sobre o servidor de desenvolvimento. O save de semente vem de `tools/shots/seed.ts`: Dárion nível 34, fronteira no andar 53 e 24 baús.

Para gerar de novo:

```bash
node tools/shots/capture.mjs http://localhost:5199/ <save.json> <pasta> inventory runes talents cube portals loot status
```

| Tela | Desktop (1672×941) | Celular (390 px) |
|---|---|---|
| Inventário do Herói | `inventory-desktop.webp` | `inventory-mobile.webp` |
| Árvore de Runas | `runes-desktop.webp` | `runes-mobile.webp` |
| Talentos | `talents-desktop.webp` | `talents-mobile.webp` |
| Cubo Arcano | `cube-desktop.webp` | `cube-mobile.webp` |
| Portais do Infinito | `portals-desktop.webp` | `portals-mobile.webp` |
| Câmara do Saque | `loot-desktop.webp` | `loot-mobile.webp` |
| Status do Herói | `status-desktop.webp` (+ abas `status-*-desktop.webp`) | `status-mobile.webp` |
