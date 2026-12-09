# Endless Oath — Dárion HD | pacote de integração

**Entrega referente ao novo Dárion, com qualidade e proporções inspiradas na Nyra aprovada.** Substitui a versão candidata chibi anterior, não os demais personagens nem o pacote mestre do jogo.

1. Entregue esta pasta inteira ao Claude. Leia `PROMPT_CLAUDE.md` primeiro.
2. O arquivo pronto para avaliação é `public/assets/characters/heroes/darion.png`. O manifesto e a entrada TypeScript estão em `integracao/`.
3. Confira `preview/atlas_grade.png` e os GIFs por movimento. Os PNGs individuais e o retrato estão em `darion_extras/`.
4. A arte original de alta qualidade está em `referencias/darion_prancha_HD.png`. A referência de Nyra está separada e NÃO deve ser integrada como atlas.

## Contrato
- Células 384×224, 8 colunas × 11 linhas, atlas 3072×2464, pivô (144,184), corpo em pé ~140 px, direção direita.
- Células maiores autorizadas pelo contrato de `docs/CHARACTERS.md` e aceitas pelo `validateSheet` da base inspecionada. Evitam cortar espada, capa e corpo caído. Não alteram a altura do herói nem a escala de 4 px de arte por unidade lógica.
- 33 células ocupadas, 30 poses-base/independentes usadas no atlas (3 reutilizações na skill genérica); as cinco poses especiais originais estão isoladas como extras. A linha skill tem quatro quadros compostos de três poses de ataque reutilizadas e uma pose especial.
- A origem tem menos poses que o plano ideal anterior. Não duplicar quadros só para atingir metas. A entrega é candidata, não aprovada em movimento. O chroma key e recortes manuais podem deixar pequenos resíduos de contorno/sombra; revisar em diferentes fundos.
- Não há cinco ciclos completos de habilidade; as cinco poses são referências para completar as animações no futuro. Não implementar dano por quadro.

## Validação efetuada
- Dimensões PNG, SHA-256, transparência e ocupação das células conferidos.
- `validateSheet` e `sampleFrame` do código original do projeto foram compilados com TypeScript estrito e executados contra este manifesto: aceitos, 33 quadros amostrados.
- Não foi executado o jogo atualizado do Claude, nem sua suíte Vitest completa. Teste no projeto real é obrigatório.
- Script opcional de integração testado em cópia isolada do slot original, com compilação TypeScript estrita bem-sucedida. Não executado sobre o projeto atual do usuário.
- `tools/preparar_atlas.py`: reprodução do recorte a partir da prancha original (dependências Python Pillow, NumPy e SciPy), não necessário para a instalação. `tools/integrar.mjs`: instalação opcional usando Node, com dry-run padrão; depois de auditar, usar `--apply`. Extras devem ser integrados manualmente conforme necessário.
