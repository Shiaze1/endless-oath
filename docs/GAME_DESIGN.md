# GAME_DESIGN.md — Endless Oath

> Documentação oficial do projeto — V1.0
> Gênero: Dark Fantasy Idle RPG (progressão por andares de masmorra) · Plataforma: Navegador Web · Visual: Dark Fantasy Pixel Art
> Identidade: **ENDLESS OATH** (antes "Endless Dungeon") — ver [BRAND.md](BRAND.md)
>
> **Direção visual:** substituída pelo [Adendo V1.1](VISUAL_DIRECTION.md) (referência de apresentação: TBH: Task Bar Hero, com identidade original). Em caso de conflito sobre aparência, HUD, menus ou inventário, vale o adendo.

## 1. Visão geral

Endless Oath é um Idle RPG de fantasia sombria no qual o jogador controla um aventureiro que explora uma masmorra composta por andares progressivamente mais difíceis.

O personagem luta automaticamente contra monstros, recebe experiência, ouro e equipamentos, evolui seus atributos e desbloqueia novas possibilidades de combate. O jogo deve permitir tanto sessões curtas de interação quanto progressão automática prolongada. O objetivo é criar uma experiência viciante, com evolução constante, recompensas frequentes e objetivos de longo prazo.

### 1.1 Pilares fundamentais

1. Combate automático visualmente interessante.
2. Progressão contínua e recompensadora.
3. Diversidade de classes e estilos de combate.
4. Sistema profundo de equipamentos e raridades.
5. Exploração progressiva de masmorras.
6. Possibilidade de progressão offline.
7. Sistemas expansíveis sem reconstrução da arquitetura.

### 1.2 Filosofia de desenvolvimento

- O jogo deverá ter muitos conteúdos e possibilidades, mas sua programação deverá ser modular.
- Não criar complexidade técnica desnecessária.
- Sistemas diferentes devem compartilhar componentes comuns sempre que possível.
- O jogo não deverá depender de uma única classe, monstro, equipamento ou fórmula fixa.

## 2. Loop principal

1. Entrar na masmorra.
2. Encontrar inimigos.
3. Combater automaticamente.
4. Derrotar inimigos.
5. Receber ouro e experiência.
6. Encontrar equipamentos.
7. Melhorar atributos e equipamentos.
8. Avançar para o próximo andar.
9. Enfrentar inimigos e chefes mais fortes.
10. Desbloquear novas possibilidades.

Esse ciclo deverá permanecer interessante durante toda a progressão. O jogador não deverá precisar clicar constantemente para que seu personagem ataque.

## 3. Personagem

### 3.1 Classe inicial

O jogador começa obrigatoriamente como **Guerreiro**. As outras classes serão desbloqueadas através de requisitos de progressão.

### 3.2 Atributos básicos

Nível · Experiência atual · Experiência necessária para o próximo nível · Vida máxima · Vida atual · Mana máxima · Mana atual · Ataque físico · Poder mágico · Defesa física · Defesa mágica · Velocidade de ataque · Chance crítica · Dano crítico · Velocidade de movimento (quando aplicável) · Chance de esquiva.

### 3.3 Atributos adicionais

A arquitetura deverá permitir adicionar posteriormente: roubo de vida, resistência elemental, penetração de armadura, regeneração de vida, regeneração de mana, redução de recarga, chance de bloqueio, dano contra chefes, dano contra inimigos específicos.

Não implementar todos esses atributos obrigatoriamente na primeira fase. A estrutura deverá permitir sua inclusão sem reescrever o sistema de personagem.

### 3.4 Evolução

O personagem recebe experiência ao derrotar inimigos. Ao atingir a experiência necessária, sobe de nível. Cada nível concede pontos de atributo ou aumentos definidos pelo sistema de progressão. O jogador deverá poder visualizar claramente quais atributos foram modificados.

## 4. Classes

### 4.1 Guerreiro — classe inicial

Especialidade: resistência e combate físico. Alta vida, boa defesa, dano físico consistente, habilidades defensivas, contra-ataques.
Habilidades planejadas: Golpe Poderoso, Escudo Protetor, Investida, Fúria, Redução de dano.

### 4.2 Mago — desbloqueável

Especialidade: dano mágico e habilidades em área. Alto poder mágico, menor resistência física, consumo de mana, dano elemental, habilidades de área.
Habilidades planejadas: Bola de Fogo, Raio Arcano, Explosão Congelante, Tempestade Elemental, Barreira Mágica.

### 4.3 Arqueiro — desbloqueável

Especialidade: ataques à distância e precisão. Ataques rápidos, chance crítica, dano à distância, múltiplos alvos, sangramento.
Habilidades planejadas: Flecha Perfurante, Rajada de Flechas, Disparo Preciso, Chuva de Flechas, Flecha Explosiva.

### 4.4 Assassino — desbloqueável

Especialidade: velocidade, esquiva e dano explosivo. Alta velocidade de ataque, chance crítica, esquiva, dano concentrado, ataques especiais.
Habilidades planejadas: Corte Sombrio, Golpe Duplo, Lâmina Venenosa, Passo das Sombras, Execução.

### 4.5 Expansões futuras

Paladino, Necromante, Druida, Invocador, Cavaleiro das Trevas, Monge. Não fazem parte do conteúdo obrigatório da primeira versão.

### 4.6 Desbloqueio

Cada classe deverá possuir requisitos próprios (ex.: alcançar determinado andar, derrotar determinado chefe, alcançar determinado nível, completar uma conquista). Os requisitos definitivos serão definidos durante o balanceamento.

### 4.7 Troca de classe

O jogador poderá utilizar classes já desbloqueadas. A progressão de cada classe deverá ser armazenada separadamente quando aplicável. A troca não poderá apagar equipamentos, conquistas ou progressão geral.

## 5. Combate automático

### 5.1 Funcionamento

O combate acontece automaticamente. Personagem e inimigo aparecem simultaneamente no cenário. Cada entidade possui vida, ataque, defesa, velocidade de ataque, animações, estado de combate e recompensas (quando aplicável).

### 5.2 Ciclo de combate

1. Personagem identifica o inimigo.
2. Personagem executa sua animação de ataque.
3. O sistema calcula o dano.
4. A vida do inimigo é reduzida.
5. O inimigo executa seu ataque quando seu intervalo permitir.
6. O sistema calcula o dano recebido.
7. O combate continua até a morte de uma das entidades.

### 5.3 Feedback visual

Animação de ataque, animação de dano, animação de morte, barras de vida, números de dano flutuantes, indicadores de crítico, efeitos de habilidades, efeitos de cura, efeitos de derrota.

### 5.4 Sistema de habilidades

Cada habilidade possui: identificador único, nome, descrição, classe compatível, tipo, custo de mana, tempo de recarga, multiplicador de dano, efeitos adicionais, nível e requisitos de desbloqueio. Suporte a habilidades ativas e passivas. As ativas podem ser usadas automaticamente conforme condições de combate; o jogador poderá configurar prioridades futuramente.

### 5.5 Morte do personagem

1. O combate atual é encerrado.
2. O personagem executa sua animação de derrota.
3. O jogador retorna ao último andar alcançado.
4. Equipamentos preservados.
5. Nível e experiência preservados.
6. Ouro e itens já adquiridos preservados.
7. O personagem recupera sua condição de combate.
8. Uma nova batalha é iniciada.

Não haverá perda permanente de equipamentos ou níveis por morte.

### 5.6 Chefes

Determinados andares possuem chefes, com vida e dano superiores, identidade visual própria, habilidades exclusivas e recompensas especiais. Devem ser encontros especiais, não apenas inimigos com mais vida.

## 6. Masmorra

Cada andar possui: identificador, nível de dificuldade, grupo de inimigos possíveis, recompensas, probabilidades de equipamentos e possibilidade de chefe.

### 6.1 Progressão

A dificuldade aumenta progressivamente. A progressão não depende de uma lista manual infinita de andares: utiliza fórmulas configuráveis e tabelas de dificuldade.

### 6.2 Marcos de progressão (proposta inicial)

Andares comuns · andares de elite · chefes a cada 10 andares · recompensas especiais em marcos · novas regiões em intervalos maiores. A frequência pode mudar no balanceamento.

### 6.3 Regiões futuras

Floresta Amazônica (andares 1–50, implementada na V1.5 — fases Amazônia Viva, Mata Profunda, Mata Esquecida e Fronteira Perdida), Cidade Abandonada, Minas de Cristal, Ruínas Ancestrais, Floresta Corrompida, Fortaleza Abissal, Castelo da Lua Carmesim. Cada região pode introduzir inimigos, equipamentos e chefes próprios.

## 7. Inimigos

Cada inimigo possui: ID, nome, categoria, nível, vida, ataque, defesa, velocidade, experiência concedida, ouro concedido, tabela de recompensas, sprite, animações e habilidades opcionais.

Categorias: Comum, Elite, Chefe, Chefe especial.

Inimigos utilizam configurações de dados, não lógica individual espalhada pelo código — novos monstros não exigem alterar o motor de combate.

## 8. Equipamentos

- **Categorias:** Armas, Capacetes, Armaduras, Luvas, Botas, Anéis, Amuletos.
- **Raridades:** 1. Comum · 2. Incomum · 3. Raro · 4. Épico · 5. Lendário · 6. Mítico · 7. Ancestral.
- **Propriedades:** nível mínimo, classe compatível, atributos básicos, atributos adicionais, efeitos especiais, raridade, valor de venda.
- **Geração:** atributos variáveis dentro de limites controlados, considerando nível do item, categoria, raridade, faixa de atributos e compatibilidade com a classe. Itens lendários e superiores podem ter efeitos exclusivos.
- **Inventário:** visualizar, equipar, desequipar, comparar, vender, filtrar por raridade, ordenar, identificar itens novos. Não permitir exclusão acidental de itens equipados.

## 9. Economia

Moeda inicial: **Ouro** (principal, para melhorias e compras). Moedas especiais em expansões futuras.
Usos do ouro: melhorar atributos, comprar equipamentos, melhorar sistemas, desbloquear funcionalidades, melhorias permanentes. Custos crescem progressivamente; evitar inflação descontrolada.

## 10. Prestígio

Mecânica avançada: ao cumprir requisitos, o jogador reinicia determinados elementos da progressão em troca de bônus permanentes. Deve preservar conquistas permanentes, conceder moeda especial, permitir melhorias permanentes e criar novas metas. Implementado após combate, equipamentos e andares estáveis. Regras exatas de reset documentadas antes da implementação.

## 11. Progressão offline

O jogo continua calculando a progressão durante a ausência. Ao retornar, apresenta: tempo ausente, ouro, experiência, inimigos derrotados, andares alcançados, itens encontrados. O cálculo usa o mesmo motor de regras do combate, com tempo máximo recompensado em configuração central. Não confiar exclusivamente no horário do navegador.

## 12. Interface

> Atualizado pelo Adendo V1.1 — ver [VISUAL_DIRECTION.md](VISUAL_DIRECTION.md).

- **Área de jogo persistente:** faixa de combate compacta, sempre visível, com HUD integrada ao cenário (vida do personagem e do inimigo, nível, experiência, ouro, andar, indicadores de combate, recompensas recentes). Sem grandes painéis permanentes.
- **Menus expansíveis** com painéis, ícones pixel art e tooltips:
  - **Personagem:** classe, nível, experiência, atributos, pontos disponíveis.
  - **Equipamentos:** slots por categoria, visual do personagem com o equipamento.
  - **Inventário:** grade visual; ícone, raridade, nível, atributos, tooltip e comparação.
  - **Habilidades:** desbloqueadas, bloqueadas, níveis, recargas, efeitos, requisitos.
  - **Classes:** classes disponíveis e bloqueadas, requisitos.
  - **Masmorra:** andar atual, recorde, próximos marcos, chefes, regiões.
  - **Estatísticas:** dados da jornada.
  - **Prestígio:** condições, benefícios, moeda especial, melhorias permanentes.
- A Loja será integrada a um desses menus ou terá menu próprio quando a economia de melhorias existir (Fase 2).

## 13. Salvamento

Inicialmente local; posteriormente em nuvem. Dados: personagem, classe, nível, experiência, atributos, equipamentos, inventário, ouro, habilidades, andar atual, maior andar, desbloqueios, conquistas, prestígio, estatísticas, último registro de progresso. O formato possui versão e suporta migrações.

## Registro de decisões

Oficiais até alteração expressa:

1. O jogo é um Idle RPG 2D.
2. O combate é automático e visível.
3. O visual é pixel art.
4. O Guerreiro é a classe inicial padrão.
5. As outras classes são desbloqueadas.
6. A morte não elimina equipamentos.
7. A morte retorna o personagem ao último andar alcançado.
8. A progressão será longa.
9. A aplicação deverá ser modular.
10. O frontend será desenvolvido em TypeScript.
11. A infraestrutura de produção será Cloudflare.
12. O ChatGPT é responsável pela direção e documentação.
13. Claude é responsável pela implementação.
14. Alterações de escopo deverão ser documentadas.
