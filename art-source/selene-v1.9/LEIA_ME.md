# Endless Oath — Selene HD + VFX das 15 habilidades (V1.9)

Envie este ZIP inteiro ao Claude e peça que leia `PROMPT_CLAUDE.md`. Não é um projeto completo nem substitui os arquivos atuais. É um patch de produção artística candidato.

- `public/assets/characters/heroes/selene.png`: atlas HD transparente, 8×11, células 384×224, 51 células ocupadas (36 poses fonte, reutilizações declaradas). Extras: retrato, arte de corpo inteiro e quadros individuais.
- `public/assets/rpg/skills`: 15 ciclos VFX distintos, 180 quadros e 15 ícones. Os efeitos são pixel art procedural, independentes do corpo, não recortes de um mockup.
- `integracao`: manifesto da Selene no formato do código antigo, manifesto de VFX e fichas/gatilhos no prompt.
- `src-referencia`: helper TypeScript de amostragem e renderização. Não é integração final ao motor.
- `preview/index.html`: galeria local com GIFs reais, pranchas e demonstrações compostas. Abra após extrair.
- `opcional_atlas_anteriores`: cópias preservadas de Dárion e Nyra para referência/recuperação; não sobrescrever versões existentes.
- `referencias`: arte original da Selene preservada.
- `tools/build_assets.py`: preparação dos recortes e geração dos VFX (Python, Pillow, NumPy, SciPy).
- `validacao`: resultados verificáveis e limitações.

A arte está em status candidate: não foi integrada ao repositório atualizado. A Selene foi recortada de uma folha gerada com fundo verde; o contorno, pivô, sombreamento e continuidade devem ser verificados em movimento. Não há 15 novas animações corporais exclusivas, mas há 15 ciclos de efeitos próprios. O retrato e a arte de corpo inteiro são recortes do sprite, não ilustrações novas em alta resolução. Os números de combate são os candidatos da V1.7 e não foram rebalanceados neste trabalho. 
