# Plano da Lousa

Plano para outra IA executar, uma tarefa por vez. A versão 1 já está em `main`: tema escuro sem inversão de cores, cores de lousa, painel de passos, barra de navegação, transição suave e uma aula de exemplo.

## Regras para quem executar

- Uma tarefa por branch (`tarefa/<numero>-<nome-curto>`) e um pull request por tarefa. Não fazer commit direto na `main`.
- Antes de abrir o PR: `yarn test:typecheck` e `yarn test:code`.
- Os testes do Excalidraw usam snapshots, e a v1 mudou cores e o tema padrão. Por isso muitos snapshots vão falhar até a tarefa 1 ser feita.
- Conferir no navegador (`yarn start`) e pôr um print no PR.
- Não mexer em `packages/` além do necessário: quanto menos diferença do Excalidraw original, mais fácil trazer atualizações dele.
- Textos novos da interface em português.

## Tarefas

### 1. Deixar os testes verdes de novo
- Rodar `yarn test:update` para regravar os snapshots afetados pela troca de cores e tema.
- Conferir no diff que só mudaram cores, `theme` e `viewBackgroundColor`. Se mudou outra coisa, parar e investigar.
- **Pronto quando:** `yarn test:app --watch=false` passa.

### 2. Abrir uma aula direto pelo endereço
- Aceitar `http://localhost:3000/?aula=<caminho>` para carregar um arquivo da pasta `aulas/` do repositório. Pode ser via um pequeno plugin do Vite que serve a pasta em modo dev.
- Aceitar também o formato do plugin Excalidraw do Obsidian (`.excalidraw.md`), lendo o bloco ```` ```json ```` entre `%%`. Se o bloco estiver comprimido (`compressed-json`), mostrar uma mensagem clara.
- **Pronto quando:** `?aula=hc-auditor.excalidraw` abre a aula de exemplo sem precisar do menu Open.

### 3. Menu "Aulas" no canto superior esquerdo
- Listar os arquivos da pasta `aulas/`, com o título da primeira moldura de cada um, e abrir ao clicar.
- Mostrar na apresentação também (botão pequeno, que some com a tecla `B`).
- **Pronto quando:** dá para trocar de aula sem voltar ao editor.

### 4. Modo "quadro inteiro"
- Tecla `F` na apresentação: mostra a lousa inteira (todas as molduras, zoom para caber) e volta ao passo atual com `F` de novo.
- **Pronto quando:** a tecla alterna com uma transição suave.

### 5. Efeito de "giz sendo traçado"
- Peças novas de um passo aparecem sendo desenhadas (traço crescendo), e não só com fade.
- Primeiro avaliar o `excalidraw-animate` (dai-shi): confirmar a licença antes de copiar qualquer código. Se não servir, fazer com `stroke-dasharray` e `stroke-dashoffset` numa camada SVG por cima.
- Deixar como opção por aula (`appState` ou `customData` na moldura), porque nem sempre combina.
- **Pronto quando:** ligado na aula de exemplo, o passo 4 desenha o cartão "Relatório".

### 6. Gerador de aula a partir de um roteiro
- Trocar `scripts/lousa/gerar_aula_exemplo.py` por `scripts/lousa/gerar_aula.py roteiro.json saida.excalidraw`.
- O roteiro é JSON simples: título e lista de passos, cada passo com as peças novas (`cartao`, `seta`, `texto`, `caixa`), posições em grade (colunas e linhas, não pixels) e cor pelo nome (`giz`, `verde`, `amarelo`, `azul`, `vermelho`).
- Escrever em `docs/roteiro.md` o formato, com um exemplo, para qualquer IA montar uma aula a partir das notas da base de conhecimento.
- **Pronto quando:** o roteiro do HC Auditor gera a mesma aula de exemplo.

### 7. Interface em português e limpeza
- Idioma padrão `pt-BR` (o Excalidraw já tem a tradução).
- Esconder o que não usamos: Excalidraw+, "Sign up", colaboração ao vivo, rastreamento. Desligar por configuração (variáveis em `.env.development`) sempre que possível, sem apagar código.
- **Pronto quando:** a tela inicial mostra só Abrir, Ajuda e Apresentar, em português.

## Fora do escopo por enquanto

- Publicar na internet: a lousa roda só no PC.
- Mudar o formato do arquivo: continua sendo `.excalidraw` comum.
