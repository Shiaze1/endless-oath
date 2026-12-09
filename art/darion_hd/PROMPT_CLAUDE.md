# ENDLESS OATH — Integração Dárion HD

Você está recebendo a nova arte de Dárion, o Último Juramentado (Cavaleiro, ID de gameplay `warrior`), no mesmo padrão visual dark fantasy detalhado da Nyra, Ceifadora das Sombras. Esta entrega substitui apenas a prancha candidata anterior de Dárion. Selene permanece Maga feminina; Nyra permanece Arqueira com arco. Não trocar nem duplicar suas classes.

## 1. Auditar antes de alterar
Leia `LEIA_ME.md`, `integracao/darion.manifest.json`, `docs/CHARACTERS.md` e o código atual de character sheets. O contrato foi conferido na base 50f7ff5, mas o repositório atual pode ter commits mais recentes. Preserve os avanços. Faça backup/diff e execute testes antes e depois. Não substitua o projeto inteiro, motor, RNG, save, HUD, mapa, ambiente, parallax, balanceamento, assets da Amazônia ou personagens futuros.

## 2. Integrar arquivos
Copie `public/assets/characters/heroes/darion.png` para o caminho correspondente do repositório. Copie os extras apenas onde necessários; preserve a arte original em referências fora do build. Em `src/characters/sheets/characterSheets.config.ts`, substitua exclusivamente a entrada `hero.warrior` pelos valores de `integracao/darion.manifest.json` (ou adapte `integracao/darion.slot.ts.txt`). Não duplicar ID, não mudar `target: warrior`, não ativar classes futuras. Use status `candidate`. Se já houver uma prancha aprovada, mantenha-a em backup e use uma rota de avaliação isolada até aprovação explícita. Nunca alterar arquivos de outros slots. O script opcional `tools/integrar.mjs` efetua a troca direcionada, após auditoria, com backup e verificação de hash; sem `--apply`, somente mostra o plano.

## 3. Geometria e escala
- PNG RGBA 3072×2464; grade 8×11; célula 384×224; pivô x=144, y=184; corpo em pé 140 px de arte; direção direita.
- O renderer original usa frameWidth, frameHeight, pivot e ART_PER_LOGICAL. Não comprimir o atlas para 192×192; a célula é maior para acomodar VFX, espada, capa e morte sem mudar o tamanho do corpo. Não usar `...STANDARD` depois dos valores explícitos. Renderizar com nearest-neighbor (imageSmoothingEnabled=false); preservar pixel art. Manter o chão e a sombra do jogo. Se houver resíduos de sombra original, corrigir apenas no asset candidato; recalcular hash e repetir testes.
- Não recortar o pôster diretamente no runtime. Usar atlas e metadados. Linhas 4 e 5 vazias (shoot e cast), demais colunas não utilizadas vazias.

## 4. Ciclos e sincronização
Manifesto é fonte de verdade: idle 5 quadros/6 FPS; walk 4/8; run 4/10; attack 3/9; skill 4/10; block 3/8; dodge 3/10; hurt 3/10; death 4/6. Somente idle/walk/run em loop; ações únicas encerram e retornam ao estado adequado, morte mantém último quadro enquanto o estado visual permitir. Os 5 extras de habilidade são poses distintas, não um ciclo conjunto. A linha skill genérica foi montada com poses reaproveitadas, não é uma nova animação completa. Não inventar novas habilidades de gameplay para mostrar artes.

Mapear exclusivamente aos estados/eventos já existentes. Se o código atual não emitir corrida, bloqueio, esquiva ou habilidade, preservar as animações e documentar que aguardam evento apropriado. Não alterar dano, cooldowns, hitboxes, frequência de ataque, clock ou RNG para coincidir com quadros. Se os tempos de animação ficarem cortados, ajustar somente a duração visual ou o sampling do renderer, mantendo a simulação independente. Evitar deslocamento duplo do personagem em esquiva/ataque. Ajustar somente offsets/pivô visual após conferência. Testar morte para não desaparecer antes do último quadro devido ao fade. Nenhuma alteração de gameplay necessária.

## 5. Retrato e habilidades
`darion_extras/portrait.png` é o retrato com moldura original. Usar na tela de personagem se já existir suporte a retrato por classe; não aplicar a toda HUD e não substituir patente. `fullbody_concept.png` é conceito para perfil/crônicas. `skill_pose_01` a `05` são poses de corte, bastião, investida, aura e impacto, respectivamente; manter como referência/preview de VFX. Não considerar os cinco golpes implementados. O design narrativo prevê Corte do Juramento, Bastião de Ferro, Investida do Guardião, Retaliação e Último Juramento; a ordem/arte final de cada habilidade deve ser validada quando o sistema existir.

## 6. Critérios de aceitação
- Rodar npm test, npm run build, npm run dev. Verificar o SHA-256 e dimensões pelo validador. Acessar `?sheets=candidate`.
- Comparar com o preview, verificar todos os 33 quadros, orientação, ausência de cortes, bordas magenta residuais, alinhamento dos pés, transparência, escala e consistência de armadura, cabelo, espada e escudo. Testar claro, noite e chuva, tela pequena e modo compacto, velocidades 1×, 2×, 4×. Verificar os GIFs e conferir a animação no jogo, não só a imagem parada. Testar eventos reais sem alterar o motor; documentar movimentos ainda não acionados.
- Manter fallback procedural se o atlas falhar. Não aprovar automaticamente. Se houver falhas artísticas, registrar quadro e motivo e manter candidate. Só passar para approved após confirmação do responsável pela direção.
- Entregar relatório de arquivos, testes oficiais, capturas e limitações. Não avançar para outros personagens por conta própria.
