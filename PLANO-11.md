# PLANO-11: Lousa pública e controle pelo celular

Ponto de partida: commit `25ddb2a`. Tarefas numeradas depois do PLANO-10 (que foi até a 69).

## Decisões do dono antes de começar

1. **Quais aulas ficam públicas.** As aulas de HC Escritório citam tabelas, papéis e regras internas do hospital. Recomendação: publicar só aulas de vitrine (tutorial, tour, showcase, representações) e manter as internas fora do site. Se o repositório for ficar público, as internas também precisam sair do git (ou ir para um repositório privado).
2. **Onde hospedar.** Recomendação: **Vercel**, que já tem `vercel.json` no repo, faz deploy a cada push e cria um link de prévia por branch. Alternativa sem conta nova: **GitHub Pages** com uma Action. Os dois servem o mesmo build estático.
3. **Controle remoto:** aceitar uma dependência nova (PeerJS, WebRTC) ou não. Sem ela, o controle só funciona na mesma rede Wi-Fi.

## Parte A: site público (só leitura)

**70. Aulas no build estático.** Hoje a lista e os arquivos vêm do middleware `lousa-aulas-server` do Vite (`/aulas`), que só existe em `yarn start`. Fazer um script de build que copie as aulas públicas (lista em `aulas/publicas.json` ou pasta `aulas/publico/`) para `excalidraw-app/public/aulas/` e gere `aulas/index.json` no mesmo formato da resposta atual. Em `loadAula.ts`, se a API não existir, ler `index.json`.
Pronto quando: `yarn build` + `vite preview` lista e abre as aulas públicas sem o servidor de desenvolvimento.

**71. Modo publicado.** Com `VITE_LOUSA_PUBLICO=true`: esconder Salvar, Salvar como, escolher pasta, Abrir no Explorador e qualquer ação que grave; a tela inicial abre a lista de aulas. Desligar Sentry/rastreamento do Excalidraw e coleta (`VITE_APP_ENABLE_TRACKING`).
Pronto quando: nenhuma ação visível tenta gravar ou falha por falta de servidor.

**72. Configuração do deploy.** Limpar `vercel.json` (tirar CORS e redirects do excalidraw.com, manter `outputDirectory`, comando `yarn build:app:docker` com as variáveis da 71). Se for GitHub Pages: workflow `.github/workflows/pages.yml` com `base` do Vite apontando para `/lousa/`.
Pronto quando: o link público abre `?aula=<arquivo>` direto.

**73. Celular só olhando.** Revisar a apresentação em 375×812 e 768×1024: barra inferior e painel de seções viram gaveta, toque e deslizar avançam o passo, quadro inteiro com pinça. Abrir pelo celular mostra a apresentação, não o editor.
Pronto quando: dá para assistir uma aula inteira no celular só com o dedo.

**74. Mais visível.** README com GIF da apresentação e link do site; tags de compartilhamento (`og:title`, `og:image` com captura da capa) por aula; tópicos do repositório no GitHub.

## Parte B: controlar a aula pelo celular

Ideia: o computador apresenta e mostra um **QR code**; o celular lê, abre o link e vira controle (anterior, próximo, quadro inteiro, destaque, seção, e a lista de passos com o nome do atual).

**75. Protocolo.** Mensagens pequenas em JSON: `{ "tipo": "ir", "passo": 4 }`, `proximo`, `anterior`, `quadro`, `destaque`, e o estado de volta (`passo`, `total`, `nome`, `secao`). Funções puras com teste; a apresentação já tem essas ações, só falta expor.

**76. Transporte**, conforme a decisão 3:
- **PeerJS (recomendado):** conexão direta entre celular e computador, funciona fora da mesma rede, sem servidor nosso (usa o broker público do PeerJS só para o aperto de mão). Código de sala aleatório no QR; o computador aceita um controle por vez.
- **Mesma rede, sem dependência:** `yarn start --host`, WebSocket no middleware do Vite. Só serve na apresentação local, não no site publicado.

**77. Tela de controle.** Rota `?controle=<sala>`: botões grandes, nome do passo, contador, vibração ao trocar. Sem acesso ao editor.

**78. Segurança e falhas.** Sala expira ao sair da apresentação; reconecta se a tela do celular apagar; aviso no computador quando um controle conecta e botão para desconectar.

## Ordem

70 → 71 → 72 (site no ar) → 73 → 75 → 76 → 77 → 78 → 74.

## Verificação

`yarn test:typecheck`, `yarn vitest run excalidraw-app`, eslint, testes Python; build de produção abrindo no navegador; teste real com celular (assistir e controlar).
