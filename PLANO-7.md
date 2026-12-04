# Plano 7 da Lousa: quadro 2D em malha de blocos e caminho mapeado

Plano para outra IA executar, uma tarefa por vez. Continua o `PLANO-6.md` (tarefas 27 a 34). Mesmas regras: uma branch por tarefa (`tarefa/<numero>-<nome-curto>`), um PR por tarefa, `tsc --noEmit`, `eslint --max-warnings=0` e `vitest` antes do PR, print ou GIF curto no PR, textos novos em português, mexer o mínimo possível em `packages/`.

## Objetivo e decisões aprovadas pelo Paulo

Transformar a Lousa de uma sequência apenas vertical (estilo slide empilhado) em um **quadro 2D em malha de blocos**, em que seções e passos podem crescer para **direita, baixo, esquerda e cima** com um **caminho mapeado** explícito indicando a ordem de apresentação.

Decisões já fechadas com o Paulo:
- **Modo `F` (quadro completo):** mostrar **todos os passos** no panorama (não ocultar passos intermediários; o valor do quadro completo está em enxergar a aula inteira).
- **Compatibilidade:** aulas antigas sem `customData.ordem` devem continuar funcionando exatamente como hoje.
- **Ecossistema completo:** além do motor 2D, criar **botões no editor**, **visualização do caminho**, **documentação** (`docs/roteiro.md` e ajuda) e **regras claras para IAs** montarem aulas 2D no futuro.

## Como é hoje (lido do código)

- A transição de câmera entre seções (`excalidraw-app/presentation/Presentation.tsx`) e o modo quadro completo `F` (`computeBoardBounds` + `cameraForBox`) **já são 2D**: interpolam `scrollX`, `scrollY` e `zoom` entre `(currentFrame.x, currentFrame.y)` e `(newFrame.x, newFrame.y)`.
- Hoje a Lousa só é vertical porque **4 lugares ordenam molduras apenas por `y`**:
  1. `excalidraw-app/presentation/Presentation.tsx` (`res.sort((e1, e2) => e1.y - e2.y)`)
  2. `excalidraw-app/lousa/novoBloco.ts` (`getOrderedFrames`)
  3. `excalidraw-app/lousa/passoAtual.ts` (`ordenarMolduras`)
  4. `excalidraw-app/lousa/config.ts` (`lerConfigDaAula`)
- No gerador (`scripts/lousa/gerar_aula.py`), todas as molduras são empilhadas em `x = 0` com `fy` crescendo apenas para baixo.

## Decisões de formato (sem quebrar arquivos `.excalidraw`)

Tudo continua em `customData` das molduras (`frame`):
- **`customData.ordem`** (número inteiro `1, 2, 3...`): define a posição exata da moldura no caminho mapeado da apresentação, independente de `x` e `y`.
- **`customData.pos`** (opcional, `[col, lin]`): coordenada lógica da célula na malha 2D (ex.: `[0, 0]`, `[1, 0]`, `[1, 1]`, `[0, 1]`).
- **Malha 2D padrão:**
  - Moldura: `1600 × 900 px` (`FRAME_WIDTH`, `FRAME_HEIGHT`).
  - Respiro entre blocos: `FRAME_GAP = 400 px` (ou `GAP_SECAO` quando configurado).
  - Passo da malha: `STEP_X = 2000 px`, `STEP_Y = 1300 px`.
- **Regra de ordenação única (`ordenarMolduras`):**
  1. Se houver `customData.ordem` numérico finito, ordena por `ordem` crescente.
  2. Empate ou ausência de `ordem`: prefixo numérico do nome (`01 - ...`, `02 - ...`).
  3. Fallback legado: `y` crescente, depois `x` crescente.

## Tarefas

### 35. Ordenação única pelo caminho mapeado (`customData.ordem`)
Base técnica para que molduras em qualquer posição 2D mantenham a sequência exata da apresentação.
- Atualizar `ordenarMolduras(elements)` em `excalidraw-app/lousa/passoAtual.ts` para aplicar a regra de 3 níveis: `customData.ordem` → prefixo numérico do nome → `y`, depois `x`.
- Fazer `getOrderedFrames` (`novoBloco.ts`), `Presentation.tsx`, `config.ts` e `NavegadorEditor.tsx` usarem essa mesma função `ordenarMolduras` (eliminar os `.sort((a, b) => a.y - b.y)` duplicados).
- Criar helper puro `normalizarOrdens(elements)` que atribui `customData.ordem` sequencial (`1..N`) quando o usuário começa a usar recursos 2D ou reordenação.
- Testes unitários em `excalidraw-app/lousa/passoAtual.test.ts` cobrindo:
  - molduras posicionadas à direita, esquerda e acima seguindo `customData.ordem`;
  - fallback por prefixo numérico e fallback legado por `y` e `x` (aulas antigas inalteradas).
- **Pronto quando:** uma aula com 4 molduras em quadrado (`direita → baixo → esquerda → cima`) roda na ordem `1 → 2 → 3 → 4` na apresentação e no navegador do editor.

### 36. Motor de malha 2D, criação direcional e reordenação (`novoBloco.ts`)
- Definir `DirecaoBloco = "baixo" | "direita" | "esquerda" | "cima"`, `STEP_X = FRAME_WIDTH + FRAME_GAP` (`2000`) e `STEP_Y = FRAME_HEIGHT + FRAME_GAP` (`1300`).
- Criar função pura `proximaCelulaLivre(frames, origem, direcao)` em `excalidraw-app/lousa/novoBloco.ts`:
  - Calcula a célula lógica `(col, lin)` da moldura de origem (`Math.round(origem.x / STEP_X)`, `Math.round(origem.y / STEP_Y)`).
  - Avança 1 célula na `direcao` pedida (`direita: +1,0`, `esquerda: -1,0`, `baixo: 0,+1`, `cima: 0,-1`).
  - **Regra anti-colisão:** se já existir alguma moldura ocupando a região alvo (interseção de caixas com margem), continua avançando na mesma direção até encontrar a primeira célula livre. Nunca sobrepõe molduras.
- Estender `criarNovaSecao(elements, opts?: { origemFrameId?: string; direcao?: DirecaoBloco; titulo?: string })` e `criarNovoPasso(elements, selectedElementIds, opts?: { focusSelected?: boolean; direcao?: DirecaoBloco })`:
  - Passam a aceitar `direcao` (padrão `"baixo"` para manter compatibilidade).
  - Gravam `customData.ordem` (inserindo na sequência após o passo/seção de origem ou no fim, renumerando sem buracos) e `customData.pos`.
  - `criarTelaInicial` coloca `ordem: 1` (e empurra as demais `+1`) em célula livre acima/à esquerda; `criarSlideFinal` coloca no fim da ordem em célula livre.
- Criar `reordenarMoldura(elements, frameId, delta: -1 | 1)` para mover uma moldura para antes/depois no caminho mapeado alterando apenas `customData.ordem` (sem mover `x, y`).
- Testes unitários em `excalidraw-app/lousa/novoBloco.test.ts`: criação nas 4 direções, salto anti-colisão quando a célula vizinha está ocupada e reordenação preservando coordenadas físicas.
- **Pronto quando:** todos os testes unitários da malha 2D e reordenação passam sem quebrar nenhum teste existente.

### 37. Botões direcionais e reordenação no editor
Dar controles visuais diretos para montar o quadro 2D sem mexer em JSON.
- No painel lateral do editor (`NavegadorEditor.tsx`) e no menu `AulasMenu.tsx` (conectados via `App.tsx`):
  - Adicionar controle direcional para **+ Seção** com 4 botões rápidos (**→ Direita**, **↓ Abaixo**, **← Esquerda**, **↑ Acima**) relativos à moldura atual (e opção de direção também para **+ Passo** se desejado).
  - Na lista de passos/seções (`NavegadorPassos.tsx`), incluir botões discretos **↑** e **↓** (mover antes/depois no caminho) visíveis no modo editor, chamando `reordenarMoldura`.
  - Ao criar uma moldura em qualquer direção, animar a câmera do editor até ela (`scrollToContent`) e selecioná-la.
- Atualizar `AjudaMenu.tsx` explicando como criar seções em 4 direções e reordenar o caminho no editor.
- **Pronto quando:** no editor, é possível montar uma aula indo para direita, depois baixo, depois esquerda e cima usando os botões, reordenar dois passos pelo painel e confirmar na apresentação que a câmera desliza seguindo o novo caminho.

### 38. Guia visual do caminho no editor e no quadro completo (`F`)
Mostrar visualmente "qual bloco vai para qual" no quadro infinito.
- Criar camada/overlay leve (ex.: `excalidraw-app/lousa/CaminhoOverlay.tsx` ou efeito na `CamadaEfeitos`) que desenha linhas tracejadas discretas com seta e número (`1 → 2 → 3...`) conectando as molduras na ordem de `ordenarMolduras`:
  - Usar `cenaParaTela` (já existente em `efeitos/camada.ts`) para acompanhar zoom e pan em tempo real.
  - Conectar da borda de saída da moldura `i` até a borda de entrada da moldura `i + 1` (usando a direção real entre os centros), com etiqueta pequena de número.
- Adicionar opção **Mostrar caminho no quadro** em `excalidraw-app/lousa/config.ts` e `ConfigMenu.tsx` (padrão `true` no editor, `false` ou opcional no modo `F` da apresentação, persistida em `localStorage` / `lousa-config.json`).
- **Pronto quando:** no editor, uma aula 2D exibe claramente o trajeto `1 → 2 → 3 → 4` entre os blocos; desligar a opção nas Configurações oculta a guia imediatamente.

### 39. Gerador 2D (`scripts/lousa/gerar_aula.py`)
Permitir que humanos e IAs gerem aulas 2D de forma declarativa no `roteiro.json`, sem calcular pixels.
- Suportar **3 modos** no `roteiro.json` (se nenhum for informado, mantém o empilhamento vertical atual):
  1. **Automático (`"layout": "quadro"` na raiz do roteiro):** distribui as seções em malha 2D automaticamente (ex.: serpente com 3 colunas configurável via `"colunas_quadro": 3` — vai para direita até completar a linha, desce 1 linha e volta para a esquerda, mantendo transições sempre vizinhas).
  2. **Relativo por seção (`"direcao": "direita" | "baixo" | "esquerda" | "cima"` na seção):** posiciona o bloco da seção na próxima célula livre nessa direção em relação à seção anterior.
  3. **Coordenada explícita por seção (`"pos": [col, lin]` na seção):** posiciona a seção exatamente na célula `(col, lin)` da malha (ex.: mapa central com visão geral em `[0, 0]` e ramificações em `[1, 0]`, `[0, 1]`, `[-1, 0]`, `[0, -1]`).
- **Regra para passos internos da mesma seção:** passos adicionais de uma mesma seção ficam agrupados no bloco da seção (ou seguem a direção configurada em `"direcao_passos"`, padrão `"baixo"`, respeitando anti-colisão global da malha para nunca invadir outra seção).
- Gravar `customData.ordem` (`1..N`) e `customData.pos` em todas as molduras geradas.
- Garantir que `capa`, `encerramento`, `navegador` (`irPara`) e câmera de transição entre seções continuem funcionando em qualquer geometria 2D (horizontal, para cima e diagonal).
- Adicionar teste Python automatizado validando:
  - nenhuma moldura se sobrepõe (bounding boxes disjuntos);
  - `customData.ordem` segue a sequência exata dos passos;
  - modos `"layout": "quadro"`, `"direcao"` e `"pos"` geram as coordenadas esperadas.
- **Pronto quando:** gerar uma aula com `"layout": "quadro"` e outra com `"direcao"` produz `.excalidraw` válido, sem sobreposição, e a apresentação desliza suavemente nas 4 direções e mostra todos os passos no modo `F`.

### 40. Documentação, guia para IAs e aula de exemplo em quadro 2D
Garantir que qualquer IA (Claude, Antigravity, Codex, etc.) saiba criar aulas 2D de alta qualidade automaticamente no futuro.
- Atualizar `docs/roteiro.md` com uma seção dedicada **"Quadro 2D (malha de blocos e caminho)"**:
  - Sintaxe e exemplos prontos de `"layout": "quadro"`, `"direcao"` e `"pos"`.
  - Tabela de escolha de layout para IAs:
    - Fluxo sequencial/pipeline → seções crescendo para `"direita"`.
    - Aula longa (6+ seções) → `"layout": "quadro"` (serpente 2D).
    - Arquitetura / mapa mental / visão geral + módulos → `"pos"` em estrela ou grade 2D.
  - Regras de ouro para a IA (ex.: evitar saltos longos desnecessários entre seções vizinhas na ordem, usar `navegador: "aula"` na capa/visão geral para pular direto para qualquer região do quadro).
- Atualizar o guia de referência de criação de aulas na Lousa (`README.md` / nota na Base de Conhecimento) apontando para o formato 2D.
- Criar aula de exemplo `exemplos/quadro-2d.roteiro.json` → `aulas/quadro-2d.excalidraw` (ou atualizar `tour-recursos` com uma variante 2D) demonstrando movimentos para direita, baixo, esquerda e cima, com navegação clicável (`irPara`) e panorama completo no modo `F`.
- **Pronto quando:** `docs/roteiro.md` está completo, a aula `quadro-2d.excalidraw` abre na apresentação com deslizes em 4 direções e o modo `F` exibe todos os passos organizados em quadro 2D.

## Ordem sugerida

1. **35** (ordenação única por `customData.ordem` — pré-requisito para todo o resto).
2. **36** (motor de malha 2D + anti-colisão + reordenação).
3. **37** (botões direcionais e reordenação no editor).
4. **38** (guia visual do caminho no quadro).
5. **39** (gerador 2D em `gerar_aula.py`).
6. **40** (documentação, ensino para IAs e aula de exemplo 2D).

## Riscos e cuidados

- **Sobreposição entre passos internos e seções vizinhas:** se uma seção em `(0, 0)` tiver 4 passos empilhados para baixo (`y = 0, 1300, 2600, 3900`), uma seção vizinha pedida `"baixo"` de `(0, 0)` precisa começar abaixo do *último* passo da seção `(0, 0)` (célula livre `(0, 4)`), e não em `(0, 1)`. A regra anti-colisão na malha resolve isso automaticamente desde que considere todas as molduras existentes.
- **Modo `F` com muitos passos em 2D:** como o Paulo decidiu manter **todos os passos** visíveis no modo `F`, o layout em grade/serpente 2D na verdade *melhora* o modo `F` (o retângulo envolvente fica mais próximo de 16:9 do que uma tripa vertical gigante, deixando o zoom muito mais legível!).
- **Desempenho da guia visual (tarefa 38):** desenhar apenas segmentos entre `N` molduras (ex.: 10 a 30 linhas no `<canvas>`), nunca disparar `onChange` do Excalidraw nem gravar as setas-guia como elementos reais da cena.
- **Renomeação e duplicação:** se o usuário duplicar uma moldura manualmente com `Ctrl+D`, o `customData.ordem` duplicado empata e cai no fallback de `y`/`x` sem quebrar nada; o botão de reordenar normaliza as ordens para `1..N`.
