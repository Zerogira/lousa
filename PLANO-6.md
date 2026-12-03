# Plano 6 da Lousa: início, navegação e ferramentas para criar animações

Plano para outra IA executar, uma tarefa por vez. Continua o `PLANO-4.md` (tarefas 25 e 26, já feitas) e o `PLANO-5-analise.md` (componente de passos no slide, ainda **sem ok do Paulo**, não entra aqui).

Regras: uma branch por tarefa (`tarefa/<numero>-<nome-curto>`), a partir da `main` atual; um PR por tarefa; `yarn test:typecheck` e `yarn test` antes do PR (com Node 22; o `run.bat` já coloca o 22 no PATH quando o fnm existe); print ou GIF curto no PR; textos novos em português; não mexer em `packages/` além do necessário.

**Antes de começar:** há mudanças não commitadas na pasta do PC, feitas por outra IA (tela inicial, slide final, `novoBloco`, `AulasMenu`, `gerar_aula.py`, `package.json`, `yarn.lock`, aula do HC Auditor, `docs/roteiro.md`). O Paulo confirmou que **nada disso deve ser removido**: essas mudanças ficam na pasta local. Antes de a tarefa 27 começar, a IA deve listar essas mudanças (`git status`), ler o que cada uma faz e avisar quais arquivos a tarefa 27 vai tocar, para não sobrescrever trabalho não commitado. Commitar só depois de integrar com o trabalho desta tarefa, em commit separado.

## Como é hoje (lido do código)

- **Tela inicial:** ao abrir a Lousa cai direto no editor do Excalidraw. Não há tela de entrada.
- **Sair da apresentação:** `.lousa-sair-btn` em `Presentation.scss` fica `position: absolute; top: 10px; left: 50%` (centro do topo), com opacidade 35%. Pelo relato, não responde a clique.
- **Biblioteca:** o botão vem do próprio Excalidraw (`App.tsx`, biblioteca) e aparece no topo central do editor.
- **Menu Aulas:** `AulasMenu.scss`, `.lousa-aulas__dropdown` usa `position: absolute; top: calc(100% + 6px)`, mas o contêiner da barra do topo tem `z-index` menor que a barra de ferramentas do Excalidraw, então o menu abre por baixo dela.
- **Seções na aula:** `gerar_aula.py` usa `GAP = 400` entre molduras (`fy = i * (H + GAP)`), e cada passo tem 900 px de altura. A distância visual entre as seções é a mesma do que entre passos.
- **Animações:** existem três entradas de peça (`fade`, `surgir`, `crescer`, `giz`, `tracar` nas setas) e fluxo, mas **nenhuma UI** para escolher nada disso. Tudo é configurado no roteiro JSON (`animacao`, `entrada`, `ordem`, `fluxo`, `foco`), que o Paulo não consegue editar pela Lousa. Por isso ele tentou à mão e não conseguiu.

## Tarefas

### 27. Tela inicial estilo IDE
- Ao abrir a Lousa sem `?aula=` e sem `#presentation=`, mostrar uma tela de entrada, no meio da janela:
  - **título** grande ("Lousa") com a frase de uma linha;
  - botões **Abrir aula** (abre o seletor de arquivo `.excalidraw`, como o Abrir atual) e **Abrir pasta de aulas** (abre a pasta padrão);
  - **Aulas recentes**: lista de 3 a 4 aulas usadas por último, com nome e data, como as telas de início do Claude ou do Cursor. Clicar abre a aula.
  - Botão **Novo quadro em branco** (abre o editor vazio).
- **Pasta padrão de aulas:** uma pasta fixa, configurável nas Configurações (padrão `aulas/` do projeto). Guardada no `lousa-config.json` (já existe, tarefa 19 do PLANO-3). Se a pasta não existir, criar.
- **Histórico:** guardar no `lousa-config.json` a lista das últimas 8 aulas abertas (caminho e data), atualizada a cada abertura. Mostrar só as 4 primeiras.
- Tela inicial e editor são a mesma rota; a tela some depois de abrir uma aula ou um quadro em branco. Atalho `Ctrl+O` continua abrindo o arquivo.
- **Pronto quando:** abrir a Lousa mostra a tela inicial; "Aulas recentes" lista a última aula aberta e abre ao clicar; a pasta padrão pode ser trocada nas Configurações e é lembrada.

### 28. Sair da apresentação e remover o botão Biblioteca
- **Sair:** mover o botão "Sair" para o canto superior direito, visível (opacidade 70% em repouso), com o rótulo "Sair (Esc)". Corrigir o clique: investigar por que não responde (provável: camada de cliques `presentation-overlays` ou o `pointerdown` em captura que faz `stopPropagation`). Teste: clicar com o mouse e confirmar que volta ao editor no mesmo passo.
- **Biblioteca:** esconder o botão de Biblioteca do topo (no editor e na apresentação). Não remover o código da biblioteca do Excalidraw, só a entrada na barra. Se a biblioteca for útil depois, fica no menu principal.
- **Pronto quando:** o botão Sair está no canto superior direito, clicável, e sai da apresentação; o botão Biblioteca não aparece mais no topo.

### 29. Menu Aulas por cima da barra de ferramentas
- O dropdown do menu (≡ e "Aulas") deve abrir **por cima** de tudo, inclusive da barra de ferramentas do Excalidraw. Dar ao contêiner da Lousa `z-index` maior que o da barra (conferir o valor atual da barra no SCSS do Excalidraw e ficar acima).
- Garantir que o dropdown não fica cortado pela borda da janela em telas pequenas (largura mínima de 240 px e rolagem própria).
- **Pronto quando:** abrir o ≡ ao lado de "Aulas" mostra a lista inteira por cima da barra, em tela de 1366×768 e em 1920×1080.

### 30. Distância entre seções na aula
- Hoje cada seção ocupa o mesmo espaço vertical que um passo. Para dar continuidade, a distância **entre seções** deve ser menor que a distância **entre passos da mesma seção**, sem cortar nada.
- No gerador (`gerar_aula.py`): quando a próxima moldura começa uma seção nova, usar um espaçamento menor (ex.: `GAP_SECAO = 160`, em vez de `GAP = 400`). Passos dentro da mesma seção continuam com `GAP`.
- Ajustar o cálculo de `fy` para somar o espaço certo (acumulado, não `i * (H + GAP)`).
- Conferir que a câmera e a navegação por seção (PageDown/PageUp) continuam centralizando certo, e que o painel de seções não depende da distância fixa.
- **Pronto quando:** a aula `tour-recursos` tem a transição entre seções visivelmente mais curta que a entre passos, e nenhuma moldura se sobrepõe.

### 31. Ajuda e aula de tutorial de animações
- **Ícone de interrogação** (?) no canto superior direito do editor (ao lado de Configurações). Abre um painel com:
  - o que é um passo, uma seção e uma peça;
  - como colocar animação numa **seta**: escolher o tipo (traçar, giz, surgir), a velocidade e o fluxo (bolinha);
  - como colocar animação num **card**: entrada (surgir, fade, crescer, giz), ordem de entrada, e o destaque (foco);
  - link para abrir a **aula de tutorial** (tarefa 32).
- Ajuda sem UI de edição não resolve (o Paulo tentou manualmente e não conseguiu). Por isso a tarefa 32 é obrigatória junto.
- **Pronto quando:** o ? abre o painel com esses quatro pontos e o link da aula de tutorial.

### 32. Aula de tutorial: "Como animar uma aula"
- Criar `aulas/tutorial-animacoes.excalidraw` pelo gerador, com roteiro `exemplos/tutorial-animacoes.roteiro.json`. Passos curtos, um recurso por passo:
  1. o que é um passo e uma seção;
  2. um card entrando com `surgir`, depois com `crescer`, depois com `giz`;
  3. uma seta traçada, e a mesma seta com fluxo (bolinha);
  4. ordem de entrada: três cards em ordem diferente da posição;
  5. modo foco: um passo que acende só um card;
  6. como revelar um por clique (`revelar: "clique"`).
- Cada passo mostra, na própria moldura, o trecho de roteiro JSON que o produziu (texto curto), para quem quer copiar.
- **Pronto quando:** a aula abre pelo ?, e cada passo funciona na apresentação.

### 33. Editor de animação pela interface (o que falta para o Paulo, sem JSON)
Esta é a tarefa que resolve o "não consegui usar nada à mão".
- Ao **selecionar uma peça** no editor, aparece um pequeno painel "Animação" (ao lado da barra de propriedades do Excalidraw) com:
  - **Entrada:** surgir, fade, crescer, giz (ou "padrão");
  - **Ordem:** número (1, 2, 3...), com botões "anterior" e "próxima";
  - **Destaque (foco):** liga e desliga, para este passo;
  - **Fluxo** (só em setas): ligado/desligado, cor, velocidade, sentido.
- Os valores são gravados em `customData.anim`, `customData.fluxo` e `customData.foco` da peça, o mesmo formato que o gerador e o `linhaDoTempo.ts` já leem. Não criar formato novo.
- Um botão **Visualizar passo** roda a animação daquele passo no próprio editor (sem entrar na apresentação).
- Testes em `excalidraw-app/lousa/animacaoPeca.test.ts`: os valores escolhidos viram o `customData` esperado e a leitura faz o caminho inverso.
- **Pronto quando:** numa aula em branco, o Paulo cria um card, escolhe "crescer" e ordem 2 sem escrever JSON, e a apresentação mostra esse efeito.

### 34. Salvar a aula com as animações
- A tarefa 33 grava em `customData`, que já vai junto no arquivo `.excalidraw`. Conferir que salvar e reabrir mantém os valores, e que o botão "Salvar como" (tarefa 27) escreve no formato da Lousa.
- **Pronto quando:** salvar, fechar a Lousa e reabrir mostra as mesmas animações no painel de cada peça.

## Ordem sugerida

1. **28** e **29** (rápidas, corrigem o que incomoda agora).
2. **30** (curta, muda só o gerador e a aula de exemplo).
3. **27** (tela inicial e histórico; depende de decidir o destino das mudanças não salvas da outra IA).
4. **33** e **34** (editor de animação; é a que o Paulo mais precisa, e a que tem mais risco).
5. **31** e **32** (ajuda e tutorial; por último, porque descrevem a interface pronta).

## Riscos

- **Tarefa 27:** o histórico e a pasta padrão dependem de acesso a arquivos no PC. Quando o app roda no navegador, não dá para listar uma pasta do disco. Decisão do Paulo: **sim, um serviço local (backend) sobe junto com o `run.bat`** e expõe a lista da pasta de aulas, a leitura e a gravação de arquivos dentro da pasta padrão, e o histórico. Só escuta em `localhost`, e só lê e grava dentro da pasta de aulas configurada.
- **Tarefa 33:** o painel de propriedades do Excalidraw ocupa o mesmo lugar. Testar sobreposição com a barra de ferramentas e com a biblioteca.
- **Tarefa 30:** diminuir o espaço entre seções pode fazer o cabeçalho de uma seção cobrir o último passo da anterior no painel de seções. Conferir com as aulas de 3 e 8 seções.
- **Tarefa 28:** o clique morto pode vir de mais de uma camada. Testar primeiro com o `Playwright` clicando no ponto exato do botão e verificando `document.elementFromPoint`.
