# Formato do roteiro da Lousa

O gerador `scripts/lousa/gerar_aula.py` transforma um arquivo JSON simples em uma apresentação `.excalidraw` no estilo de lousa escura (uma moldura `1600×900` por passo, acumulando as peças dos passos anteriores).

## Como rodar

```bash
python scripts/lousa/gerar_aula.py roteiro.json aulas/minha-aula.excalidraw
```

Depois, abra no navegador em `http://localhost:3000/?aula=minha-aula.excalidraw` ou pelo menu **Aulas**.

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

## Exemplo completo

Veja o roteiro da aula de exemplo em `exemplos/hc-auditor.roteiro.json`:

```bash
python scripts/lousa/gerar_aula.py exemplos/hc-auditor.roteiro.json aulas/hc-auditor.excalidraw
```
