# Representações Visuais (escolher pelo comportamento do conteúdo)

Escolha a representação **região a região** conforme o que o conteúdo faz — **não use a mesma grade de cartões para tudo**. Uma aula pode combinar várias representações.

## Mapa Conteúdo → Representação

| Se o conteúdo é… | Representação | Peças principais |
|---|---|---|
| passos em ordem, execução | fluxograma | `cartao`, `seta` |
| relações entre ideias | mapa conceitual | `cartao`, `seta` com verbo no `rotulo` |
| ramificação de um tema | mapa mental | `arvore` ou `leque` |
| partes e comunicação | arquitetura | `grupo`, `cartao`, `seta` |
| fatos no tempo | linha do tempo | `linha_do_tempo` |
| condições e consequências | decisão | `decisao`, `seta` |
| diferenças e semelhanças | comparativo | `tabela` |
| estados e transições | ciclo de vida | `cartao`, `seta` curva |
| troca entre participantes | sequência | `sequencia` |
| classificação, níveis | hierarquia | `arvore` |

### Dois testes rápidos de representação
1. **Sem os textos, a forma ainda sugere o que acontece?** (Se uma sequência entre API e banco parece uma lista de caixas soltas, a forma está errada.)
2. **Quem não conhece o assunto aprende algo concreto?**

---

## Figura central em vários passos (padrão)
Exemplo completo: `exemplos/suprimentos-prototipo.roteiro.json`.
```json
{ "nome": "Filtrar", "pecas": [
  { "tipo": "cartao", "id": "gestor", "col": 1, "linha": 1, "titulo": "Gestor", "logo": "ic-usuario.svg" },
  { "tipo": "cartao", "id": "filtros", "col": 2, "linha": 1, "titulo": "Filtros", "logo": "ic-filtro.svg", "cor": "verde" },
  { "tipo": "seta", "id": "s1", "de": "gestor", "para": "filtros", "rotulo": "escolhe" } ] },
{ "nome": "Trava", "ao_lado_de": "filtros", "lado": "direita", "pecas": [
  { "tipo": "cartao", "id": "api", "col": 1, "linha": 1, "titulo": "API", "logo": "ic-cadeado.svg", "cor": "vermelho" },
  { "tipo": "seta", "id": "s2", "de": "filtros", "para": "api", "rotulo": "pede" } ] }
```
`"posicao": "direita"` não alinha o fluxo; use `ao_lado_de`. Um `leque` mais largo que o nó pai pode colidir com o passo vizinho: use rótulos curtos.

## Trechos prontos e validados

### Fluxograma / Arquitetura + Explicação
```json
{ "tipo": "cartao", "id": "c1", "col": 1, "linha": 1, "titulo": "API", "cobre": ["k1"] },
{ "tipo": "explicacao", "id": "e1", "col": 2.4, "linha": 1, "largura": 2,
  "titulo": "Regra de corte", "texto": "Valida acesso antes de consultar o Oracle.", "cor": "verde", "cobre": ["k2"] },
{ "tipo": "seta", "id": "s1", "de": "c1", "para": "e1", "rotulo": "valida", "cobre": ["r1"] }
```

### Decisão (`decisao`)
```json
{ "tipo": "decisao", "id": "d1", "col": 1, "linha": 1, "texto": "Mês fechado?", "cor": "amarelo", "cobre": ["k1"] },
{ "tipo": "cartao", "id": "c-sim", "col": 2.6, "linha": 1, "titulo": "Lê C_CONEST", "cor": "verde", "cobre": ["k2"] },
{ "tipo": "seta", "id": "s-sim", "de": "d1", "para": "c-sim", "rotulo": "sim", "cobre": ["r1"] }
```

### Linha do tempo (`linha_do_tempo`)
```json
{ "tipo": "linha_do_tempo", "id": "lt1", "col": 1, "linha": 1, "largura": 2, "cor": "azul",
  "itens": [
    { "quando": "Dia 1", "titulo": "Abertura", "texto": "Congela saldo base" },
    { "quando": "Dia 2", "titulo": "Auditoria", "texto": "Confere divergências" }
  ], "cobre": ["k1"] }
```

### Sequência (`sequencia`)
```json
{ "tipo": "sequencia", "id": "sq1", "col": 1, "linha": 1, "largura": 2.5, "cor": "verde",
  "participantes": ["UI", "API", "Oracle"],
  "mensagens": [
    { "de": "UI", "para": "API", "texto": "GET /consumo" },
    { "de": "API", "para": "Oracle", "texto": "SELECT" },
    { "de": "Oracle", "para": "UI", "texto": "JSON", "retorno": true }
  ], "cobre": ["k1"] }
```

### Árvore / Hierarquia (`arvore`)
```json
{ "tipo": "arvore", "id": "av1", "col": 1, "linha": 1, "largura": 2.5, "cor": "verde",
  "raiz": {
    "titulo": "Suprimentos",
    "filhos": [
      { "titulo": "Gestão (52)", "filhos": [{ "titulo": "Consumo" }] },
      { "titulo": "Inventário" }
    ]
  }, "cobre": ["k1"] }
```
