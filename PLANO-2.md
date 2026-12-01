# Plano 2 da Lousa: navegador de seções e quadro sem cara de slide

Plano para outra IA executar, uma tarefa por vez. Continua o `PLANO.md` (tarefas 1 a 7, já feitas no PC do Paulo). Mesmas regras do `PLANO.md`: uma branch por tarefa (`tarefa/<numero>-<nome-curto>`), um PR por tarefa, `yarn test:typecheck` e `yarn test:code` antes do PR, print do navegador no PR, textos novos em português, mexer o mínimo possível em `packages/`.

**Antes de começar:** commitar e subir para o GitHub o que já está no PC (nada disso foi para o repositório ainda). Não commitar o arquivo solto `excalidraw-app/vite.config.mts.timestamp-*.mjs`; pôr `*.timestamp-*.mjs` no `.gitignore`.

## O que existe hoje (lido do código no PC)

- **Painel direito "passos"** (`Presentation.tsx`, classe `.lousa-steps`): lista **plana**, uma linha por moldura, com o passo atual em verde e clique para pular. Não tem seções, ícones nem títulos de parte. Fica flutuando por cima do quadro e pode tapar conteúdo.
- **O que dá cara de slide:**
  1. A área do desenho tem exatamente o tamanho da moldura (`Presentation.tsx`, bloco `style` do wrapper do `<Excalidraw>`) e o fundo de fora (`#0b0d10`, no `.scss`) é diferente do fundo do quadro (`#121417`). Resultado: um retângulo visível, igual a um slide.
  2. O gerador (`gerar_aula.py`) cria molduras de 1600x900 e grade fixa de 4 colunas x 3 linhas, então tudo se alinha como slide.
  3. Cada passo repete o título da aula no topo (`titulo`), em vez de um título por seção.
- **Criar bloco novo:** hoje é manual (copiar a moldura, arrastar para baixo, renomear). O `DuplicationHandler` já dá `customData.name` a toda peça, então a cópia mantém a continuidade da animação. O gerador não sabe de seções.

## Resposta curta: precisa?

- **Navegador com seções: sim.** A lista plana já existe, mas com 7+ passos por aula fica longa e não mostra a estrutura. A hierarquia (seção > passos) é o que vira "navegador" de verdade.
- **Quadro sem borda de slide: sim, e é barato.** É basicamente trocar o tamanho do wrapper e unificar a cor de fundo.
- **Título + ícone por seção: sim.** É o que dá ritmo e identidade à aula, e alimenta o navegador.
- **Novo bloco automático: sim, no editor e no gerador.**

## Decisão de formato (vale para todas as tarefas)

Não mudar o formato do arquivo. A seção é lida do **nome da moldura**, que dá para editar no próprio Excalidraw sem interface nova:

- `Seção > Passo` (ex.: `Como funciona > Pendência vira job`). Molduras seguidas com a mesma seção formam um grupo.
- Moldura sem `>` continua valendo como hoje (um passo solto). Se nenhuma moldura tiver `>`, tudo funciona como na v1 (lista plana). **Aulas antigas não podem quebrar.**
- O prefixo `NN - ` continua sendo ignorado.
- Opcional: `customData.icone` na primeira moldura da seção (número é o padrão; aceita um símbolo curto, como um emoji).

## Tarefas

### 8. Modelo de seções
- Criar `excalidraw-app/lousa/sections.ts` com `buildSections(frames)` que devolve `[{ titulo, icone, passos: [{ frameIndex, nome }] }]`, seguindo a decisão de formato acima.
- Testes em `sections.test.ts`: aula sem `>`, aula toda com seções, mistura, número no começo do nome, seção repetida não consecutiva (vira outra seção).
- **Pronto quando:** testes passam e a aula de exemplo antiga gera uma única lista plana.

### 9. Navegador direito com seções
- Trocar o conteúdo de `.lousa-steps` por: cabeçalho da seção (círculo verde `#69db7c` com o número, texto escuro `#121417`, título ao lado) e, só na seção atual, a lista de passos (menores, atual em verde). Seções fechadas mostram "N passos". Clicar no cabeçalho vai ao primeiro passo da seção; clicar no passo pula para ele.
- Teclas novas: `PageDown` e `PageUp` (ou `]` e `[`) pulam de seção. Manter `P` para mostrar/esconder.
- O painel deixa de tapar o quadro: ao ficar visível, reservar a largura dele (≈ 260 px) no cálculo de `scale`/`presentationWidth`, em vez de flutuar por cima.
- Barra de baixo: agrupar os pontinhos por seção (espaço maior entre grupos) e mostrar o título da seção atual.
- **Pronto quando:** na aula de exemplo reorganizada em 3 seções, dá para pular de seção e de passo pelo painel e pelas teclas, e o painel não cobre o desenho.

### 10. Quadro livre, sem cara de slide
- O wrapper do `<Excalidraw>` passa a ocupar a janela toda (como já faz no modo quadro inteiro). A moldura vira só "enquadramento da câmera": zoom `min(largura/larguraDaMoldura, altura/alturaDaMoldura) * 0,92`, centralizada (usar `cameraForBox`, que já existe).
- Um só valor de cor para o fundo de fora e o de dentro (`viewBackgroundColor`); remover o `#0b0d10`.
- Garantir que a moldura não desenha borda nem nome na apresentação: `frameRendering: { enabled: true, clip: false, name: false, outline: false }` via `updateScene` (conferir o nome do campo na versão do Excalidraw do projeto).
- **Atenção ao efeito de giz** (`chalkDraw.ts`): o SVG sobreposto usa `viewBox` igual à moldura e `inset: 0` no wrapper. Se o wrapper deixa de ter o tamanho da moldura, o SVG precisa usar o mesmo enquadramento da câmera (mesmo fator 0,92 e mesmo centro), senão o traço do giz sai deslocado da peça real. Testar com a aula de exemplo, passo 4.
- Opcional: moldura com tamanho próprio por seção (ex.: 1600x1200), já que agora é só câmera.
- **Pronto quando:** em tela cheia não há retângulo de slide visível, o fundo é uniforme e o giz cai exatamente sobre as peças.

### 11. Título e ícone da seção no quadro (gerador)
- `roteiro.json` ganha `secoes`: `[{ "secao": "Como funciona", "icone": "1", "passos": [ ... ] }]`. O formato antigo (`passos` direto) continua valendo e vira uma seção implícita.
- O gerador cria sozinho, na primeira moldura de cada seção, o cabeçalho: círculo verde com o número (texto escuro) e o título ao lado, em Excalifont tamanho 46, com nomes fixos (`sec-icone`, `sec-num`, `sec-titulo`) para ficarem parados nos passos da mesma seção. Na troca de seção, o cabeçalho antigo some e o novo é traçado a giz.
- Nome da moldura gerado como `NN - Seção > Passo`.
- O título da aula aparece só na capa (primeira seção) e, pequeno e discreto, no canto das demais. Deixa de repetir em todo passo.
- Atualizar `docs/roteiro.md` e `exemplos/hc-auditor.roteiro.json` (3 seções: A ideia / Como funciona / Qualidade e foco), e regerar `aulas/hc-auditor.excalidraw`.
- **Pronto quando:** a aula de exemplo mostra o cabeçalho numerado em cada seção e o painel (tarefa 9) agrupa igual.

### 12. Novo bloco automático no editor
- Dois comandos no menu da Lousa (e atalhos, conferindo conflito com os do Excalidraw): **Novo passo** e **Nova seção**.
  - **Novo passo:** duplica a moldura selecionada (ou a última) com todas as peças, mantendo `customData.name`, e põe a cópia abaixo (mesmo espaçamento do gerador, `GAP = 400`). Nome pré-preenchido `Seção > Passo N+1`. Rola o editor até ela.
  - **Nova seção:** cria moldura vazia abaixo, com o cabeçalho numerado (círculo verde + título, número = próxima seção) e nome `Nova seção > Passo 1`. O título é editado clicando no texto.
- Lógica em `excalidraw-app/lousa/novoBloco.ts` com testes (não mexer em `packages/`; usar a API de elementos já exposta).
- **Pronto quando:** em um quadro novo, criar 3 seções com 2 passos cada só com os comandos, apresentar e navegar pelo painel.

### 13. (Opcional) Colocação automática no gerador
- `col` e `linha` passam a ser opcionais. Sem eles, as peças do passo são distribuídas em fluxo (esquerda para direita, quebrando linha). Se não couberem, o gerador abre um passo de continuação na mesma seção.
- **Pronto quando:** um roteiro só com `tipo` e textos gera uma aula legível, sem nenhuma posição.

## Ordem e dependências

8 → 9 e 11 (usam o mesmo modelo). 10 é independente e pode ir primeiro (é a mais visível e a mais barata). 12 depois de 8 e 11. 13 só se sobrar fôlego.

Sugestão: **10, 8, 9, 11, 12**.

## Riscos

- Alinhamento do giz depois da tarefa 10 (descrito acima).
- Emoji como ícone depende da fonte do sistema; por isso o padrão é o número.
- A leitura da seção pelo nome da moldura é simples, mas frágil se a pessoa digitar `>` sem querer; por isso a aula sem seção continua como lista plana e o painel mostra o nome completo se a seção tiver um passo só.
