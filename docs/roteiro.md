# Formato do roteiro da Lousa

O gerador `scripts/lousa/gerar_aula.py` transforma um arquivo JSON simples em uma apresentação `.excalidraw` no estilo de lousa escura (uma moldura `1600×900` por passo, acumulando as peças dos passos anteriores).

## Como rodar

```bash
python scripts/lousa/gerar_aula.py roteiro.json aulas/minha-aula.excalidraw
```

Depois, suba a Lousa com `run.bat` (porta inicial 3737) e abra `http://localhost:3737/?aula=minha-aula.excalidraw` ou use o menu **Aulas**. Com `--strict` o comando falha se houver aviso geométrico; no Windows, use `$env:PYTHONIOENCODING = "utf-8"` antes, para os acentos saírem certos no terminal.

## Estrutura do JSON

```json
{
  "titulo": "Título da aula",
  "subtitulo": "Frase curta opcional abaixo do título",
  "giz": true,
  "secoes": [
    {
      "secao": "Como funciona",
      "icone": "1",
      "passos": [
        {
          "nome": "Nome do passo",
          "giz": true,
          "remover": ["id-de-peca-antiga"],
          "pecas": []
        }
      ]
    }
  ]
}
```

- `titulo`: aparece grande na capa (primeira seção) e pequeno/discreto no canto superior das seções seguintes.
- `subtitulo` (opcional): aparece abaixo do título na capa em cinza suave.
- `giz` (opcional, padrão `true`): liga o efeito de giz sendo traçado nas peças novas (`customData.chalkDraw`). Pode ser sobrescrito em cada passo.
- `secoes`: agrupa os passos em seções. O gerador cria automaticamente na primeira moldura de cada seção o cabeçalho numerado (`sec-icone`, `sec-num`, `sec-titulo`) e nomeia as molduras como `NN - Seção > Passo`. O campo `icone` é opcional (padrão: número da seção).
- `animacao` (opcional, no passo): `{ "revelar": "auto" | "clique", "entrada": "surgir" | "fade" | "crescer" | "giz", "intervalo": 180, "duracao": 400 }`.
- `ordem` e `entrada` (opcionais, em cada peça): definem a ordem de entrada e o tipo de animação daquela peça.
- `passos` (formato legado): ainda é aceito diretamente na raiz caso não use `secoes` (vira uma seção implícita). Cada passo mantém as peças dos passos anteriores, aplica `remover` (opcional) e acrescenta `pecas`.

## Grade (sem pixels)

Cada moldura usa uma grade de **4 colunas** (`col`: `1` a `4`) e **3 linhas** (`linha`: `1` a `3`). Valores decimais (ex.: `linha: 2.15`) funcionam para pequenos deslocamentos verticais.

- `col` e `linha` são **opcionais**: sem eles, o gerador distribui as peças em fluxo da esquerda para a direita, quebrando linha automaticamente. Se não couberem na moldura, abre um passo de continuação (`(cont.)`) na mesma seção.
- `largura` (opcional, padrão `1`): quantas colunas a peça ocupa (`1` a `4`).
- `altura` (opcional, padrão `1`): quantas linhas a peça ocupa.

## Cores pelo nome

- `giz` (`#e9ecef` — branco giz)
- `suave` ou `cinza` (`#868e96`)
- `verde` (`#69db7c`)
- `amarelo` (`#ffd43b`)
- `azul` (`#4dabf7`)
- `vermelho` (`#ff8787`)

## Tipos de peça (`pecas`)

### `cartao`

Caixa arredondada com título centralizado e subtítulo opcional:

```json
{
  "tipo": "cartao",
  "id": "pend",
  "col": 1,
  "linha": 1,
  "titulo": "Pendência",
  "subtitulo": "algo mudou\nno repositório",
  "cor": "giz"
}
```

### `caixa`

Retângulo simples (sólido ou tracejado), útil para agrupamentos, notas de custo ou destaques:

```json
{
  "tipo": "caixa",
  "id": "foco-box",
  "col": 1,
  "linha": 3,
  "largura": 4,
  "estilo": "tracejada",
  "cor": "vermelho",
  "texto": "Texto opcional dentro da caixa"
}
```

### `texto`

Texto livre na grade, com `tamanho` (`"grande"`, `"normal"`, `"pequeno"` ou número) e `subtitulo` opcional:

```json
{
  "tipo": "texto",
  "id": "q",
  "col": 1,
  "linha": 2.15,
  "tamanho": 26,
  "cor": "amarelo",
  "texto": "madrugada de 21/11: precisão 48% → 73%",
  "subtitulo": "falsos positivos 37 → 15"
}
```

### `seta`

Liga duas peças pelo `id` (ou duas posições `[col, linha]`), calculando as bordas automaticamente:

```json
{
  "tipo": "seta",
  "id": "a1",
  "de": "pend",
  "para": "job",
  "cor": "giz",
  "fluxo": {
    "cor": "verde",
    "velocidade": 220,
    "cadeia": "pipeline"
  }
}
```

O campo opcional `fluxo` (`true` ou objeto com `cor`, `velocidade`, `quantidade`, `sentido`, `tamanho`, `cadeia`, `modo`) faz bolinhas percorrerem a seta após o traçado. Setas seguidas com o mesmo `cadeia` formam um caminho contínuo.

### Modo foco (`foco`)

Em um passo, adicione `"foco": ["id1", "id2"]` para manter apenas essas peças acesas e escurecer o restante da lousa para 15% de opacidade. Na apresentação, a tecla `D` e o botão **destaque** ligam/desligam o foco ao vivo.

### `seletor`

Lista vertical de itens em que o item ligado ao passo atual (`ativo`, índice `1..N` ou texto do item) fica aceso e os demais apagados, com nomes fixos para animar entre passos:

```json
{
  "tipo": "seletor",
  "id": "sel",
  "col": 1,
  "linha": 1,
  "itens": ["Pendência vira job", "Regras + IA", "Relatório"],
  "ativo": 2
}
```

Para transformar o `seletor` em **navegador clicável** dentro do slide:
- No passo: `"navegador": true` (ou `"navegador": "aula"` para listar as seções).
- Na peça `seletor`: `"navegador": "secao"` ou `"navegador": "aula"`. Cada item recebe `customData.irPara` apontando para a moldura de destino e fica clicável na apresentação.

### Pulso e câmera por passo (`pulso`, `camera`)

- Em qualquer peça: `"pulso": true` (ou `{"cor": "#69db7c", "velocidade": 1}`) cria um pulso suave contínuo para chamar atenção.
- Em um passo: `"camera": {"peca": "ia"}` (ou `{"foco": true}` ou `{"x": 100, "y": 100, "width": 600, "height": 400}`) aproxima a câmera suavemente naquela região.

### Tela inicial e slide final (`capa`, `encerramento`)

Por padrão, o gerador cria uma tela inicial (`Início > Capa`) antes da primeira seção e um slide final (`Encerramento > Fim`) após a última. Para personalizar ou desativar:

- `"capa": false` ou `"capa": { "titulo": "...", "subtitulo": "...", "rodape": "..." }`
- `"encerramento": false` ou `"encerramento": { "titulo": "Obrigado!", "mensagem": "...", "rodape": "..." }`

## Quadro 2D (malha de blocos e caminho)

Em vez de empilhar tudo apenas para baixo, as seções podem ocupar uma **malha 2D** (`2000 × 1300 px` por célula) com caminho mapeado em `customData.ordem`.

Três formas declarativas de montar o quadro 2D no `roteiro.json`:

1. **Automático em serpente (`"layout": "quadro"` na raiz):**
   ```json
   {
     "titulo": "Minha aula",
     "layout": "quadro",
     "colunas_quadro": 3,
     "secoes": [...]
   }
   ```
   Distribui as seções para a direita, desce uma linha e volta para a esquerda (sem saltos longos).

2. **Direção relativa por seção (`"direcao"`):**
   `"direcao": "direita" | "baixo" | "esquerda" | "cima"` posiciona a seção na próxima célula livre a partir da seção anterior.

3. **Coordenada explícita (`"pos": [col, lin]`):**
   Posiciona a seção (ou um passo) diretamente na célula `(col, lin)` (ex.: visão geral em `[0, 0]` e módulos ao redor).

### Guia rápido de escolha de layout (para IAs)

| Tipo de aula | Melhor escolha |
|---|---|
| Fluxo sequencial / pipeline (3–5 etapas) | `"direcao": "direita"` entre seções |
| Aula longa (6+ seções) | `"layout": "quadro"` (`colunas_quadro: 3`) |
| Arquitetura / mapa mental / módulos ao redor de um núcleo | `"pos": [col, lin]` em estrela ou grade + `"navegador": "aula"` |

## Visual dos cartões e setas

- `cartao` tem `"preenchimento": "hachura" | "solido" | "vazio"` (padrão: **hachura** sobre fundo escuro; um `fundo` explícito sem `preenchimento` continua sólido). Também aceita `icone`, `borda_dupla: true` e `roughness`.
- **Cartão neutro:** `"cor": "branco"` (alias `neutro`/`giz`) com `"preenchimento": "vazio"` é o cartão discreto, de borda branca e sem riscos. Cartão colorido com hachura é o destaque. Veja *Guia de direção de arte*.
- **Borda branca + fundo de outra cor:** `"cor": "branco", "fundo": "verde", "preenchimento": "hachura"` desenha os riscos num tom escuro daquela cor (use raramente; o inverso, borda colorida com fundo de outra cor, evite).
- **Logo:** `"logo": "gemini.svg"` embute a imagem à esquerda do título (png, svg, jpg ou webp; procurada no caminho dado, ao lado do roteiro, em `logos/` e em `exemplos/logos/`; arquivo ausente dá erro). Substitui o `icone` em caractere. Só para empresa/produto de marca conhecida.
- `seta` aceita `"curva": true | "auto" | "cima" | "baixo" | "suave" | "s" | false` e `"rotulo": "texto"` (etiqueta no meio da seta). Em `auto` a seta **contorna sozinha** as peças que estiverem no caminho; `cima`/`baixo` forçam o arco. O rótulo encolhe (mín. 15 px) e quebra em linhas para caber no vão entre os cartões.
- `cartao` aceita `"variante": "padrao" | "compacto" | "pill"`. `pill` tem ~62 px de altura e largura ajustada ao texto; `compacto` ~105 px. Títulos longos reduzem a fonte (mín. 17 px) ou quebram em 2 linhas sozinhos.
- `nota`/`postit` cresce em altura conforme o texto.

### `leque` (cartões em leque sob um nó)

```json
{ "tipo": "cartao", "id": "hub", "col": 2, "linha": 1, "titulo": "Provedores" },
{ "tipo": "leque", "id": "prov", "de": "hub", "cor": "verde",
  "itens": ["Gemini", "Groq", {"titulo": "Mistral", "cor": "azul"}, "Cerebras"] }
```

Cria as pills `prov-1`, `prov-2`… centralizadas abaixo do `hub` (de 1 a 8 itens, quebrando em linhas) e uma seta de cada uma. O `hub` precisa estar no mesmo passo.

As setas saem **todas do mesmo ponto** do hub e abrem num leque suave (`"curva": "leque"`, padrão aqui), chegando na vertical em cada pill: nada de laços perto do cartão de origem. O `cor` do leque vale para as pills e para as setas; para pills neutras com setas coloridas use `"cor": "branco", "preenchimento": "vazio", "cor_seta": "verde"`.

### Validador geométrico e cobertura (`--strict`, `--texto`)

```bash
python scripts/lousa/gerar_aula.py roteiro.json saida.excalidraw --strict
python scripts/lousa/gerar_aula.py roteiro.json saida.excalidraw --texto
```

Ao gerar, o script lista `N avisos geométricos` (ou `0 avisos geométricos`): peças sobrepostas, cabeçalho invadindo uma peça, rótulo de seta tocando um cartão, seta atravessando peça intermediária, seta ligando nós muito distantes (> 1500 px na horizontal) e texto que passa da caixa. Em `"padrao": "completo"`, também verifica `passo-grande` (> 1600×1000), `fonte-pequena` (< 16 px), `nao-coberto`, `id-desconhecido` e `cobre-sem-texto`, além de imprimir `cobertura: E/E essenciais, c/C complementares`. `--strict` sai com código 1 se houver qualquer aviso; `--json-avisos` imprime os avisos em JSON; `--texto` imprime só o texto visível no quadro (sem Material).



## Peças novas

| Tipo | Campos principais |
|---|---|
| `codigo` | `codigo` (texto), `titulo` (nome do arquivo), `tamanho`, `cor`. Janela estilo Mac com fonte monoespaçada. |
| `nota` / `postit` | `texto`, `cor` (`amarelo`, `menta`, `rosa`, `azul`…), `rotulo`, `aviso: true`. Cor pastel, texto `#121417`, levemente inclinada. |
| `tabela` | `colunas` (lista de nomes), `linhas` (lista de listas), `larguras` (proporções opcionais, ex. `[1, 2, 2]`), `titulo`, `cor`. Em `completo`, células quebram linha e a altura de cada linha cresce. |
| `grupo` | `envolve: ["id1", "id2"]` (contorno tracejado em volta de outras peças, declarado depois delas), `titulo`, `margem`, `preenchimento`. |
| `tese` | `texto` (vira maiúsculas), `subtitulo`, `cor`, `tamanho`. Elipse com traço irregular. |
| `mockup` / `navegador` | `url`, `imagem` ou `texto`, `legenda`. Janela de navegador. |
| `explicacao` | `titulo`, `texto`, `itens` (lista com `•`), `cor`, `largura` (padrão 2). Bloco leve com barra vertical à esquerda e quebra automática sempre ativa. |
| `decisao` | `texto`, `cor`, `col`, `linha`, `largura`, `altura`. Losango com texto centrado e quebrado. |
| `linha_do_tempo` | `itens: [{quando, titulo, texto?}]`, `largura`, `cor`. Eixo vertical; cria âncoras `<id>-1`, `<id>-2`… |
| `sequencia` | `participantes` (2 a 5), `mensagens: [{de, para, texto, retorno?}]`, `largura`, `cor`. Linhas de vida e setas numeradas. |
| `arvore` | `raiz: {titulo, filhos: [...]}`, até 4 níveis, `largura`, `cor`. Árvore indentada com conectores. |

Todas ocupam a malha (`col`, `linha`, `largura`, `altura`), aceitam `animacao`/`ordem`/`entrada`/`cobre` e servem de âncora para setas (`de`/`para`). No padrão `completo`, `leque` aceita mais de um nível apontando `de` para `<id>-2`.

## Modo fluxograma contínuo (`"modo": "fluxograma"`)

Na raiz do roteiro, `"modo": "fluxograma"` troca "um slide por moldura" por **um único quadro** onde cada passo só acrescenta peças. A apresentação navega com a câmera de passo em passo, escurece o que já passou (destaque) e anima em **cascata pelas setas** (peça → seta → peça). Detalhes:

- Cada passo continua tendo uma grade de 4×3 células para posicionar as peças (`col`, `linha`). Peças com o mesmo `id` não podem se repetir; `remover` e `navegador` não existem nesse modo.
- **Densidade (`"densidade": "compacto" | "amplo"`, padrão `compacto`):** no compacto cada passo ocupa só o tamanho real das suas peças. Seções ficam empilhadas e centralizadas, separadas por ~120 px; passos da mesma seção, por ~70 px. `amplo` volta ao grid antigo de `2000×1300` por passo (com `pos`/`direcao`/`direcao_passos`).
- **Onde cada passo entra (compacto):** `"posicao": "abaixo" | "direita" | "esquerda"` (padrão `abaixo`) ou `"ao_lado_de": "<id-de-peca>"` com `"lado": "direita" | "esquerda" | "abaixo"` (padrão `direita`), que cola o passo a ~90 px da peça que ele explica (a peça tem de ser de um passo anterior **da mesma seção**).
- Com `"capa": true` o título gigante não se repete no cabeçalho da seção 1; com `"capa": false` / `"encerramento": false` o mural começa/termina direto no conteúdo.
- `grupo` com `envolve` pode juntar peças de **passos diferentes** da mesma seção; o contorno aparece junto com a primeira peça que ele envolve.
- `camera` do passo é opcional; sem ela a câmera enquadra o que o passo revelou.
- `"clique_expande": true` numa peça: clicar nela na apresentação avança para o passo em que ela aparece.
- Setas usam `curva: "auto"` por padrão.
- Aulas clássicas (sem `modo`) continuam iguais.

## Padrão da aula (`padrao`), Mapa e Material (`tema`, `material`, `material_arquivo`)

- `"padrao": "completo" | "palco"` (ausente = `"palco"`):
  - **`completo`**: aulas autossuficientes. Exige `"modo": "fluxograma"`, `"densidade": "compacto"`, `"mapa": "../materiais/<slug>.mapa.json"` e `"material_arquivo": "../materiais/<slug>.md"` (ou `"material_texto"`). Ativa quebra automática de linha em `texto`, `nota`, `tabela` e `subtitulo` de `cartao`, refluxo vertical automático dentro do passo (sem limite 4×3) e validação de cobertura (`cobre`) e legibilidade.
  - **`palco`**: comportamento enxuto clássico para apresentação com apresentador ao vivo.
- `"tema": "lousa" | "estudio" | "readme"`: fundo pontilhado e cor de destaque. Pode ser trocado na apresentação (botão ▧).
- `"material": [{ "titulo": "...", "url": "https://..." }]`: links de apoio no botão 📖 da apresentação (só http/https).
- `"material_arquivo": "../materiais/<slug>.md"`: carrega o Markdown do Material (UTF-8, relativo à pasta do roteiro) para o painel 📖 Material. Não combine com `"material_texto"`.

## Guia de direção de arte (para IAs)

1. Cartões para conceitos, setas com `rotulo` para relações, `grupo` para agrupar.
2. Uma ideia por passo; no máximo 4 peças novas por passo.
3. Código só na janela `codigo`; avisos e dicas em `nota`; comparação em `tabela`; conclusão em `tese`.
4. Cores: um acento por passo; vermelho só para erro/alerta.
5. **Cartão neutro por padrão, cor e hachura como destaque.** Nós comuns: `"cor": "branco", "preenchimento": "vazio"`. Cartão colorido com hachura: só o protagonista do passo (um por passo, no máximo dois por tela), o hub de um leque ou o alerta. Não pinte todos os cartões: quando tudo é destaque, nada é. Evite borda colorida com fundo de outra cor.
6. `logo` só para empresa/produto de marca conhecida (um por cartão, imagem local em `exemplos/logos/`); nunca invente ou baixe logo sem o usuário saber.
7. Seta com a cor do cartão de onde sai (sem `cor`, ela herda; cartão branco → seta branca): fica mais coeso.
8. Um nó que aponta para vários: use `leque` (setas organizadas saindo do mesmo ponto), não várias `seta` soltas.
9. Fluxo contínuo (`modo: fluxograma`) para processos; aulas clássicas para conteúdo independente por slide.

## Como desenhar um mural (guia para IAs)

O modo `fluxograma` compacto monta um **mural**: poucas peças por passo, tudo perto do que explica. Três padrões:

**1. Espinha central + alas (`ao_lado_de`)**: arquiteturas e protocolos com explicações laterais.

```json
{ "nome": "Servidor", "pecas": [ { "tipo": "cartao", "id": "api", "col": 1, "linha": 1, "titulo": "API" } ] },
{ "nome": "Segurança", "ao_lado_de": "api", "lado": "direita",
  "pecas": [ { "tipo": "nota", "id": "n1", "col": 1, "linha": 1, "aviso": true, "texto": "Valide o token
em toda rota." } ] }
```

**2. Árvore em leque (`leque` + `variante: "pill"`)**: provedores, módulos, estratégias.

```json
{ "tipo": "cartao", "id": "hub", "col": 2, "linha": 1, "titulo": "Roteador" },
{ "tipo": "leque", "id": "r", "de": "hub", "itens": ["A", "B", "C", "D", "E"] }
```

**3. Faixas compactas com grupo compartilhado**: camadas que aparecem em passos seguidos dentro da mesma caixa tracejada.

```json
{ "nome": "Camada 1", "pecas": [ { "tipo": "cartao", "id": "c1", "col": 1, "linha": 1, "titulo": "Entrada" } ] },
{ "nome": "Camada 2", "pecas": [
    { "tipo": "cartao", "id": "c2", "col": 1, "linha": 1, "titulo": "Regras" },
    { "tipo": "grupo", "id": "g", "envolve": ["c1", "c2"], "titulo": "Backend" } ] }
```

**Regras de ouro**

- Evite seções em linha reta com 3+ passos para a direita; prefira espinha vertical + alas curtas.
- Nunca ligue por seta dois passos em extremos opostos do quadro: ponha o passo ligado logo abaixo ou ao lado (`ao_lado_de`) da peça de origem. Setas de um passo para outra **seção** ficam longas; ligue só dentro da seção.
- Texto (regras específicas para o modo **`palco`**): título de cartão ≤ 18 caracteres (ou `largura` 1.3+); rótulo de seta com 1–2 palavras; subtítulo em até 2 linhas. No modo **`completo`**, o desenho é o protagonista: uma figura central por seção, título curto, no máximo uma frase por passo, e a profundidade no Material.
- Um acento de cor por passo; vermelho só para erro/alerta.
- Fluxo de qualidade: gere com `--strict` e corrija todos os avisos antes de considerar a aula pronta.
- Checklist: ✔ `0 avisos geométricos` ✔ no máximo 4–5 peças novas por passo ✔ cada nota/código encostada na peça que explica ✔ aula abre no navegador sem peça fora do enquadramento.

## Exemplo completo

Veja o roteiro da aula de exemplo em `exemplos/hc-auditor.roteiro.json`:

```bash
python scripts/lousa/gerar_aula.py exemplos/hc-auditor.roteiro.json aulas/hc-auditor.excalidraw
```

Mural de referência (compacto, leque, grupo entre passos, tese com pulso e `clique_expande`): `exemplos/hcescritorio-fluxos.roteiro.json` → `aulas/hcescritorio-fluxos.excalidraw`.

Vitrine do modo fluxograma e das peças novas: `exemplos/fluxograma-showcase.roteiro.json` → `aulas/fluxograma-showcase.excalidraw`.
