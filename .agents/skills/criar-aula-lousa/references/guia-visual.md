# Guia Visual para a Etapa 2 (cartões, cor, hachura, logos e setas)

Leia antes de escrever `exemplos/<slug>.roteiro.json`. Complementa *Guia de direção de arte* em `docs/roteiro.md`.

## 1. Cartão neutro é o padrão; cor é destaque

| Papel do cartão | Receita |
|---|---|
| **Neutro** (nós comuns, itens de lista, etapas) | `"cor": "branco", "preenchimento": "vazio"` |
| **Estrutural** (precisa de corpo, mas sem alarde) | `"cor": "branco"` (hachura cinza padrão) |
| **Destaque** (protagonista do passo, hub de leque, ponto de atenção) | `"cor": "verde" \| "azul" \| "amarelo"` com hachura (padrão) |
| **Alerta** (erro, trava, risco) | `"cor": "vermelho"` com hachura |
| **Categoria discreta** (raro) | `"cor": "branco", "fundo": "verde", "preenchimento": "hachura"`: borda branca, riscos num tom escuro da cor |

Critérios:

- **Um destaque colorido por passo**, no máximo dois visíveis por tela. Antes de colorir, pergunte: "se eu tirar a cor, o aluno perde o foco?". Se não, deixe neutro.
- A cor acompanha o **significado** (verde = fluxo principal/correto, azul = origem/entrada, amarelo = atenção/decisão, vermelho = erro). Não use cor só para variar.
- Alternar estilos sem critério (um colorido, um neutro, um colorido) vira ruído. Alterne **por papel**, nunca por posição.
- **Evite** borda colorida com fundo de **outra** cor: briga com o texto e com a hachura. Para fundo colorido, use borda branca (receita "categoria discreta").
- Cartão de cor persiste nos passos seguintes: se o protagonista de um passo vai virar neutro depois, use `remover` e recrie ou aceite que ele continua em destaque.
- Notas (`nota`) já trazem cor própria (post-it); não combine com muitos cartões coloridos no mesmo passo.

## 2. Logos e ícones

- `"logo": "<arquivo>"` embute a imagem à esquerda do título. Use **somente** quando o cartão é uma empresa ou produto de marca conhecida (OpenAI, Gemini, NVIDIA, Oracle, Docker…) e a imagem **já está** em `exemplos/logos/` (png, svg, jpg ou webp).
- Se a imagem não existe, **não invente nem baixe sozinho**: avise o usuário no resumo final ("faltam logos de X e Y em `exemplos/logos/`") e entregue sem o campo.
- Um logo por cartão; use em cartões neutros (`branco`/`vazio`) para a marca aparecer limpa, em tamanho pequeno (a pill já ajusta).
- **Ícones genéricos** (`ic-usuario`, `ic-filtro`, `ic-cadeado`, `ic-banco`.svg em `exemplos/logos/`) usam o mesmo campo `logo` para papéis concretos. Se faltar um, pode desenhar um SVG simples no mesmo estilo (traço, 48×48). Marcas continuam sem inventar.

## 3. Setas organizadas

- Um nó que leva a vários: **`leque`** (setas saem todas do mesmo ponto e abrem em curva suave). Não desenhe várias `seta` do mesmo cartão para alvos lado a lado: elas se cruzam ao sair.
- **A seta tem a cor do cartão de onde sai**: cartão branco → seta branca, cartão verde → seta verde (sem `cor`, o gerador já herda). No leque, `cor_seta` = cor do hub.
- Sequência simples: `seta` reta ou `"curva": "auto"`, rótulo de 1–2 palavras.
- No leque com hub colorido: `"cor": "branco", "preenchimento": "vazio", "cor_seta": "<cor do hub>"`.
- No máximo 8 itens por leque; passando de 6, prefira dois passos (metade em cada).

## 4. Hierarquia de leitura e peças novas (`completo`)

- **Ordem de leitura:** título da seção → figura central da esquerda para a direita → detalhe abaixo do nó → uma frase do passo (`texto`, `"cor": "suave"`).
- **`explicacao` e `tabela`:** exceção, só quando a comparação ou a regra é o próprio assunto.
- **Peças de representação:** prefira `decisao` para desvios, `linha_do_tempo` para marcos cronológicos, `sequencia` para trocas entre participantes, `arvore` para hierarquias/mapas mentais e **`conclusao`** (banner retangular com faixa lateral, **nunca** `tese` oval) para a conclusão ou regra de bolso final.

## 5. Checklist visual (antes de entregar)

- [ ] No máximo 1–2 cartões coloridos com hachura por passo; o resto neutro.
- [ ] Nenhuma borda colorida com fundo de outra cor.
- [ ] Logos só em marca conhecida e com arquivo existente.
- [ ] Vários destinos a partir de um nó usam `leque`.
- [ ] Uma figura central por seção; no máximo uma frase por passo.
- [ ] `--strict` com `0 avisos geométricos` e `100%` dos essenciais cobertos.
