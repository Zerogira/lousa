# PLANO-12 — Celular: espelho da aula, rabisco e tela nova

Status: **a executar**. Escrito em 2026-12-22, para ser executado por outro agente.

## Objetivo

Quando o celular ou o tablet está vinculado e controlando uma aula, ele deve:

1. **Espelho:** mostrar a mesma aula que está no computador, no mesmo passo e no mesmo enquadramento, inclusive o "quadro inteiro".
2. **Rabisco:** desenhar por cima com o dedo ou a caneta. O traço aparece no computador.
3. **Tela nova:** substituir a interface crua que abre depois do QR, com a lista de aulas e os controles.

Ordem de execução: fase A (espelho), depois B (rabisco), depois C (tela). Faça um commit por fase e um teste em duas abas por fase.

## Contexto que você precisa saber

- **Projeto:** a Lousa é uma app Vite/React construída sobre o Excalidraw.
  - App: `excalidraw-app/`.
  - Apresentação: `excalidraw-app/presentation/Presentation.tsx`.
  - O site público fica no GitHub Pages, em https://zerogira.github.io/lousa/. Cada push na `main` publica o site.
- **Vínculo do celular, já pronto e funcionando:**
  - `presentation/controleRemoto.ts`: funções puras. Tipos `ComandoControle` e `EstadoControle`; `lerComando` e `lerEstado` validam o que chega.
  - `presentation/vinculoCelular.ts`: singleton do computador. Cuida da sala, da confirmação do celular e de `publicar(estado)` e `tratarComandos(fn)`.
  - `presentation/canalReserva.ts`: reserva por broker MQTT público. `ConexaoReserva` imita a `DataConnection` do PeerJS.
  - `presentation/TelaControle.tsx` e `.scss`: tela do celular (`?controle=<sala>`), com conexão direta e queda para a reserva depois de 6 s. `&via=reserva` força a reserva.
  - `lousa/VinculoCelular.tsx`: QR da tela inicial e confirmação "Um celular quer controlar esta Lousa".
- **Mensagens atuais:**
  - Do computador para o celular: `aceito`, `recusado`, `aulas{lista}`, `inicio` e `estado{passo,total,nome,secao,quadroInteiro,passos}`.
  - Do celular para o computador: `proximo`, `anterior`, `ir{passo}`, `quadro`, `destaque`, `fim`, `abrir{aula}`, `sair` e, só na reserva, `ola` e `tchau`.
- **Limites da reserva MQTT:** os brokers públicos aceitam mensagens pequenas. **Mantenha cada mensagem abaixo de ~16 KB** e nunca mande a cena inteira pela reserva.
- **Aulas do site:** são servidas em `<base>/aulas/<arquivo>.excalidraw`. Use `urlAulas()` em `lousa/loadAula.ts`. Uma aula aberta de uma pasta local, na Lousa rodando no computador, não existe no site (ver A5).
- **Fluxograma:** `expandirFluxograma` copia as peças por quadro virtual. O espelho deve usar o mesmo carregamento da apresentação, sem reimplementar nada.
- **Caneta do computador:** a apresentação já tem uma caneta própria, com camada temporária que some ao trocar de passo. Procure por `caneta` em `Presentation.tsx`. O rabisco do celular deve **entrar nessa mesma camada**.
- **Git Bash no Windows:** use `MSYS_NO_PATHCONV=1` ao passar `VITE_LOUSA_BASE=/lousa/`. Grave os arquivos com LF.
- **Commits:** terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Antes de commitar, rode:
  - `yarn test:typecheck`
  - `yarn vitest run excalidraw-app`
  - `npx eslint --max-warnings=0 excalidraw-app/presentation excalidraw-app/lousa excalidraw-app/App.tsx`

## Fase A — Espelho

### A1. Protocolo

Em `controleRemoto.ts`:

- Acrescente `aula` ao `EstadoControle`: o caminho relativo `.excalidraw` da aula aberta, ou `null` se ela não estiver no site.
- Acrescente `camera`: `{x, y, zoom}` em coordenadas da cena, ou seja, o centro da vista e o zoom. É ela que torna o espelho fiel no quadro inteiro e no destaque.
- Mande `camera` só quando mudar, com no máximo ~5 envios por segundo.
- `lerEstado` deve aceitar os campos novos como opcionais e validar `aula` com a mesma regra do `abrir`: relativo, sem `..` e sem esquema.
- Escreva testes em `controleRemoto.test.ts`.

### A2. O computador publica

Em `Presentation.tsx`, inclua no `estadoControle` (useMemo) os campos `aula` e `camera`. O caminho da aula vem de `App.tsx`: passe-o como prop ou leia do estado que já guarda a aula aberta (`handleSelectAula`).

Para a câmera, use os `appState.scrollX/scrollY/zoom` do Excalidraw ao fim de cada transição de passo, convertidos para centro e zoom. Não use os quadros intermediários da animação.

### A3. O celular mostra a aula

Crie o componente novo `presentation/EspelhoAula.tsx`:

- Recebe `aula` e `camera`.
- Carrega a cena por `fetch(urlAulas() + aula)`, com o mesmo caminho de `loadAula.ts`, e guarda a cena em cache por aula.
- Renderiza um `<Excalidraw>` em `viewModeEnabled`, sem UI (`UIOptions` mínimas, sem menu e sem toolbar).
- A cada `camera` recebida, chama `excalidrawAPI.updateScene({appState:{scrollX, scrollY, zoom}})`, convertendo do centro para o scroll com o tamanho da tela do celular.
- A transição é suave: interpole por ~250 ms.
- Revelação por passo: o espelho precisa mostrar **só o que já apareceu** no computador. Reaproveite a mesma lógica de visibilidade por passo da apresentação. Procure a função que decide quais elementos aparecem em cada passo (timeline/`revealedCount`/frames) e extraia-a para um módulo puro, se ainda não for um. Não copie código.

### A4. Layout da TelaControle no modo aula

- O espelho ocupa a tela toda.
- Embaixo fica uma barra fina, com ← e →, o contador "3 / 9", o botão Caneta (fase B) e um menu "⋯". O menu leva a Quadro inteiro, Destaque, Passos e Trocar aula.
- Deslizar para os lados sobre o espelho troca o passo. Use `passoDoDeslize` de `controleRemoto.ts`. Quando a caneta estiver ligada, o deslize é desativado.
- Em telas largas ou tablet na horizontal, a barra vai para a lateral.

### A5. Aula que não está no site

Se `aula` for `null`, mostre só os controles atuais, com o aviso "Esta aula está só no computador; o espelho funciona com as aulas do site".

Não envie a cena pela conexão. Fica fora do escopo e anotado como melhoria futura.

### A6. Teste da fase A

Use o build público, com dois servidores em abas:

1. Abra a tela inicial no computador e copie a sala de `localStorage['lousa-vinculo-sala']`.
2. Abra o celular com `?controle=<sala>` em viewport mobile (375×812) e aceite.
3. Abra uma aula pelo celular, avance 3 passos e confira que o espelho mostra o mesmo passo.
4. Ligue o quadro inteiro e confira que o espelho também mostra o quadro inteiro.
5. Repita com `&via=reserva`.

**Atenção:** leia o passo pela tela (screenshot) ou pelo próprio celular. `document.querySelector('.lousa-bar')` pode pegar um elemento antigo e dar leitura falsa; isso já enganou um teste antes.

## Fase B — Rabisco

### B1. Protocolo

Crie um comando novo do celular para o computador:

```
{tipo:"traco", id, cor, largura, pontos:[x0,y0,x1,y1,...]}
```

- Os pontos ficam em coordenadas da cena, arredondados a 1 casa decimal.
- Simplifique a linha com Ramer–Douglas–Peucker (tolerância ~1 px na tela, convertida para a cena).
- Limite: no máximo 2000 números. Se passar disso, divida em vários traços com o mesmo `id` e o campo `parte`.

Crie também `{tipo:"apagar-tracos"}`, que limpa os traços vindos do celular.

Valide tudo em `lerComando`: tipos certos, cor numa lista fixa da paleta da caneta, largura entre 1 e 12, e números finitos. Escreva testes.

### B2. O celular desenha

- Com a Caneta ligada, uma camada `<canvas>` por cima do espelho captura pointer events, aceitando dedo e stylus (`pointerType`).
- Desenhe localmente na hora, para não ter atraso visual.
- Ao soltar (`pointerup`), converta os pontos para coordenadas da cena usando a câmera atual e envie o `traco`.
- Ofereça 4 cores (as mesmas da caneta do computador) e um botão Apagar, que envia `apagar-tracos` e limpa o canvas local.
- Ao trocar de passo (um novo `estado` com outro `passo`), limpe o canvas local, igual à caneta do computador.
- A pressão da stylus é opcional; ignore na primeira versão.

### B3. O computador mostra

- Em `Presentation.tsx`, trate `traco` e `apagar-tracos` em `comandoRef`.
- Converta o traço num elemento `freedraw` e insira-o na **mesma camada temporária da caneta do computador**, para que ele suma ao trocar de passo e não seja salvo no arquivo.
- Ignore um `id` repetido, porque a reserva pode entregar a mesma mensagem duas vezes.

### B4. Teste da fase B

Nas duas abas, desenhe no celular com `computer left_click_drag`. Confira:

- O traço aparece no computador, na posição equivalente.
- O traço some ao trocar de passo.
- O Apagar funciona.
- Tudo funciona também com `&via=reserva`.

## Fase C — Tela nova do celular

Use a skill `impeccable` (modo Operate) na `TelaControle`. Siga o visual da tela inicial: fundo escuro, tipografia e cores de `lousa/TelaInicial.scss`.

- **Conectando, aguardando e recusado:** um estado central com ícone e uma frase, com ação clara ("Toque em Aceitar no computador"). O ponto colorido de status fica no topo.
- **Lista de aulas:**
  - Título "Escolha a aula" e uma busca, se houver mais de 6 aulas.
  - Cada item tem o título, o número de passos e dois botões: "Apresentar" (principal) e "Ver aqui".
  - Alvos de toque de 44 px ou mais.
- **Modo aula:** a barra da A4, com ícones e rótulos acessíveis (`aria-label`) e uma vibração curta (`navigator.vibrate`) nos comandos.
- **Retrato e paisagem:** confira nas duas orientações (375×812 e 812×375) e no tablet (768×1024).
- Respeite as áreas seguras do sistema (`env(safe-area-inset-*)`) e `prefers-reduced-motion`.

## Fora do escopo

- Enviar a cena de aulas locais para o celular (ver A5).
- Mostrar o traço ponto a ponto enquanto se desenha.
- Salvar os rabiscos no arquivo da aula.
- Mais de um celular ao mesmo tempo.

## Ao terminar

- Atualize a seção "Celular" do `README.md`.
- Faça um commit por fase, depois o push da branch e da `main`. Confira o site publicado depois de 2 a 3 minutos.
- Registre na base de conhecimento, conforme o CLAUDE.md global: um relatório em `Execuções/`, o Estado atual e o Índice do projeto, e uma linha em `00 - Registro de sessões.md`.
