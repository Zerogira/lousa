# Mapa de Conhecimento (`materiais/<slug>.mapa.json`)

O mapa é o contrato entre o Material (`.md`) e o quadro (`.excalidraw`): nenhum item **essencial** pode sumir na hora de desenhar.

## Quando marcar como `essencial`
Um item ou relação é **`essencial`** quando, sem ele, o objetivo da aula **não é atingido**. Detalhes extras, curiosidades ou variações secundárias ficam como **`complementar`**.

## Schema completo

- `tipo` válido para `itens`:
  `contexto`, `conceito`, `definicao`, `finalidade`, `componente`, `mecanismo`, `etapa`, `exemplo`, `caso-de-uso`, `excecao`, `erro-comum`, `consequencia`, `aplicacao`.
- `prioridade` válida: `essencial` | `complementar`.
- `relacoes`: ligam dois ids de `itens` com `verbo` explícito.
- `regioes`: plano da lousa na ordem exata de leitura.
- `checagem`: perguntas concretas usadas na revisão *"só pelo quadro"*.

## Exemplo curto

```json
{
  "assunto": "Modo Retroativo da Gestão de Estoques",
  "pergunta_focal": "Como o sistema consulta meses fechados sem misturar dados atuais?",
  "objetivo": { "verbo": "diagnosticar", "texto": "identificar a fonte usada em meses fechados e o que fica bloqueado" },
  "publico": "Devs e analistas HCFMB",
  "conhecimento_previo": ["Noções básicas de fechamento mensal no MV"],
  "fontes": ["docs/modules/gestao_estoque.md"],
  "itens": [
    { "id": "k1", "tipo": "contexto", "prioridade": "essencial", "texto": "Mês passado fechado lê DBAMV.C_CONEST.", "fonte": "gestao_estoque.md" },
    { "id": "k2", "tipo": "excecao", "prioridade": "essencial", "texto": "6 cards só ao vivo ficam bloqueados no passado.", "fonte": "VisaoGeralTab.tsx" },
    { "id": "k3", "tipo": "erro-comum", "prioridade": "complementar", "texto": "O Raio-X do produto sempre mostra posição atual.", "fonte": "ProdutoDrawer360.tsx" }
  ],
  "relacoes": [
    { "id": "r1", "de": "k1", "verbo": "impede misturar com", "para": "k2", "prioridade": "essencial" }
  ],
  "regioes": [
    {
      "secao": "Voltando no Tempo",
      "pergunta": "O que muda ao escolher um mês anterior?",
      "representacao": "decisao",
      "itens": ["k1", "k2", "k3"],
      "porque": "Mostra a bifurcação entre mês atual (View A) e fechado (C_CONEST)."
    }
  ],
  "checagem": [
    { "pergunta": "Qual tabela alimenta o mês fechado e quais cards travam?", "itens": ["k1", "k2", "r1"] }
  ]
}
```
