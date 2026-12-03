# PLANO-5 — análise: seletor como navegador clicável dentro do slide

Status: **só análise, nada implementado.** Escrita em 2026-12-03 a pedido do Paulo.

## A ideia

Hoje o `seletor` (`gerar_aula.py`, `tipo: "seletor"`) é só visual: uma caixa com uma lista de itens, em que o item ativo fica aceso e os outros ficam apagados. A ideia é que, num passo marcado no roteiro, ele vire um **navegador clicável**: lista os passos da seção e, ao clicar num item, a apresentação vai para aquele passo.

Exemplo de roteiro:

```json
{ "titulo": "Visão geral", "navegador": true }
```

ou, numa peça:

```json
{ "tipo": "seletor", "id": "nav", "col": 1, "linha": 1, "navegador": "secao" }
```

## Como ficaria

### 1. Gerador e roteiro (`scripts/lousa/gerar_aula.py`, `docs/roteiro.md`)

- **`navegador: true` no passo.** O gerador cria um `seletor` com os títulos dos passos da mesma seção. A lista já existe no gerador, porque ele monta as seções, e o item do passo atual sai ativo.
- **Em cada item**, o gerador grava `customData.irPara = "<id da moldura de destino>"`. Os nomes fixos (`nav-item-0`, `nav-item-1` e assim por diante) se mantêm, e por isso a animação entre passos continua funcionando: o item aceso "anda".
- **Variante `"navegador": "aula"`**: lista as seções, em vez dos passos de uma seção.
- **Teste novo** no gerador: os itens apontam para as molduras certas.
- **Esforço:** cerca de 0,5 dia.

### 2. Onde fica o clique (hit-test): no canvas, não num overlay DOM

**Recomendo fazer o hit-test pelas coordenadas da cena**, num `pointerdown` da apresentação:

1. Converter o clique da tela para a cena com a câmera atual (`scrollX`, `scrollY`, `zoom`). É a conta inversa de `cenaParaTela`, que já existe em `efeitos/camada.ts`.
2. Procurar o elemento com `customData.irPara` cuja caixa contém o ponto. Se não houver nenhum, o clique segue como hoje.
3. Chamar `goToSlide(indice da moldura)`.

Por que não um overlay DOM posicionado sobre o elemento:

- **Câmera:** a câmera muda o tempo todo (deslize entre seções, câmera por passo, modo F de quadro completo). Um overlay DOM teria de ser reposicionado a cada quadro e ficaria atrasado nas animações. O hit-test no canvas usa a câmera do instante do clique e acompanha tudo sem trabalho extra.
- **Modo F:** com o quadro completo aberto, os itens ficam pequenos. Proponho desligar o clique no modo F (ou deixá-lo funcionar: com o hit-test no canvas ele já funciona).
- **Caneta e borracha:** hoje o `pointerdown` é capturado em `Presentation.tsx` (`handlePointerDownOrWheel`, que deixa passar só a `.lousa-caneta-overlay`). O clique só navega quando a ferramenta é a de apontar. Com caneta ou borracha ativa, o clique desenha, como hoje.
- **Feedback visual:** cursor de mãozinha ao passar sobre um item. É o mesmo hit-test num `pointermove` com throttle e não pede DOM extra.
- **Esforço:** cerca de 1 dia, com testes da conversão tela→cena e do hit-test com rotação zero. O seletor não gira.

### 3. Editor

- **No editor nada muda.** O seletor continua sendo um grupo de retângulos e textos editáveis. O `customData.irPara` vai junto ao copiar e colar.
- **Risco:** se a pessoa apagar ou renomear a moldura de destino, o `irPara` fica órfão. Na apresentação, um `irPara` sem moldura não faz nada. Opcional: no `NavegadorEditor`, avisar "item aponta para passo apagado". Cerca de 0,5 dia, pode ficar para depois.
- **Opcional:** apontar para o *nome* da moldura além do id, para sobreviver a "duplicar aula".

### 4. Transição

- Ao clicar, o `goToSlide` usa o `renderFrame` atual:
  - mesma seção: as peças animam (o item aceso troca);
  - outra seção: deslize de câmera, como hoje.
- Não há código novo de transição.

## Riscos

| Risco | Como tratar |
|---|---|
| Clique no item conflitar com "clique avança" do modo `revelar: "clique"` | O hit-test vem antes: clique em item navega, clique fora segue o fluxo atual |
| Itens pequenos demais em tela pequena ou no modo F | Área de clique um pouco maior que o texto (a linha inteira do seletor, 38 px de altura na cena) |
| `irPara` órfão depois de editar a aula | Ignorar em silêncio na apresentação; aviso opcional no editor |
| Gravação em vídeo (`gravarAula.ts`) | Não é afetada: o clique só troca de passo, como as setas |
| Duas instâncias do Excalidraw (editor por baixo) | O hit-test usa só a cena da apresentação, nada do editor |

## Esforço total

| Parte | Dias |
|---|---|
| Gerador + roteiro + teste | 0,5 |
| Hit-test, cursor e integração na apresentação + testes | 1 |
| Ajustes (modo F, caneta, revelar por clique) e verificação no navegador | 0,5 |
| **Total** | **cerca de 2 dias** (mais 0,5 se quiser o aviso de `irPara` órfão no editor) |
