# ENDLESS OATH — Selene HD e biblioteca de habilidades V1.9 (patch artístico)

## Escopo e fonte de verdade
Leia este documento e LEIA_ME.md. Este pacote contém arte executável candidata, e não uma nova proposta de balanceamento. Use o repositório atual como fonte de verdade; a base verificável é o ZIP do redesign e o documento de expansão V1.7. Não suponha que o estado atual do repositório seja idêntico. Preserve os avanços e IDs reais, saves, motor, RNG, equipamento, mapas, parallax, HUD, patentes, runas e talentos. Não reintroduza Corrosão. Não altere as sprites conforme a arma equipada.

## 1. Selene
Selene, a Arquivista do Vazio, é a Maga feminina do trio inicial. Cajado com cristal, grimório, vestes índigo com ornamentos dourados, cabelo prateado/lavanda. Dárion é Cavaleiro (hero.warrior); Nyra é Arqueira (hero.archer.ceifadora), não usa foice. O slot de Selene na base é `hero.mage`/`mage`. Use o ID real existente; não crie duplicata.

Copie `public/assets/characters/heroes/selene.png` e os extras do mesmo diretório. Integre `integracao/selene.manifest.json` ao registro real de character sheets (`src/characters/sheets/characterSheets.config.ts` na base). Preserve os valores explícitos: 3072×2464, 8×11, célula 384×224, pivô 144,184, corpo nominal 140 px, direita. 51 células ocupadas derivadas de 36 poses da origem; `attack`, `cast` e `skill` reutilizam a conjuração, `hurt` reutiliza o início da queda. Apenas idle, walk e run em loop. `shoot` não existe e sua linha permanece transparente. Retrato e arte de corpo inteiro são recortes da nova arte, não ilustrações independentes de alta resolução. Use `candidate` e fallback já existente até aprovação visual. Não aumentar a escala de combate para compensar arte nem forçar o antigo padrão 192×192. Respeitar a escala de arte/lógica atual (4:1 na base). O bloqueio traz um efeito incorporado: ao ativar a Barreira do Véu usar conjuração na entrada e o VFX separado na sustentação; não duplicar a barreira incorporada.

Dárion e Nyra: `opcional_atlas_anteriores/` contém cópias inalteradas de suas pranchas e manifestos HD anteriores apenas para auditoria/recuperação. NÃO sobrescrever se já integrados ou melhorados no projeto. Não copiar esse diretório inteiro para produção.

## 2. Biblioteca de 15 habilidades
Copie `public/assets/rpg/skills/` (15 diretórios, cada um contendo `vfx.png`, `icon.png` e `frames/`). Em produção carregue só o atlas e o ícone; frames individuais são material de produção e podem ficar fora do build. O manifesto `integracao/skills-vfx.json` descreve chaves visuais, não IDs de gameplay. Mapeie os IDs reais da árvore de talentos e SkillEngine existentes às chaves do manifesto; não crie 15 skills duplicadas nem modifique fórmulas ou desbloqueios para satisfazer uma animação. Se o motor de skills ainda não existir, disponibilize apenas preview de desenvolvimento; não finja que o combate já possui as mecânicas.

Cada VFX possui 12 quadros, 256×192 px por quadro, atlas horizontal 3072×192 RGBA, 12 FPS de referência, pivô central 128,104 e pivô de chão 128,154. Base artística 128×96 ampliada por nearest-neighbor 2×. `loop` indica sustentação visual dependente do status real; não é duração de buff. Cada `bodyClip` é uma sugestão de clip do atlas já existente; não é uma sequência corporal inédita. Os 15 efeitos foram desenhados proceduralmente em pixel art, e são candidatos à revisão artística, não recortes de cartazes. Ícones individuais 64×64 RGBA.

## 3. Fichas das habilidades e gatilhos
Valores de combate são os candidatos V1.7, para referência cruzada; respeitar a configuração real se já revisada. Nenhum valor aqui substitui o motor atual.

| Chave visual | Nome | Coeficiente/efeito V1.7 | CD/mana | Evento de renderização |
|---|---|---|---|---|
| darion.corte_do_juramento | Corte do Juramento | 1,8 ATK | 6s/6 | Corte no lado do atacante, one-shot no golpe confirmado |
| darion.bastiao_de_ferro | Bastião de Ferro | -25% dano por 3s | 14s/8 | Escudo do atacante, loop enquanto status ativo |
| darion.investida_do_guardiao | Investida do Guardião | 1,4 ATK + interrupção 0,5s | 9s/7 | Rastro do atacante no avanço visual, one-shot; não mover duas vezes |
| darion.retaliacao | Retaliação | próximo bloqueio causa 1,0 ATK, janela 5s | 12s/6 | Cruz de impacto no alvo apenas quando bloqueio dispara contra-ataque |
| darion.ultimo_juramento | Último Juramento | barreira 15% HP por 4s, HP<=35% | 25s/12 | Selo e pilares ao redor do atacante, enquanto barreira ativa |
| selene.fragmento_arcano | Fragmento Arcano | 1,7 MAG | 5s/7 | Projétil do cajado, posição calculada pelo renderer, remoção no impacto |
| selene.prisao_temporal | Prisão Temporal | -20% velocidade inimiga por 3s | 12s/9 | Relógio rúnico no alvo enquanto debuff ativo |
| selene.colapso_astral | Colapso Astral | 2,6 MAG | 12s/14 | Vórtice no alvo no impacto, one-shot |
| selene.barreira_do_veu | Barreira do Véu | escudo 15% HP por 4s | 15s/12 | Cúpula no atacante enquanto escudo ativo; não duplicar bloqueio incorporado |
| selene.rasgo_da_realidade | Rasgo da Realidade | 0,55 MAG/s por 4s | 18s/16 | Fenda no alvo enquanto efeito ativo; ticks do motor, nunca dos frames |
| nyra.flecha_sombria | Flecha Sombria | 1,6 ATK | 5s/6 | Flecha de sombra, projétil visual sincronizado com ataque |
| nyra.chuva_de_sombras | Chuva de Sombras | 4×0,45 ATK | 9s/9 | 4 flechas descendentes no alvo; usar impactos reais quando disponíveis |
| nyra.marca_do_cacador | Marca do Caçador | +12% dano recebido por 4s | 14s/8 | Marca no alvo enquanto debuff ativo, não empilhar visualmente |
| nyra.explosao_abissal | Explosão Abissal | 2,4 ATK | 13s/12 | Estilhaços no alvo, one-shot |
| nyra.passo_sombrio | Passo Sombrio | +15 p.p. esquiva por 2s | 12s/8 | Rastro no atacante; priorizar entrada visual e reduzir opacidade durante status |

Use `src-referencia/SkillVisuals.ts` como helper adaptável de renderização, não como segundo motor. O helper utiliza posição, escala, orientação e tempo recebidos do renderer; não gera eventos, dano ou movimentação. Implementar cache e pré-carregamento; atlas com status candidate em modo dev até aprovação. Renderizar exatamente o retângulo de origem, preservar alpha, `imageSmoothingEnabled=false`. Usar ponto do alvo/caster no sistema de coordenadas real, considerando chão e centro do corpo. Espelhar quando necessário pelo transform, não editar PNG. Para projéteis, ajustar o pivô visual ao ponto de emissão/posição real e retirar quando o evento de impacto ocorrer, mesmo que o clip não termine. Se a lógica resolve dano instantâneo, o visual deve seguir o evento sem atrasar dano nem inventar hitbox. Não aplicar novamente dano por exibição de um frame. Para skills sustentadas, associar instance ID ao status, remover no vencimento, quebra de escudo, morte, troca de alvo, mapa, classe ou reset; impedir instâncias duplicadas. Para one-shots, remover no último frame. Não atrasar motor para aguardar arte.

## 4. Composição de sprites
A cada skill: escolher clip corporal de entrada (`bodyClip`), iniciar efeito separado, retornar corpo ao idle/combate quando o clip terminar, mantendo apenas efeitos persistentes quando aplicáveis. Usar cue visual ou evento real de cast/impacto; não hardcodear dano no frame. Dárion e Nyra possuem alguns efeitos incorporados nas poses antigas; não empilhar duas versões do mesmo golpe. Se não houver frame limpo para aquela ação, escolher um clip compatível mais neutro e registrar a necessidade de arte corporal inédita. A Selene tem conjuração reutilizável. Nenhuma das 15 skills possui aqui uma animação corporal nova desenhada exclusivamente para ela; os 15 ciclos VFX são distintos. Não apresentar isso como 15 animações corporais inéditas. Usar o retrato real do pacote, não os rostos divergentes de pranchas conceituais anteriores.

## 5. HUD, árvore e disponibilidade
Usar `icon.png` para o botão de cada habilidade correspondente à chave; não alterar demais 90 talentos nem os ícones da árvore da conta. Usar estados de desbloqueio, mana, cooldown, tooltip e prioridade já implementados. Não adicionar poder a partir da arte. Mostrar dados reais. Se as classes já estão disponíveis, preservar seus desbloqueios existentes; se não estão, somente ativar após motor, requisitos e validação. Proposta V1.7: Dárion inicial, Selene após 10, Nyra após 25. Não alterar por conta própria.

## 6. Testes e entrega
- Auditar commit, backup, rodar testes atuais antes de copiar.
- Validar manifestos, dimensões, hashes e transparência. A validação isolada incluída não substitui npm test/build do projeto atualizado.
- Rodar `npm test`, `npm run build`, TypeScript estrito e navegador. Usar ?sheets=candidate se ainda suportado; permitir preview de dev para classes ainda não liberadas sem escrever save.
- Conferir escala, pés, sombras incorporadas, contorno verde residual, mãos, cajado e recortes. Testar 1×/2×/4×, alteração de FPS, morte, troca de classe, portal, dia/noite/chuva, desktop/mobile/compacto; não permitir VFX persistindo após status removido ou duplicado após reload. Testar dano/XP/mana/cooldown com VFX ligado e desligado: resultados de gameplay iguais para a mesma seed e tempo simulado.
- Usar pool/limite de instâncias, carregamento preguiçoso, descarte fora de cena; animações pausadas fora da página sem afetar progressão offline; reduzir brilho/densidade em movimento reduzido.
- Capturas reais e vídeo/GIF de cada skill, relatório de commit e arquivos, lista de pendências e testes. Não promover candidate nem publicar sem aprovação visual.
