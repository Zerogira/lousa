# Plano 9 da Lousa: mural compacto orgânico, correções do motor e blindagem para IAs

Plano elaborado a partir de duas fontes complementares:
1. **Teste de estresse real** gerando e inspecionando no navegador uma aula multi-assunto do HC Escritório ([exemplos/hcescritorio-fluxos.roteiro.json](exemplos/hcescritorio-fluxos.roteiro.json), 10 passos, 238 elementos).
2. **Análise dos quadros inteiros de 4 aulas reais da referência** (*Alethe*, *FreeLLMAPI*, *MCP* e *A Onda / Dots*), comparando a dispersão espacial, densidade e proporção do `quadro inteiro` com o nosso gerador atual.

Continua o `PLANO-8.md` (tarefas 41 a 49). Mesmas regras dos planos anteriores: uma tarefa por vez, `tsc --noEmit`, `eslint --max-warnings=0`, `vitest` e testes Python verdes antes de fechar, verificação visual no navegador, textos em português e alteração mínima em `packages/`.

---

## Diagnóstico: por que o quadro da referência parece um mural vivo (e onde o nosso ainda tropeça)

### 1. Dispersão espacial e "efeito slides distantes no vazio"
Hoje `generate_fluxograma` em `scripts/lousa/gerar_aula.py` reutiliza `calcular_posicoes_moldura` com células fixas de `1600×900` + `GAP = 400` (`2000×1300` por passo). O efeito colateral no `quadro inteiro` é imediato:
- **Excesso de espaço vazio:** passos com 2 peças reservam o mesmo bloco gigante de `2000×1300`, criando 400–600 px de vazio preto entre seções e entre passos vizinhos.
- **Faixas compridas demais:** 2 ou 3 passos horizontais esticam a aula para `4000–6000 px` de largura; ao abrir o `quadro inteiro`, tudo encolhe até virar miniatura.
- **Saltos entre extremos:** sem noção de proximidade topológica, uma IA pode colocar um passo na extrema direita e ligar o próximo voltando para a extrema esquerda.

**Como as 4 aulas da referência resolvem isso:**
- **Empacotamento pelo conteúdo real (bounding box), não por células fixas:** entre passos da mesma seção há apenas **~40–90 px** (espaço para uma seta curta) e entre seções apenas **~100–140 px**.
- **Um "passo" é um foco de câmera sobre um cluster pequeno**, não um "slide" isolado. Vários passos convivem dentro da mesma área visual — inclusive dentro do **mesmo `grupo` tracejado** (ex.: passo 3 revela os cabeçalhos no topo da caixa; passo 4 revela os mockups logo abaixo; passo 5 revela as legendas/bonecos na base da mesma caixa).
- **Três topologias coesas e centralizadas (sem esticar para fora da tela):**
  1. **Espinha central + alas curtas** (*MCP*): o fluxo principal desce pelo centro; explicações, post-its, código e tabelas encostam à esquerda ou à direita **ao lado exato do nó que explicam** (~80–120 px de distância).
  2. **Árvore em leque / Hub-and-Spoke** (*FreeLLMAPI*, *Alethe*): 1 nó central abre setas curvas em leque para 4 a 7 cartões compactos (*pills*) lado a lado logo abaixo.
  3. **Faixas empilhadas alinhadas ao centro** (*Alethe*, *A Onda*): seções empilham verticalmente ao redor de um eixo central (`~1100–1600 px` de largura total), mantendo todo nó conectado fisicamente próximo de seus vizinhos.

### 2. Problemas concretos de código encontrados no teste de estresse (`hcescritorio-fluxos`)
1. **`pulso: true` em `tese` (`excalidraw-app/presentation/efeitos/pulso.ts`):** `criarEfeitoPulso` só desenha `ctx.rect`/`roundRect` (nunca `ellipse`) e recebe também os sub-elementos `text` da peça, desenhando **3 retângulos concêntricos** ao redor da elipse.
2. **Cabeçalho do Passo 1 colidindo com `grupo` em `linha: 1` (`gerar_aula.py`):** no modo fluxograma, o Passo 1 repete título + subtítulo da aula acima do cabeçalho da seção, empurrando o sublinhado verde para dentro da margem superior de `linha: 1`.
3. **Rótulos de seta invadindo cartões vizinhos (`gerar_aula.py`):** entre `col: 1` e `col: 2` o vão é ~75 px; rótulos horizontais em fonte `20px` com mais de ~6 caracteres (`entra no painel`, `obrigatório`, `libera transporte`) escrevem por cima das bordas dos cartões.
4. **Seta entre passos cruzando caixas intermediárias (`gerar_aula.py`):** `curva: true` usa deslocamento fixo curto e não desvia de cartões/post-its que estejam no caminho entre origem e destino.
5. **Títulos de cartão e post-its sem auto-ajuste:** título de ~21 caracteres quase toca as bordas internas do cartão `largura: 1`; post-it com 3 linhas em altura 1 faz o rótulo superior encostar na borda de cima.
6. **Sobreposições no HUD em `1280×800` (`Presentation.tsx` / `Presentation.scss`):**
   - `Sair (Esc)` encosta/sobrepõe o canto superior direito do painel `seções`.
   - No modo `quadro inteiro`, a barra inferior recorta a parte de baixo da última fileira de seções.
   - Pressionar `F` enquanto um botão da barra inferior está com foco não alterna `quadro inteiro`.
7. **Ritmo da cascata e transição após `revelar: "clique"`:** cadeias com 4 cartões + 3 setas levam >2,5–4 s para acender o último cartão; sair de um passo `revelar: "clique"` para um passo `auto` exibe um breve instante de tela vazia.
8. **`clique_expande: true` sem affordance nem disparo perceptível:** clicar num cartão com `clique_expande` não disparou a navegação (conflito com pan de botão esquerdo) e não havia pista visual de elemento clicável.
9. **Ausência de validação geométrica automática para IAs:** hoje uma IA só descobre colisões e vazamentos abrindo o navegador.

---

## Tarefas

### 50. Empacotador orgânico compacto no modo fluxograma (`gerar_aula.py`)
Trocar o grid esparso de `2000×1300` por um motor de layout compacto baseado na bounding box real de cada seção e passo — aproximando o resultado diretamente do mural das 4 referências.
- Em `scripts/lousa/gerar_aula.py` (dentro de `generate_fluxograma`):
  - Introduzir `"densidade": "compacto" | "amplo"` no roteiro (padrão `"compacto"` no modo fluxograma, preservando `"amplo"` caso alguma aula queira o grid antigo).
  - **Empilhamento real por bounding box:**
    - Cada seção mede a caixa real das suas peças (`minx, miny, maxx, maxy`) em vez de assumir `1600×900` fixo.
    - Espaçamento vertical padrão entre seções: **`GAP_SECAO_FLUXO = 120`** (em vez de `GAP = 400` + vazio interno da moldura).
    - Espaçamento padrão entre passos da mesma seção: **`GAP_PASSO_FLUXO = 70`** (vertical ou lateral), centralizando horizontalmente as seções em torno de um eixo comum `X = 0` para manter o quadro compacto e simétrico.
  - **Posicionamento relativo entre passos dentro da seção (`ancora`):**
    - Permitir no passo: `"posicao": "abaixo" | "direita" | "esquerda"` (padrão `"abaixo"` na espinha central) e `"ao_lado_de": "<id-de-peca>"` (opcional, com `"lado": "esquerda" | "direita" | "abaixo"`, deslocando o cluster do passo para ficar a ~`80–110 px` exatos da peça que ele explica — padrão *MCP* de espinha + alas!).
    - Permitir que um `grupo` com `"envolve": [...]` englobe IDs pertencentes a **passos diferentes** da mesma seção (recalculando o retângulo tracejado no final da seção, sem obrigar tudo a estar no mesmo passo — padrão *Alethe* e *A Onda*!).
  - **Cabeçalho enxuto no Passo 1:**
    - Quando `"capa": true` no modo fluxograma, **não repetir** o título e subtítulo gigantes da aula acima do cabeçalho da seção 1 (a Capa já abriu a aula). A seção 1 usa exatamente o mesmo cabeçalho compacto das seções 2+, eliminando a colisão com `grupo` na `linha: 1`.
    - Tornar `"capa": false` / `"encerramento": false` fácil e limpo também no modo fluxograma compacto (sem deixar buraco no topo ou na base do mural).
- Testes Python em `scripts/lousa/test_gerar_aula.py` validando:
  - altura total do quadro compacto muito menor que a do grid antigo (sem vãos > 180 px entre seções consecutivas);
  - `ao_lado_de` posicionando ala lateral colada ao nó alvo;
  - `grupo` envolvendo peças de dois passos distintos;
  - zero colisão entre cabeçalho da seção 1 e `grupo` na `linha: 1`.
- **Pronto quando:** uma aula de 4 seções e 10+ passos no modo fluxograma compacto fecha num mural denso (~`1200–1800 px` de largura, seções separadas por ~`120 px`), sem mares vazios e sem colisão no cabeçalho.

### 51. Peças compactas (*pills*), auto-ajuste de texto e setas que desviam de caixas (`gerar_aula.py`)
Eliminar as falhas tipográficas e de roteamento mais frequentes quando uma IA escreve conteúdo real.
- **Cartão compacto / pill (`cartao`):**
  - Adicionar `"variante": "padrao" | "compacto" | "pill"` (e `"altura"` menor automática quando não há `subtitulo`):
    - `"pill"`: largura ajustada ao texto (`~130–200 px`), altura `~56–68 px`, ideal para leques de 4 a 7 itens lado a lado (ex.: provedores, estratégias, ferramentas).
    - `"compacto"`: altura `~105 px`, bordas mais próximas do conteúdo para mapas densos.
  - Suportar `"layout": "leque"` ou helper simples para distribuir `N` cartões filhos centralizados abaixo de um nó pai (`de: "hub"`), gerando curvas orgânicas simétricas em leque.
- **Auto-ajuste de texto em `cartao`:**
  - Estimar largura do título (`chars * size * 0.56`); se ultrapassar `largura - 36 px`, reduzir gradualmente a fonte (piso `17px`) ou quebrar em 2 linhas automaticamente, ajustando `y` para manter centralização vertical.
- **Rótulo de seta protegido contra invasão (`seta.rotulo`):**
  - Em setas horizontais, calcular o vão real `vao = abs(x2 - x1)`. Se o rótulo estimado exceder `vao - 16 px`:
    - quebrar em 2 linhas ou reduzir a fonte para `15–16px`, e posicionar o rótulo acima da seta com pequena folga extra (e fundo opaco discreto opcional da cor do quadro quando cruzar linhas).
- **Auto-altura em `nota` (post-it):**
  - Calcular altura necessária (`padding_topo + altura_rotulo + n_linhas * line_height + padding_base`) e expandir `h` automaticamente caso o texto exceda a altura padrão da célula, garantindo que o rótulo superior nunca encoste na borda de cima.
- **Roteamento de seta com desvio de obstáculos (`curva`):**
  - Aceitar `"curva": "auto" | "cima" | "baixo" | "suave" | "s" | true | false`.
  - No modo `"auto"`, se a linha entre `de` e `para` interceptar o bounding box de alguma outra peça intermediária (não-`grupo`), arquear automaticamente a curva por cima ou por baixo (escolhendo o lado com menor sobreposição) para contornar o obstáculo.
- Testes Python cobrindo cartão `pill`, título longo em cartão `largura: 1`, rótulo de seta em vão curto, post-it com 4 linhas e seta desviando de cartão intermediário.
- **Pronto quando:** textos longos nunca vazam das caixas, rótulos de seta nunca invadem cartões vizinhos e setas entre passos contornam obstáculos automaticamente.

### 52. Validador geométrico (linter) embutido no `gerar_aula.py`
Dar à IA (e ao humano) feedback determinístico imediato sobre qualquer defeito visual no terminal, antes mesmo de abrir o navegador.
- Criar função pura `validar_geometria(elements, roteiro)` em `scripts/lousa/gerar_aula.py` executada ao final da geração:
  - Emite avisos claros (com ID da peça e passo) para 5 classes de defeito:
    1. **Sobreposição de caixas:** duas peças (exceto `grupo` envolvente e sub-elementos da mesma peça) com interseção de área > 0, ou cabeçalho de seção invadindo qualquer peça/grupo.
    2. **Rótulo de seta colidindo:** bounding box de `{seta}-rot` tocando qualquer cartão/nota/tabela/código.
    3. **Seta cruzando peça intermediária:** curva da seta interceptando caixa de peça que não é `de`, `para` nem `grupo`.
    4. **Salto excessivo entre nós conectados (anti-extremos):** seta conectando dois nós com distância horizontal > `1500 px` ou distância euclidiana > `1900 px` (alerta de dispersão ruim).
    5. **Estouro de texto:** largura/altura estimada de texto excedendo a caixa contêiner (`cartao`, `nota`, `tabela`, `codigo`).
  - Adicionar flag CLI `--strict` (retorna código de saída `1` se houver qualquer aviso) e `--json-avisos` (opcional) para pipelines automatizados.
  - Por padrão, imprimir resumo limpo ao gerar: `0 avisos geométricos` ou lista curta de avisos acionáveis.
- Testes Python com roteiros propositalmente quebrados provando que cada um dos 5 alertas dispara, e roteiro limpo retornando 0 avisos.
- **Pronto quando:** rodar `python scripts/lousa/gerar_aula.py roteiro.json saida.excalidraw --strict` valida automaticamente colisões, vazamentos e saltos extremos em milissegundos.

### 53. Corrigir efeito `pulso` para elipses (`tese`) e sub-elementos (`pulso.ts` + `gerar_aula.py`)
Corrigir o bug visual onde `pulso: true` na peça `tese` desenhava 3 retângulos ao redor da elipse.
- Em `excalidraw-app/presentation/efeitos/pulso.ts`:
  - Ignorar elementos `el.type === "text"` quando houver forma geométrica irmã no mesmo grupo/peça (ou, em geral, desenhar pulso apenas em formas contêineres `rectangle`, `ellipse`, `diamond`, salvo quando o próprio texto for uma peça isolada).
  - Quando `el.type === "ellipse"`, desenhar o halo pulsante com `ctx.ellipse(cx, cy, w / 2, h / 2, el.angle, 0, Math.PI * 2)` em vez de `ctx.rect`.
  - Respeitar `el.angle` (rotação) no pulso de retângulos/post-its inclinados.
- Em `scripts/lousa/gerar_aula.py`:
  - Em `attach_piece_anim`, aplicar `anim.pulso` apenas ao elemento principal da peça (`{pid}-box` quando existir), evitando duplicar o efeito nos textos internos.
- Testes unitários em `excalidraw-app/presentation/efeitos/pulso.test.ts` verificando chamada a `ctx.ellipse` para elipse, `ctx.roundRect` para cartão e ausência de retângulos extras em textos internos.
- **Pronto quando:** `"pulso": true` numa peça `tese` gera um único halo oval suave pulsando exatamente no contorno da elipse.

### 54. Polimento do HUD na apresentação, margem do `quadro inteiro` e atalho `F`
Resolver os 3 problemas de interface observados em `1280×800`.
- Em `excalidraw-app/presentation/Presentation.tsx` e `Presentation.scss`:
  - **Separar `Sair (Esc)` do painel `seções`:** alinhar `Sair (Esc)` acima com folga dedicada (ex.: `top: 12px` e painel `seções` começando em `top: 52px`) ou integrar o botão de saída ao topo do Chrome sem sobreposição em nenhuma largura de janela.
  - **Reservar margem inferior e lateral no `quadro inteiro`:** ao calcular o enquadramento do `quadro inteiro` (`fitBounds` / `calcularCameraQuadroInteiro`), descontar `~92 px` na base (altura da barra inferior + margem) e a largura da barra esquerda (`~68 px`) para que a última fileira nunca fique cortada pela barra.
  - **Atalho `F` sempre responsivo:** no handler global de `keydown`, não bloquear `KeyF` quando `document.activeElement` for um `<button>` da barra da apresentação (apenas ignorar dentro de `input`, `textarea` ou `contentEditable`), e chamar `e.currentTarget.blur()` nos cliques da barra inferior.
- Testes unitários para `calcularCameraQuadroInteiro` verificando reserva da barra inferior + verificação visual no navegador em `1280×800`.
- **Pronto quando:** em `1280×800`, `Sair (Esc)` não encosta no painel `seções`, o `quadro inteiro` mostra 100% da última fileira acima da barra inferior e a tecla `F` funciona após qualquer clique na barra.

### 55. Ritmo ágil da cascata, transição pós-`clique` e `clique_expande` funcional
Deixar a apresentação fluida e previsível em cadeias longas e nós interativos.
- **Teto de duração da cascata (`excalidraw-app/presentation/linhaDoTempo.ts`):**
  - Quando um passo em modo `auto` tiver muitos níveis de cascata (ex.: `>= 5` saltos entre nós e setas), comprimir dinamicamente o intervalo entre saltos para que o último nó apareça em no máximo **`~1600 ms`** (respeitando o multiplicador de velocidade lenta nas configurações).
  - Testes unitários em `linhaDoTempo.test.ts` comprovando que uma cadeia de 7 saltos termina dentro do teto sem perder a ordem topológica das setas.
- **Transição limpa após passo `revelar: "clique"` (`Presentation.tsx`):**
  - Ao avançar do último sub-item de um passo `revelar: "clique"` para um passo `auto`, iniciar imediatamente a animação de entrada junto com a câmera (sem janela de tela vazia).
- **`clique_expande` funcional e perceptível (`Presentation.tsx` + `navegadorSlide.ts`):**
  - No `handleNavPointerUp` do modo livre (arrasto esquerdo = pan), garantir que um clique sem arrasto (`dist < 6 px`) execute o hit-test de `irPara` / `cliqueExpande` e navegue para o passo alvo.
  - No hover sobre peça com `irPara`/`cliqueExpande`, mudar o cursor para `pointer` e desenhar um indicador sutil (ex.: badge `↗` discreto no canto ou realce suave na camada de efeitos) para o apresentador saber onde clicar.
- **Pronto quando:** cadeias de 4–5 nós acendem com ritmo vivo em ~1,5 s, sair de um passo `clique` não pisca vazio e clicar numa peça `clique_expande` avança imediatamente para o passo ligado.

### 56. Guia de composição de mural 2D para IAs (`docs/roteiro.md`)
Atualizar o manual que orienta qualquer IA a desenhar aulas no padrão visual das referências.
- Em `docs/roteiro.md`, adicionar uma seção prática **"Como desenhar um mural (guia para IAs)"** contendo:
  - **Os 3 padrões de composição** com exemplos mínimos de JSON:
    1. *Espinha central + alas* (`ao_lado_de`) — para arquiteturas, protocolos e fluxos com explicações laterais.
    2. *Árvore em leque* (`variante: "pill"` + setas em leque) — para listas de provedores, módulos, estratégias ou comparações.
    3. *Faixas compactas com grupo compartilhado* (`grupo` envolvendo peças de vários passos) — para comparações visuais e camadas progressivas.
  - **Regras de ouro numéricas e anti-padrões:**
    - Evitar seções compridas em linha reta com 3+ passos para a direita; preferir espinha vertical + alas curtas.
    - Nunca ligar por seta dois passos em extremos opostos do quadro; colocar o passo ligado logo abaixo ou ao lado (`ao_lado_de`) da peça de origem.
    - Orçamento de texto: título de cartão `≤ 18` caracteres (ou usar `largura: 1.3+`); rótulo de seta curto (`1–2` palavras); subtítulo em até 2 linhas.
    - Fluxo obrigatório de qualidade: gerar com `--strict` e corrigir todos os avisos geométricos antes de considerar a aula pronta.
- **Pronto quando:** `docs/roteiro.md` documenta todos os recursos novos das tarefas 50–55 e traz um checklist objetivo e exemplos copiáveis para IAs.

### 57. Reconstruir `hcescritorio-fluxos` como mural compacto de referência e validar no navegador
Validar o plano inteiro na prática refazendo a mesma aula multi-assunto do HC Escritório com o novo motor e comparando o resultado visual com o antes/depois.
- Reescrever `exemplos/hcescritorio-fluxos.roteiro.json` explorando:
  - **Densidade compacta** sem espaços vazios exagerados;
  - **Espinha central + alas** (ex.: Arquitetura base no centro com `core/storage.py` + nota de segurança acoplados ao lado direito de `API HCFMB`; Fluxo PS ↔ CDI no centro com tabela de SLA e código encostados logo abaixo/ao lado);
  - **Leque de pills** (ex.: as 5 etapas de Kits ou abas/regras em leque compacto);
  - **`grupo` compartilhado** entre dois passos e `tese` oval com `"pulso": true` funcionando limpo;
  - **`clique_expande: true`** testado com clique real no navegador.
- Rodar `python scripts/lousa/gerar_aula.py exemplos/hcescritorio-fluxos.roteiro.json aulas/hcescritorio-fluxos.excalidraw --strict` → **0 avisos**.
- Verificação visual no navegador (`1280×800`): conferir cada passo, pulso oval na tese, clique em `clique_expande`, atalho `F`, `Sair (Esc)` sem colisão e `quadro inteiro` denso, simétrico e sem recorte na barra inferior.
- **Pronto quando:** `hcescritorio-fluxos.excalidraw` passa no `--strict` com 0 avisos e o `quadro inteiro` tem densidade, equilíbrio e leitura no mesmo patamar das aulas de referência.

---

## Ordem recomendada de execução

1. **50** (empacotador orgânico compacto + cabeçalho limpo no passo 1) — maior salto visual no `quadro inteiro`.
2. **51** (cartões `pill`/compactos + auto-ajuste de texto + desvio de setas).
3. **52** (validador geométrico `--strict` no `gerar_aula.py`) — trava de qualidade para toda aula futura.
4. **53** (`pulso.ts` elíptico sem retângulos nos textos).
5. **54** (HUD `Sair (Esc)`, margem do `quadro inteiro`, atalho `F`).
6. **55** (ritmo da cascata, transição pós-`clique`, `clique_expande` clicável).
7. **56** (`docs/roteiro.md` com padrões de mural para IAs).
8. **57** (refazer e validar `hcescritorio-fluxos` no navegador como prova final).
