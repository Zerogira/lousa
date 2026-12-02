# Plano 4 da Lousa: apresentar na mesma guia e navegador no editor

Continua o `PLANO-3.md` (tarefas 15 a 24). Mesmas regras: uma branch por tarefa, um PR por tarefa, `yarn test:typecheck` e `yarn test:code` antes do PR, print ou GIF curto no PR, textos em português, mexer o mínimo possível em `packages/`.

**Antes de começar:** o trabalho do PLANO-3 está no PC mas ainda não está no GitHub (a `main` está em `34064a6`). Commitar e enviar antes.

## Como é hoje (lido do código)

- **Apresentar** (`packages/excalidraw/actions/actionPresentation.tsx`) abre **outra guia** com `#presentation=N` (`window.open(..., "_blank")`). A guia nova pede a cena à guia do editor por `BroadcastChannel` (`NEED_DATA_MESSAGE` em `App.tsx`).
- `ExcalidrawApp` (fim de `App.tsx`) decide **uma vez só**, ao carregar a página, se mostra o editor ou a apresentação (`useMemo` sobre `isPresentationLink`).
- O painel de seções e passos existe **só** dentro de `Presentation.tsx` (`.lousa-steps`, `.lousa-sections`), montado a partir de `buildSections(frames)` (`lousa/sections.ts`).

## Tarefas

### 25. Apresentar na mesma guia
- O botão **Apresentar** (rodapé, menu e paleta de comandos) entra no modo apresentação **na mesma guia**, sem recarregar.
- **Como fazer, sem perder nada do editor:** manter o editor montado e mostrar a apresentação **por cima**, em tela cheia (`position: fixed; inset: 0`), em vez de trocar um pelo outro. Assim não se perde desfazer/refazer, seleção, zoom nem alterações não salvas. Trocar o editor pela apresentação seria pior: ao voltar, o `?aula=` da URL recarregaria a aula do arquivo e jogaria fora as edições.
  - `actionPresent`: em vez de `window.open`, só trocar o hash (`window.location.hash = "#presentation=N"`). É uma linha em `packages/`.
  - `ExcalidrawApp`: ouvir `hashchange`. Com `#presentation=N`, renderizar `<Presentation />` por cima do `<ExcalidrawWrapper />`; sem o hash, esconder.
  - Dados: passar a cena direto do editor para a apresentação (elementos, `appState` e `files` de `excalidrawAPI`) por props ou por um contexto pequeno. O `BroadcastChannel` continua só para o caso da guia separada.
- **Sair:** `Esc` (quando a caneta não estiver ativa; com a caneta, o primeiro `Esc` volta a apontar e o segundo sai), botão "Sair" discreto no canto e o botão voltar do navegador (o hash some). Ao sair, o editor centraliza na moldura do passo em que a apresentação parou.
- **Tela cheia:** ao entrar, pedir `document.documentElement.requestFullscreen()` (opção no menu de configurações, ligada por padrão); ao sair, sair da tela cheia.
- **Teclas e mouse:** enquanto a apresentação estiver por cima, o editor não pode receber teclado, roda do mouse nem cliques. A apresentação já faz `stopPropagation` em captura; conferir que nenhum atalho do editor dispara (testar `P`, `E`, `L`, `F`, `D`, `Delete`, `Ctrl+Z`).
- Conferir que duas instâncias do `<Excalidraw>` na mesma página não brigam: `window.EXCALIDRAW_THROTTLE_RENDER` (a apresentação desliga; ao sair, devolver o valor anterior), fontes e o store do Jotai.
- **Manter a opção antiga** no menu: "Apresentar em outra guia" (para projetar numa segunda tela), que faz o que o botão faz hoje.
- **Pronto quando:** clicar em Apresentar entra na apresentação na mesma guia, `Esc` volta ao editor no mesmo estado (incluindo desfazer), e o link `#presentation=3` aberto direto ainda funciona.

### 26. Navegador de seções e passos no editor
- O mesmo painel da direita da apresentação aparece também no **editor**: seções com o quadradinho numerado, passos da seção, clique para ir.
- **Componente único:** tirar o painel de dentro de `Presentation.tsx` para `excalidraw-app/lousa/NavegadorPassos.tsx` (props: `sections`, `indiceAtual`, `aoEscolher`, `recolhido`, `aoRecolher`, e os botões extras que cada modo quiser). A apresentação e o editor usam o mesmo componente e o mesmo visual.
- **No editor:**
  - Lista feita com `buildSections` sobre as molduras da cena. Recalcular só quando as molduras mudarem (id, nome ou `y`), não a cada `onChange`, para não pesar.
  - Clicar num passo: `excalidrawAPI.scrollToContent(moldura, { fitToViewport: true, viewportZoomFactor: 0.9, animate: true })` e selecionar a moldura.
  - **Passo atual:** a moldura selecionada; sem seleção, a moldura mais perto do centro da tela.
  - Botões no rodapé do painel: **+ Passo**, **+ Seção** (os mesmos de `novoBloco.ts`) e **Apresentar daqui** (entra na apresentação, tarefa 25, a partir do passo atual).
  - Duplo clique no nome do passo: renomear a moldura (mantendo o formato `Seção > Passo`).
  - Recolher e mostrar: botão no topo do painel e atalho `Alt+Shift+N`. **Não usar `P`, `F`, `E`, `L`, `D`** no editor, porque já são ferramentas do Excalidraw. Guardar a escolha no navegador.
  - Não cobrir a barra de ferramentas nem a biblioteca do Excalidraw: o painel fica abaixo do topo e some (ou recolhe) quando a barra lateral da biblioteca abrir.
- Aula sem `>` nos nomes: mesma lista plana de passos da apresentação.
- **Pronto quando:** na aula `tour-recursos`, dá para ir de uma seção a outra no editor pelo painel, criar um passo pelo painel e apresentar a partir dele.

## Ordem sugerida

**25** e depois **26** (o botão "Apresentar daqui" do painel usa a 25).

## Riscos

- Duas instâncias do Excalidraw na mesma página (editor por baixo e apresentação por cima): testar desempenho e atalhos com a aula de 18 passos.
- Tela cheia exige um clique do usuário; se o navegador recusar, seguir sem tela cheia, sem mensagem de erro.
