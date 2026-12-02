# Plano 3 da Lousa: animações, foco, título da seção e giz ao vivo

Plano para outra IA executar, uma tarefa por vez. Continua o `PLANO-2.md` (tarefas 8 a 14). Mesmas regras: uma branch por tarefa (`tarefa/<numero>-<nome-curto>`), um PR por tarefa, `yarn test:typecheck` e `yarn test:code` antes do PR, print ou GIF curto no PR, textos novos em português, mexer o mínimo possível em `packages/`.

**Antes de começar:** o GitHub (`main`) está em `2c10b58`. O que foi feito depois disso (por exemplo a tarefa 14, kit visual e validador) precisa ser commitado e enviado antes, para todos partirem do mesmo ponto.

## Referência visual (prints da lousa do Kc1t)

- **Modo foco:** num passo, só as peças que importam ficam acesas; o resto da lousa continua no lugar, mas escurecido. No painel direito há um botão "destaque" que liga e desliga isso.
- **Título da seção:** quadradinho verde de cantos levemente arredondados com o número, título grande em caixa alta ao lado e um sublinhado verde que vai sumindo da esquerda para a direita.
- **Barra lateral esquerda na apresentação:** mover, caneta, retângulo, texto, borracha e as 5 cores. É para riscar ao vivo por cima da aula.
- **Barra de baixo:** setas, pontinhos, "ir para o fim" e "quadro inteiro".

## Como a animação funciona hoje (para entender o que muda)

`excalidraw-app/presentation/animation.ts` faz tudo numa transição só, de 550 ms: peças com o mesmo `type` + `customData.name` deslizam e mudam de cor; peças novas surgem com fade ao mesmo tempo; o giz (`chalkDraw.ts`) é uma camada SVG por cima que traça as peças novas. Não existe ordem entre as peças, nem animação contínua (que fica rodando depois da transição).

## Decisões de formato (valem para todas as tarefas)

Continua sem mudar o formato do arquivo. Tudo novo vai em `customData`, que o Excalidraw já guarda:

- **Na peça:** `customData.anim = { entrada, ordem, atraso, duracao }`, `customData.fluxo = { cor, velocidade, quantidade, sentido }`, `customData.foco = true`.
- **Na moldura (passo):** `customData.anim = { entrada, intervalo }` como padrão das peças daquele passo, e `customData.foco = true` para ligar o modo foco no passo.
- **Na aula:** `customData.lousa` da primeira moldura guarda os padrões da aula (velocidade, giz, borda...).
- **Ordem de quem vale:** peça > passo > aula > padrão do app. Aula sem nada disso continua funcionando igual a hoje.
- **No roteiro (`gerar_aula.py`):** as mesmas chaves em português (`animacao`, `ordem`, `fluxo`, `foco`), e o validador da tarefa 14 passa a conferi-las.

## Tarefas

### 15. Camada de efeitos (base técnica)
Tudo o que roda por cima do desenho (giz, bolinhas nas setas, pulso, caneta ao vivo) precisa saber onde cada peça está **na tela**, inclusive no modo quadro inteiro (`F`) e durante a transição da câmera.
- Criar `excalidraw-app/presentation/efeitos/` com uma camada única (um `<canvas>` por cima do Excalidraw, `pointer-events: none`) e uma função `cenaParaTela(x, y)` que usa `scrollX`, `scrollY` e `zoom` atuais do `appState`.
- Um único laço de `requestAnimationFrame` para todos os efeitos, que para sozinho quando não há nada animando.
- Migrar o giz (`chalkDraw.ts`) para essa camada, sem mudar o visual.
- Respeitar `prefers-reduced-motion`: efeitos contínuos desligados e entradas viram fade curto.
- **Pronto quando:** o giz continua igual no passo 4 da aula de exemplo, inclusive depois de entrar e sair do modo `F`.

### 16. Peças surgindo em ordem (linha do tempo do passo)
É a primeira animação pedida.
- Trocar a transição única por uma **linha do tempo**: as peças que continuam deslizam primeiro (como hoje), depois as novas entram **uma a uma**.
- Ordem: `anim.ordem` se existir; senão, a ordem do arquivo (o gerador já escreve na ordem do roteiro); empate por posição (de cima para baixo, da esquerda para a direita). Peças de um mesmo cartão (caixa, título e subtítulo, ou um grupo) entram juntas.
- Tipos de entrada: `fade`, `surgir` (fade subindo 12 px), `crescer` (de 90% para 100%, a partir do centro), `giz` (o de hoje). Padrão: `surgir`.
- Tempo: `intervalo` entre peças (padrão 180 ms) e `duracao` de cada entrada (padrão 400 ms). A velocidade da aula multiplica tudo (lenta 1,5x, normal 1x, rápida 0,6x).
- **Dois modos de revelar**, escolhidos por passo (`anim.revelar`) ou na aula:
  - `auto` (padrão): as peças entram em sequência sozinhas, uma depois da outra;
  - `clique`: cada `→` revela o próximo grupo dentro do mesmo passo e `←` esconde o último; quando não há mais grupos, `→` vai para o próximo passo. Grupos pelo `anim.ordem` (peças com a mesma ordem entram juntas). Os pontinhos da barra mostram o progresso dentro do passo.
- **Apertar `→` durante a animação termina o passo na hora** (mostra tudo pronto). Apertar de novo avança. Isso é essencial para não travar quem está apresentando.
- Lógica pura em `linhaDoTempo.ts` (recebe peças antigas e novas e devolve o estado de cada uma num instante), com testes.
- **Pronto quando:** no passo "Pendência vira job" da aula de exemplo, o cartão Pendência entra, depois a seta, depois o cartão Job, e `→` no meio pula para o fim.

### 17. Setas sendo traçadas
- Entrada `tracar`, padrão para setas e linhas novas: a seta cresce da origem até o destino e a ponta acompanha o fim.
- Fazer com o próprio Excalidraw, sem camada por cima: a cada quadro, recalcular `points` cortando o caminho no comprimento `progresso × total` (funciona para seta reta, com vários pontos e curva).
- A seta só começa depois que a peça de origem terminou de entrar (se a seta estiver ligada a peças, `startBinding` e `endBinding`; no gerador, `de` e `para`).
- **Pronto quando:** as três setas do "Como funciona" são traçadas da esquerda para a direita, cada uma depois do cartão de origem.

### 18. Fluxo nas setas (bolinha indo da origem ao destino)
- Setas com `customData.fluxo` ganham bolinhas que correm pelo caminho da seta, da origem para o destino, em loop, desenhadas na camada de efeitos (tarefa 15).
- Opções: `cor` (padrão: a cor da seta), `velocidade` (px por segundo, padrão 160), `quantidade` (padrão 1), `sentido` (`ida`, `volta`, `ida-e-volta`), `tamanho` (padrão 6 px) e um leve rastro.
- **Fluxo encadeado:** setas seguidas (A → B → C) podem formar um caminho só (`fluxo.cadeia = "nome"`): a bolinha sai de A, chega em B e continua para C.
- **Chegada:** quando a bolinha chega, o cartão de destino dá um pulso curto (borda um pouco mais grossa e clara por 300 ms).
- Modo `uma-vez` ou `laco` (padrão `laco`).
- O fluxo começa quando a seta termina de ser traçada e para quando ela sai da tela ou o passo muda. No modo foco, só setas acesas têm fluxo.
- No roteiro: `"fluxo": true` ou `"fluxo": { "velocidade": 220 }` na peça `seta`.
- No editor: comando "Fluxo na seta" (liga e desliga nas setas selecionadas).
- **Pronto quando:** no passo "Relatório", uma bolinha verde percorre Pendência, Job, Regras + IA e Relatório sem travar a apresentação.

### 19. Modo foco (destaque)
- Num passo com foco, as peças marcadas (`customData.foco = true`) ficam normais e as outras vão para 15% de opacidade, com a mesma transição das outras animações.
- Implementação simples: ao montar o passo, baixar a `opacity` das peças sem foco; a animação de opacidade que já existe faz a transição.
- Botão **"destaque"** no topo do painel direito (como no print) e tecla `D` para ligar e desligar o foco na apresentação toda, sem mexer no arquivo.
- No editor: comando **"Novo passo com foco"**: duplica o passo atual (como o "Novo passo") e marca como foco as peças que estavam selecionadas.
- No roteiro: `"foco": ["id1", "id2"]` no passo.
- **Pronto quando:** dá para criar, no editor, um passo que acende só o cartão "Regras + IA" e escurece o resto, e o botão "destaque" desliga isso ao vivo.

### 20. Título da seção, versão 2
Pode ir em paralelo, porque não depende das outras.
- Ícone: quadrado de cantos levemente arredondados (retângulo com `roundness`), fundo verde, número escuro (`#121417`), ≈ 52 px.
- Título: maior (≈ 60), em caixa alta, alinhado ao centro do ícone.
- Sublinhado em degradê da esquerda para a direita. O Excalidraw não tem degradê, então: 8 a 10 traços seguidos sob o título, com opacidade caindo de 100% para 0%. Assim continua editável e animável. Comprimento: largura do título + 40%.
- Nomes fixos (`sec-icone`, `sec-num`, `sec-titulo`, `sec-linha-1`...) para continuar parado entre os passos da mesma seção.
- Na entrada da seção: o ícone surge, o título aparece e o sublinhado é traçado da esquerda para a direita (usa a tarefa 16).
- Atualizar o gerador (`build_section_header`), o "Nova seção" do editor (`novoBloco.ts`) e o tema da tarefa 14. Regerar a aula de exemplo.
- **Pronto quando:** o cabeçalho fica parecido com o "2 OS PLAYBOOKS" do print.

### 21. Menu de configurações (botão à esquerda)
- Botão de engrenagem ao lado de "Aulas", no editor e na apresentação, com um painel de opções:
  - **Borda das molduras**, com controle separado para o editor e para a apresentação (hoje o editor sempre mostra e a apresentação nunca mostra). No editor, usa `frameRendering.outline` e `frameRendering.name`. Na apresentação, desenha um contorno discreto da área do passo.
  - **Animações:** ligadas ou desligadas, e velocidade (lenta, normal, rápida).
  - **Giz nas peças novas**, **fluxo nas setas** e **destaque**: ligados ou desligados.
  - **Painel de passos** e **barra de baixo**: mostrar ou esconder (o mesmo que `P` e `B`).
  - **Onde ficam os passos:** painel direito ou card à esquerda (tarefa 23).
- Onde guarda: os padrões da aula em `customData.lousa` da primeira moldura (vão junto com o arquivo); o que a pessoa muda na hora fica no navegador (`localStorage`) e vale por cima.
- **Pronto quando:** desligar a borda no menu some com o contorno das molduras no editor, e a escolha continua depois de recarregar a página.

### 22. Caneta de giz ao vivo
Para riscar por cima da aula durante a apresentação, como a barra esquerda do print.
- Barra vertical à esquerda na apresentação (some com `B`, junto com a barra de baixo): mover/apontar, caneta, borracha, limpar e as 5 cores da lousa.
- Desenho numa camada própria (a da tarefa 15), em coordenadas da cena, para o risco acompanhar a câmera no modo `F`. Usar o `perfect-freehand`, que o Excalidraw já traz como dependência.
- **Estilos de giz**, escolhidos num menu na própria caneta:
  - **giz** (padrão): traço com bordas irregulares e textura granulada (falhas aleatórias no preenchimento);
  - **giz grosso**: o mesmo, mais largo e mais falhado;
  - **marca-texto**: largo e translúcido;
  - **laser**: traço que some sozinho depois de 1,5 s, para apontar sem sujar.
- Os riscos ficam guardados por passo: voltar para um passo mostra o que foi riscado nele. `C` limpa o passo atual e `Ctrl+Z` desfaz o último risco.
- Atalhos: `G` caneta, `E` borracha, `L` laser, `1` a `5` cores, `Esc` volta a apontar (e as setas voltam a navegar).
- Fora do escopo agora: retângulo e texto ao vivo, e salvar os riscos dentro da aula.
- **Pronto quando:** dá para riscar com giz por cima de um passo, trocar de passo, voltar e ver o risco, e o laser some sozinho.

### 23. Card de passos da seção (à esquerda do quadro)
- No print, o card à esquerda parece fazer parte do desenho (uma lista em que o item atual se acende). Proposta em duas partes:
  1. **Controle:** um card pequeno ao lado do quadro, à esquerda, com os passos **da seção atual** (atual em verde, clique para pular, "3 de 5"). O painel direito fica só com as seções (fechadas, com a atual aberta, como hoje). Opção no menu da tarefa 21 para escolher onde ficam os passos: painel direito (como hoje) ou card à esquerda.
  2. **Componente de conteúdo** no gerador: peça `seletor` (lista vertical de itens em que o item ligado ao passo atual fica aceso e os outros apagados). Como são peças normais com nome fixo, a troca de item já anima sozinha.
- **Pronto quando:** na aula de exemplo, a seção "Como funciona" mostra o card com os 4 passos dela, e o painel direito mostra só as 3 seções.

### 24. Fila para depois
- **Pulso:** peça que pulsa de leve para chamar atenção (`anim.pulso`).
- **Número contando:** a peça `numero` do kit conta de 0 até o valor ao entrar.
- **Câmera por passo:** o passo pode aproximar numa região do quadro (zoom suave em vez de mostrar a moldura inteira).
- **Transição entre seções:** a câmera desliza pelo quadro contínuo até a próxima seção, em vez de trocar de moldura.
- **Cliques dentro do passo:** revelar as peças em partes, um clique por parte, sem criar outra moldura.
- **Retângulo e texto ao vivo**, e salvar os riscos da caneta na aula.
- **Gravar a aula** em vídeo ou GIF.

## Ordem sugerida

**20** primeiro, porque é rápida, independente e melhora todas as aulas. Depois **15 → 16 → 17 → 18**, que é a sequência de animações pedida. Depois **19, 21, 22, 23**.

A numeração continua a do PLANO-2 (que terminou na 14), para não haver duas tarefas com o mesmo número.

## Riscos

- **Desempenho:** a linha do tempo chama `updateScene` a cada quadro. Com muitas peças (aula de 25 passos), medir; se pesar, animar só as peças que mudam no passo e deixar as outras fixas.
- **Camada de efeitos e câmera:** qualquer descompasso entre a câmera do Excalidraw e a camada aparece como bolinha ou risco fora do lugar. Por isso a tarefa 15 vem primeiro, com teste no modo `F`.
- **Teclas:** `D`, `G`, `E`, `L`, `C` e `1` a `5` não podem brigar com os atalhos do Excalidraw nem com `P`, `B`, `F`. Centralizar os atalhos da apresentação num lugar só.
- **Degradê do sublinhado:** feito com traços de opacidade decrescente, para não depender de imagem.
