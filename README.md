# Lousa

Lousa de apresentações em modo escuro, com cara de quadro desenhado à mão. É um fork do [Excalidraw Smart Presentation](README-original.md), que por sua vez é um fork do [Excalidraw](https://github.com/excalidraw/excalidraw) (licença MIT, ver `LICENSE`).

![Passo 7 da aula de exemplo](exemplos/hc-auditor-passo-7.png)

**Ver online:** https://zerogira.github.io/lousa/ (só leitura; todas as aulas da pasta `aulas/`).

## Celular

- **Assistir:** abra `https://zerogira.github.io/lousa/?aula=<arquivo>.excalidraw&apresentar`. Deslize para os lados para trocar de passo.
- **Vincular o celular:** a tela inicial mostra um QR code. Leia com a câmera; o computador pergunta se aceita (só na primeira vez de cada celular). O botão 📱 da apresentação mostra o mesmo QR. Depois, o celular lista as aulas (com busca): **Apresentar** abre a aula no computador já em apresentação; **Ver aqui** abre a aula no próprio celular. Um celular por vez; **Desvincular** gera um QR novo.
- **Espelho:** enquanto controla, o celular ou tablet mostra a aula no mesmo passo e enquadramento do computador, inclusive o quadro inteiro. Embaixo (ou na lateral, deitado) ficam anterior, próximo, contador, caneta e o menu (quadro inteiro, destaque, passos, trocar aula). Deslizar para os lados troca de passo. O espelho funciona com as aulas do site; aula aberta de arquivo só no computador mostra apenas os controles.
- **Rabisco:** com a caneta ligada, desenhe com o dedo ou a stylus e o traço aparece no computador. Ele some ao trocar de passo, não é salvo no arquivo, e **Apagar** limpa na hora.
- **Conexão:** direta (PeerJS/WebRTC), inclusive fora da mesma rede; se não abrir, passa por um broker MQTT público (`&via=reserva` força).

## Publicar

Cada push na `main` gera o site no GitHub Pages (`.github/workflows/deploy.yml`). O build publicado (`VITE_LOUSA_PUBLICO=true`) esconde salvar, escolher pasta e o que depende do servidor local.

## O que muda em relação ao Excalidraw

- **Modo escuro de verdade.** O Excalidraw normal inverte as cores no modo escuro; aqui não. Cada elemento aparece com a cor gravada no arquivo (giz claro sobre fundo escuro).
- **Cores de lousa** como padrão: giz `#e9ecef`, verde `#69db7c`, amarelo `#ffd43b`, azul `#4dabf7`, vermelho `#ff8787`, fundo `#121417`.
- **Apresentação por passos**, com:
  - painel **"passos"** no canto direito, mostrando o passo atual em verde (clique para pular);
  - **barra embaixo**, com pontinhos, setas e contador;
  - **transição suave** (550 ms, entra e sai devagar). Peças que existem nos dois passos se movem, as novas surgem e as que saem somem.

## Como rodar no seu PC (Windows)

Precisa do Node.js 18 a 22 (https://nodejs.org). Depois, dê dois cliques em **`run.bat`** (ou rode `run.bat` num terminal na pasta do projeto). Ele faz tudo sozinho:

1. confere o Node.js e o Yarn (instala o Yarn com o npm se faltar);
2. instala as dependências **só quando mudaram** (`yarn.lock` ou `package.json`), então depois da primeira vez a subida é rápida;
3. escolhe uma porta livre, começando na **3737**. Se estiver em uso, tenta a seguinte (3738, 3739...) e avisa qual usou;
4. sobe a Lousa e abre o navegador.

Opções:

```bat
run.bat          :: sobe na 3737 (ou na primeira livre depois dela)
run.bat 5000     :: começa a procurar a partir da 5000
run.bat --check  :: só confere Node, Yarn, dependências e porta, sem subir
```

Para mudar a porta padrão, edite `PORTA_INICIAL` no começo do `run.bat`.

Sem o `run.bat` (Linux, Mac ou terminal): `yarn` e depois `yarn start` (porta 3000).

## Como apresentar

1. Abra uma aula: menu (canto superior esquerdo) > **Open** > `exemplos/hc-auditor.excalidraw`.
2. Clique em **Present** (canto inferior direito). A apresentação abre numa aba nova.
3. Teclas: `→` e `←` avançam e voltam, `Home` e `End` vão para o primeiro e o último passo, `P` mostra ou esconde o painel de passos, `B` mostra ou esconde a barra.

## Como uma aula é montada (para pessoas e IAs)

- Cada **moldura** (frame) é um passo. A ordem é de cima para baixo. O nome da moldura vira o nome no painel (o número inicial, como `03 - `, é retirado).
- Para a lousa "ir sendo preenchida", cada passo repete as peças do passo anterior e acrescenta as novas.
- Peças com o mesmo `customData.name` em dois passos seguidos são tratadas como a mesma peça e se movem ou mudam de cor na transição.
- Use as cores de lousa acima e a fonte `fontFamily: 5` (Excalifont, traço à mão).
- Gerador de aula a partir de roteiro: `scripts/lousa/gerar_aula.py` (formato em `docs/roteiro.md`, exemplo em `exemplos/hc-auditor.roteiro.json`).

Os próximos passos do projeto estão em [PLANO.md](PLANO.md).
