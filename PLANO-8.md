# Plano 8 da Lousa: modo fluxograma contínuo, cascata pelas setas e kit visual rico

Plano elaborado a partir da análise direta de 4 aulas reais da lousa de referência (`https://lousa-ia-production.up.railway.app/`: `/jev-casos`, `/`, `/mcp` e `/onda-dots`). Continua o `PLANO-7.md` (tarefas 35 a 40).

Mesmas regras dos planos anteriores: uma tarefa por vez, `tsc --noEmit`, `eslint --max-warnings=0` e `vitest` verdes antes de fechar, verificação visual no navegador, textos em português e alteração mínima em `packages/`.

## Diagnóstico da análise (o que faz a referência parecer tão melhor)

Ao analisar as 4 aulas em produção, ficam claros **quatro saltos** entre o que temos hoje e a experiência final desejada:

1. **Um único fluxograma contínuo, não cópias de slides:**
   - Na referência, a aula inteira existe em **um único quadro contínuo com grade pontilhada**. Cada passo não troca de "caixa de slide": ele **revela novos nós e setas no mesmo fluxograma** e a câmera faz **pan + zoom suave** até o enquadramento daquele grupo de nós.
   - Quando o modo **destaque** está ligado (como em `/onda-dots`), tudo que já foi revelado antes permanece no quadro em `~16%` de opacidade enquanto o passo atual fica em `100%`. No **quadro inteiro**, o espectador vê o mapa completo sem duplicação de passos repetidos.
2. **Coreografia em cascata guiada pelas setas:**
   - Quando um passo revela um subgrafo conectado (`A → B → C`), a ordem de entrada nasce da **topologia das setas**: primeiro entra `A`, depois a seta `A → B` é traçada em curva orgânica, e o término da seta dispara a entrada de `B`, que dispara `B → C`, e assim por diante.
3. **Catálogo visual rico de componentes (identidade de quadro vivo):**
   - **Cards com preenchimento hachurado escuro** (`hachure`) e traço duplo rabiscado (`roughness`), em vez de caixas vazias.
   - **Janelas estilo Mac para código** (fundo escuro arredondado, bolinhas vermelha/amarela/verde no topo e fonte monoespaçada).
   - **Post-its / stickies** levemente inclinados em cores pastel (menta, amarelo, âmbar, rosa, lilás, azul claro) com dobra no canto e destaque de aviso.
   - **Tabelas comparativas** com título em âmbar e colunas codificadas por cor (vermelho vs verde).
   - **Grupos tracejados com rótulo interno**, **teses ovais** (elipse rabiscada de destaque) e **mockups de navegador** com barra de URL e imagem embutida.
   - **Setas curvas orgânicas** em vez de retas rígidas.
4. **Acabamento de palco e 3 temas ao vivo:**
   - Fundo com grade pontilhada sutil e botão na barra esquerda alternando 3 temas (**Lousa** verde-escuro, **Estúdio** preto neutro e **Readme** azul-ardósia).
   - Barra inferior com **ir para o fim (`⇥`)** revelando tudo e botão **quadro inteiro** sempre visível (verde quando ativo), além de retângulo (`R`) e texto (`T`) ao vivo na barra esquerda.

---

## Tarefas

### 41. Modo Fluxograma Contínuo (`modo: "fluxograma"`) na apresentação
O salto arquitetural principal — mantendo **100% de compatibilidade** com as aulas existentes baseadas em molduras.
- **Formato em `customData` (sem mudar o formato `.excalidraw`):**
  - Uma aula em modo fluxograma tem uma única cena contínua (ou moldura-raiz com `customData.lousa.modo = "fluxograma"` e lista `customData.lousa.passos = [{ nome, secao?, icone?, camera? }, ...]`).
  - Cada peça da cena carrega `customData.passo = N` (índice `0..P-1` em que ela passa a existir no quadro).
- **Motor puro em `excalidraw-app/presentation/fluxograma.ts` (+ testes em `fluxograma.test.ts`):**
  - `detectarModoFluxograma(elements)`: identifica se a aula é fluxograma contínuo ou molduras clássicas.
  - `elementosAtePasso(elements, passoIdx, destaqueAtivo)`:
    - Oculta peças com `passo > passoIdx`.
    - Mantém peças de `passo === passoIdx` em `100%` (e marcadas como "novas" para animar).
    - Peças de `passo < passoIdx` ficam em `100%` (destaque desligado) ou em `16%` de opacidade (destaque ligado), exatamente como em `/onda-dots`.
  - `cameraParaPassoFluxograma(elements, passoIdx, passoMeta, vpW, vpH)`: calcula automaticamente o enquadramento (`scrollX`, `scrollY`, `zoom`) a partir da bounding box das peças do passo atual (com margem generosa e zoom máximo limitado para não estourar peças pequenas), ou de um `camera` explícito.
- **Integração em `Presentation.tsx`:**
  - Ao avançar/voltar passo no modo fluxograma, a câmera desliza e dá zoom suavemente (pan + zoom contínuo) sobre o **mesmo canvas**, sem trocar de cena nem piscar.
  - No modo **quadro inteiro (`F`)**, enquadra o fluxograma inteiro já revelado (ou todo o quadro quando `ir pro fim` foi acionado).
- **Pronto quando:** uma aula em modo fluxograma avança revelando novos nós sobre o mesmo quadro contínuo, a câmera enquadra cada grupo suavemente e o botão **destaque** escurece os passos anteriores para `16%`.

### 42. Animação em cascata pela ordem das setas (grafo de entrada)
Substitui a ordem fixa de arquivo por propagação real ao longo das setas quando o passo tem peças conectadas.
- Em `excalidraw-app/presentation/linhaDoTempo.ts`:
  - Criar função pura `ordenarEmCascataPorSetas(newElements, oldElements)`:
    - Constrói o grafo direcionado usando `startBinding.elementId` → `endBinding.elementId` (incluindo cartões inteiros pelo prefixo `{id}-box` / `{id}-t` / `{id}-s` e `groupIds`).
    - Identifica os **nós-raiz** do passo (peças novas sem seta de entrada vindo de outra peça nova, ou peças cuja seta parte de um nó que já estava visível no passo anterior).
    - Propaga em onda (BFS / ordem topológica com proteção contra ciclos):
      1. Se a seta sai de uma peça já visível → a seta é traçada primeiro → ao terminar, o nó de destino surge → suas setas de saída são traçadas → próximo nó surge!
      2. Se a peça de origem é nova → a peça de origem entra → sua seta de saída é traçada → ao terminar, o nó de destino entra!
    - Respeita `anim.ordem` explícito quando o autor quiser forçar uma ordem manual.
  - Suportar **setas saindo em leque** (1 nó apontando para 3 filhos, como em `/jev-casos` e `/`): as 3 setas saem escalonadas (`stagger` curto de ~180 ms) e cada filho entra assim que sua seta chega.
- Testes unitários em `linhaDoTempo.test.ts` cobrindo cadeia linear `A → B → C`, leque `A → {B, C, D}`, seta partindo de nó já visível no passo anterior e proteção contra ciclo `A → B → A`.
- **Pronto quando:** num passo com `A → B → C`, `A` aparece, a seta `A → B` é traçada, só então `B` aparece, a seta `B → C` é traçada e `C` aparece no final.

### 43. Setas curvas orgânicas e hachura interna nos cards
Eleva drasticamente o visual do desenho sem mudar o Excalidraw.
- **Cards com textura interna (`gerar_aula.py` e `novoBloco.ts`):**
  - Adicionar opção `"preenchimento": "hachura" | "solido" | "vazio"` (padrão `"hachura"` para `cartao`, com `fillStyle: "hachure"`, `roughness: 1.8` e fundo escuro sutil compatível com a cor da borda, ex.: `#14261a` para verde, `#1c2128` para giz, `#2a2112` para amarelo, `#142030` para azul, `#2b1619` para vermelho).
  - Suportar `"icone"` (emoji ou texto curto) no título do cartão e opção `"borda_dupla"` / `roughness` configurável.
- **Setas curvas orgânicas (`gerar_aula.py`):**
  - Adicionar `"curva": true | "auto" | "suave" | "s"` na peça `seta` (padrão `"auto"` no modo fluxograma):
    - Calcula pontos intermediários (`3` ou `4` pontos em `points` com `roundness: { type: 2 }`) formando curvas em `S` (de baixo de um nó até o topo de outro, ou da lateral de um até a lateral de outro) em vez de segmentos retos duros.
  - Suportar `"rotulo"` (texto curto no meio da seta, ex.: `"sim"`, `"não"`, `"chama"`, como em `/jev-casos` e `/onda-dots`).
  - Conferir que `sliceLinearPoints` (traçado da tarefa 17) e `fluxo.ts` (bolinha da tarefa 18) acompanham perfeitamente setas de 3–4 pontos curvos.
- **Pronto quando:** os cards ganham hachura diagonal escura e as setas curvas são traçadas suavemente da origem ao destino com rótulo opcional.

### 44. Novos componentes visuais no gerador (`codigo`, `nota`, `tabela`, `grupo`, `tese`, `mockup`)
Trazer o catálogo visual observado nas 4 aulas para o `gerar_aula.py` (e como blocos inseríveis pelo editor):
1. **`tipo: "codigo"` (janela estilo Mac):**
   - Caixa escura arredondada (`#0d1117`, borda sutil), barra superior com 3 círculos coloridos (`#ff5f56`, `#ffbd2e`, `#27c93f`), título opcional (ex.: `app.py` ou `a resposta certa`) e corpo em fonte monoespaçada (`fontFamily: 3`).
2. **`tipo: "nota"` / `"postit"` (sticky note):**
   - Retângulo preenchido em cor pastel (`menta`, `amarelo`, `ambar`, `rosa`, `lilas`, `azul`), leve rotação (`angle: -0.025` ou `+0.025`), texto escuro legível, rótulo superior em caixa alta e triângulo de dobra no canto inferior direito (e variação `"aviso": true` com borda tracejada).
3. **`tipo: "tabela"` (tabela comparativa):**
   - Painel escuro arredondado (`#11161d`), título manuscrito (padrão âmbar), cabeçalhos de coluna coloridos, linhas divisórias sutis e células com suporte a cor por coluna/célula (ex.: vermelho vs verde).
4. **`tipo: "grupo"` (contêiner tracejado):**
   - Retângulo grande tracejado (verde, âmbar ou suave) com título manuscrito no canto superior interno e hachura escura opcional, podendo englobar automaticamente uma lista `"envolve": ["id1", "id2"]` (calcula bounding box + margem sozinho!).
5. **`tipo: "tese"` (destaque oval):**
   - Elipse rabiscada (`ellipse`, `roughness: 2`, borda vermelha ou verde) com texto central em caixa alta e subtítulo opcional.
6. **`tipo: "mockup"` / `"navegador"` (janela de browser/tela):**
   - Moldura estilo browser com bolinhas, barra de URL (`"url": "https://..."`), área interna pronta para imagem/texto e legenda manuscrita abaixo.
- Testes Python garantindo geração limpa de todos os 6 novos tipos sem erro e com `anchors` para ligar setas (`de`/`para`) a qualquer um deles.
- **Pronto quando:** todos os 6 componentes podem ser declarados no `roteiro.json`, ligados por setas e renderizados limpos no Excalidraw.

### 45. Fundo pontilhado e 3 temas ao vivo (`Lousa`, `Estúdio`, `Readme`)
Dar a identidade visual polida das screenshots com troca instantânea durante a apresentação e no editor.
- Definir os 3 temas em `excalidraw-app/lousa/temas.ts` (+ persistência em `config.ts`):
  - **`lousa`** (padrão): fundo `#090e0b`, pontos verdes discretos (`rgba(105, 219, 124, 0.12)`), destaque `#22c55e` / `#69db7c`.
  - **`estudio`**: fundo `#0c0c0e`, pontos neutros (`rgba(255, 255, 255, 0.08)`), destaque `#f1f3f5`.
  - **`readme`**: fundo `#0d1117`, pontos azul-ardósia (`rgba(148, 163, 184, 0.12)`), destaque `#58a6ff`.
- Renderizar o fundo pontilhado (CSS radial-gradient ou na camada de fundo sincronizada com `scrollX`, `scrollY`, `zoom`) acompanhando o pan/zoom do quadro.
- Adicionar o botão de alternar tema (`▧`) no rodapé da barra esquerda (como na referência) e seletor de tema no `ConfigMenu.tsx`.
- **Pronto quando:** clicar no botão de tema na barra esquerda alterna instantaneamente entre Lousa, Estúdio e Readme, atualizando fundo pontilhado, cor de destaque da UI e persistindo a escolha.

### 46. Navegação livre com mouse, barra inferior/esquerda ao vivo e polimento de UI
Unificar a interação confortável de quadro vivo observada na referência e corrigir os detalhes de usabilidade da apresentação:
- **Interação confortável com o mouse na apresentação (quadro livre):**
  - **Botão esquerdo (modo apontar/navegar):** em vez de trocar de slide ao clicar nas metades da tela, permite **arrastar o quadro livremente (pan)** para explorar o fluxograma ao vivo, mantendo o **clique simples** (sem arrasto, `< 5 px`) funcionando nos elementos clicáveis (`customData.irPara` / nós expansíveis).
  - **Roda do mouse (scroll):** permite **dar zoom suave** no quadro durante a apresentação (e ao trocar de passo, a câmera volta suavemente para o enquadramento do próximo passo).
  - **Botão direito do mouse:** **avança para o próximo passo/subpasso** (`nextSlide()`, suprimindo o menu de contexto padrão do navegador sobre o canvas da apresentação). Setas do teclado (`←`/`→`) e os botões `←`/`→` da barra inferior continuam funcionando normalmente.
  - Com caneta/borracha/retângulo/texto ativa, o botão esquerdo desenha normalmente na `CamadaEfeitos`.
- **Barra inferior da apresentação (`.lousa-bar`):**
  - Adicionar botão **`⇥`** ("ir para o fim, com tudo revelado" — atalho `End`).
  - Adicionar botão **`quadro inteiro`** visível na barra (fica verde sólido quando `fullBoard` está ativo, como na referência).
- **Barra esquerda ao vivo (`.lousa-caneta-bar`):**
  - Adicionar ferramentas **Retângulo ao vivo (`R`)** e **Texto ao vivo (`T`)** na `CamadaEfeitos` (armazenados por passo junto com os riscos de giz, suportando `Ctrl+Z`, borracha e `C` limpar).
- **Menu `☰ Aulas` e apoio:**
  - Adicionar botão **"Copiar link desta aula"** dentro do dropdown de Aulas.
  - Suportar `"material"` (URL ou lista de links) no roteiro/aula exibindo um botão discreto `📖 Material` no canto inferior direito quando presente (como em `/mcp`).
- **Correções de acabamento identificadas na verificação anterior:**
  - Reposicionar `Sair (Esc)` para não sobrepor o botão `destaque` no canto superior direito.
  - Corrigir a fila/interrupção de `ArrowRight` durante o deslize entre seções (apertar `→` no meio do deslize conclui a transição imediatamente e aceita o próximo avanço sem engolir tecla).
- **Pronto quando:** na apresentação, arrastar com o botão esquerdo move o quadro, scroll dá zoom, botão direito avança para o próximo passo (sem abrir menu do navegador), clicar num item `irPara` navega sem conflito, e todos os controles das barras (`V/G/R/T/E/L/C`, `←`, `→`, `⇥`, `quadro inteiro`, `Sair (Esc)`) funcionam sem sobreposição e sem perda de tecla.

### 47. Inserção dos novos componentes no editor (sem JSON)
Permitir que o Paulo use o novo kit visual diretamente no editor da Lousa.
- Criar paleta rápida **+ Peça** (no menu ou barra do editor) com inserção em 1 clique dentro da moldura/área atual:
  - **Card hachurado**, **Janela de código (Mac)**, **Post-it (nota)**, **Tabela comparativa**, **Grupo tracejado** e **Tese oval**.
- Funções puras em `excalidraw-app/lousa/componentesVisuais.ts` (+ testes unitários) gerando elementos Excalidraw editáveis (mesmo visual do gerador).
- **Pronto quando:** no editor em branco, dá para inserir uma janela de código estilo Mac, um post-it inclinado e uma tese oval em um clique e editar o texto livremente.

### 48. Layout automático de fluxograma no gerador (`gerar_aula.py`)
Fazer o gerador produzir aulas completas no novo **Modo Fluxograma Contínuo** (`"modo": "fluxograma"`).
- No `roteiro.json`:
  - `"modo": "fluxograma"` na raiz ativa a geração em quadro único contínuo (sem duplicar peças entre passos).
  - Cada passo em `secoes[].passos` apenas declara as peças **novas** que entram naquele passo (gravando `customData.passo = i`), e o gerador posiciona automaticamente as seções e ramos do fluxograma no quadro 2D (ou respeitando `pos` / `direcao` / `col` / `linha`).
  - Suportar nós clicáveis expansíveis (`"clique_expande": true`) que revelam seus filhos sob demanda na apresentação (reaproveitando o hit-test de `navegadorSlide.ts`).
- Testes Python validando que no modo fluxograma cada peça existe uma única vez no JSON, com `customData.passo` coerente e sem sobreposição.
- **Pronto quando:** um roteiro com `"modo": "fluxograma"` gera uma aula leve (sem duplicar elementos), fluida e com panorama `F` limpo mostrando toda a história num único mapa.

### 49. Documentação completa para IAs e aula-vitrine em modo fluxograma
Fechar o ciclo garantindo que qualquer IA já saiba criar aulas nesse padrão cinematográfico.
- Atualizar `docs/roteiro.md` com:
  - Referência completa dos novos componentes (`codigo`, `nota`, `tabela`, `grupo`, `tese`, `mockup`), preenchimento `hachura`, setas `curva` + `rotulo` e `"modo": "fluxograma"`.
  - Guia prático de direção de arte para IAs (quando usar post-it vs card vs tese vs tabela, como construir arcos narrativos em fluxograma e como evitar poluição visual).
- Criar uma aula-vitrine (`exemplos/fluxograma-showcase.roteiro.json` → `aulas/fluxograma-showcase.excalidraw`) usando modo fluxograma contínuo, cascata pelas setas, janela Mac de código, post-its, tabela comparativa, grupo tracejado, tese oval e os 3 temas.
- **Pronto quando:** a aula-vitrine roda de ponta a ponta com câmera fluida, cascata pelas setas, modo `destaque` e `quadro inteiro` impecáveis.

---

## Ordem sugerida

1. **43** e **44** primeiro se quiser impacto visual imediato nas aulas atuais (hachura, setas curvas, janela Mac, post-its, tabela, grupo, tese, mockup).
2. **42** (cascata pelas setas) logo em seguida, porque já melhora todas as aulas atuais e prepara o terreno para o fluxograma.
3. **41** e **48** (modo fluxograma contínuo na apresentação + gerador) — o grande salto arquitetural.
4. **45** e **46** (fundo pontilhado, 3 temas ao vivo, `⇥`, `quadro inteiro`, `R`/`T` ao vivo e correção de `Sair (Esc)` / `ArrowRight`).
5. **47** (inserção dos novos componentes no editor) e **49** (documentação para IAs + aula-vitrine).

## Riscos e cuidados

- **Compatibilidade retroativa:** manter o modo clássico (molduras) intacto quando `customData.lousa.modo !== "fluxograma"`, para nenhuma aula antiga (`hc-auditor`, `tour-recursos`, `quadro-2d`, `tutorial-animacoes`) quebrar.
- **Desempenho com muitas peças em um quadro só:** no modo fluxograma (ex.: 70–100 peças no `/mcp`), evitar recriar objetos de peças que não mudaram entre quadros durante a animação da linha do tempo; só animar as peças do passo atual e a transição de opacidade do passo anterior.
- **Zoom excessivo em passos pequenos:** limitar `maxZoom` (ex.: `1.15`) em `cameraParaPassoFluxograma` para que um passo com apenas 1 card ou 1 post-it não dê zoom exagerado na tela.
- **Texto e hachura em Excalidraw:** `fillStyle: "hachure"` com cores claras deixa o texto ilegível; usar sempre tons escuros de fundo (luminância baixa) nos cards e cores pastel com texto `#121417` nos post-its.
