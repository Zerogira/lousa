---
name: criar-aula-lousa
description: >-
  Cria aulas didáticas de alta qualidade para a Lousa (Excalidraw em modo
  fluxograma/mural compacto) em pipeline de duas etapas: primeiro estima o
  custo de tokens e gera o Material da Aula (.md) para revisão rápida, depois
  compila o roteiro.json com validação geométrica --strict até zerar avisos.
  Use sempre que o usuário pedir para criar, montar, planejar ou gerar uma aula
  ou apresentação na Lousa.
---

# Criar Aula na Lousa (Pipeline em 2 Etapas + Previsão de Tokens)

Este skill separa **pedagogia** (Etapa 1: Material da Aula) de **composição visual** (Etapa 2: JSON + `gerar_aula.py --strict`), evitando que a IA sacrifique didática ou layout tentando fazer tudo num único disparo.

## Etapa 0 — Levantamento das fontes e previsão de custo de tokens

Antes de escrever o Material da Aula:

1. **Identifique e meça as fontes** do assunto pedido (notas na Base de Conhecimento, documentação e **código real** do repositório).
   - **Código quando a doc não basta:** se a documentação estiver incompleta ou desatualizada, leia os arquivos reais do módulo (páginas, abas, tipos, serviços/endpoints e funções de cálculo/validação — nunca apenas as primeiras 100 linhas). Se não tiver acesso à pasta ou não localizar um menu citado pelo usuário, **peça permissão ou o caminho exato** antes de prosseguir — nunca substitua por um módulo de nome parecido.
2. **Estime o porte da aula** com base no pedido:
   - **Curta:** 1–2 seções, 4–6 passos (1 tema focado).
   - **Média:** 3–4 seções, 8–12 passos (2–4 subtemas ou fluxo completo).
   - **Completa:** 5 seções, 13–18 passos (visão de arquitetura + aprofundamentos). Acima de 5 seções o mural fica alto e estreito no *quadro inteiro*: prefira dividir em duas aulas.
3. **Apresente a previsão de tokens** em uma tabela compacta antes de gerar (estimativa por `~4 caracteres = 1 token`):

   | Etapa | Tokens estimados (entrada + saída) | Observação |
   |---|---|---|
   | Leitura das fontes + guia | `~X k` entrada | Volume real lido + `docs/roteiro.md` (`~10k`) |
   | Etapa 1 — Material da Aula (`.md`) | `~1,5k–8k` saída | Conforme porte (Curta / Média / Completa) |
   | Etapa 2 — `roteiro.json` + `--strict` | `~4k–12k` saída | Inclui 1–2 rodadas de ajuste geométrico |
   | Verificação no navegador *(opcional)* | `+15k–30k` total | Screenshots dos passos críticos + quadro inteiro |

   - Se quiser dar o custo em USD, use o preço atual do modelo em uso (se souber) e diga que é **ordem de grandeza**; não invente preço. Sem browser, uma aula Média costuma ficar em dezenas de milhares de tokens no total.
4. **Confirmação rápida:** pergunte em 1 linha se o usuário aprova o porte/escopo (e se quer verificação visual no navegador no final). *Exceção:* se o usuário já disse "pode seguir direto" ou "faz tudo sem pausar", exiba a previsão e avance direto para a Etapa 1.

---

## Etapa 1 — Material da Aula (`materiais/<slug>.md`)

Foque **100% em clareza pedagógica, fluxo narrativo e direção de cena** — sem escrever JSON nem coordenadas.

1. Leia [references/guia-pedagogico.md](./references/guia-pedagogico.md) e o modelo em [references/modelo-material.md](./references/modelo-material.md).
2. Crie `materiais/<slug>.md` na raiz do projeto `lousa` (crie a pasta se não existir; `<slug>` em minúsculas, com hífens, sem acento — o mesmo slug vale para o `.roteiro.json` e o `.excalidraw`). Aplique as diretrizes pedagógicas e inclua:
   - Cabeçalho com título, **objetivo verificável** (o que quem assiste consegue explicar/decidir ao final), público e porte.
   - Capítulos em progressão didática (ex.: *Dor / Cenário real → Exemplo concreto → Como funciona → Armadilha / Regra crítica → Síntese acionável*).
   - Para cada capítulo (= **seção** na Lousa), o **padrão de mural** (`espinha + alas`, `leque de pills` ou `faixas com grupo compartilhado`).
   - Para cada **passo**: **Ideia central** (1 frase, 1 conceito novo), **Âncora no quadro + direção visual** (rótulos curtos que vão nas peças e quais peças usar) e **Fala** (2–4 linhas com o "porquê").
   - **Proibido agrupamento preguiçoso:** em aulas sobre sistemas/módulos, nunca esconda 4–8 abas ou funcionalidades distintas dentro de um único bloco genérico. Cada aba/recurso relevante deve ter espaço próprio explicando **para que serve + o que calcula/faz + o que valida** (ajustando o porte da aula se precisar de mais passos).
3. **Autorrevisão antes do checkpoint** (corrija no `.md` o que falhar):
   - [ ] Cada seção abre com cenário/dor concreta, não com definição.
   - [ ] Nenhum passo introduz 2 conceitos novos; nenhum rótulo de âncora passa de 4 palavras.
   - [ ] Pelo menos 1 contraste "Parece X / Na prática Y" na aula.
   - [ ] Cada `revelar: "clique"` tem a pergunta-gancho escrita.
   - [ ] A `tese` final é uma regra de bolso acionável (≤ ~40 caracteres), não um resumo.
   - [ ] A fala não repete o texto dos cartões; ela explica o que o quadro não diz.
4. **Checkpoint de revisão:** mostre ao usuário o link clicável para `materiais/<slug>.md` com um resumo das seções/passos e pergunte se quer ajustar, cortar ou aprofundar algo antes de gerar o quadro. *(Se o usuário pediu modo direto, avance imediatamente para a Etapa 2.)*

---

## Etapa 2 — Compilação Visual (`exemplos/<slug>.roteiro.json` → `aulas/<slug>.excalidraw`)

Com o Material da Aula fechado, foque **100% em composição espacial e limpeza visual**.

1. Leia [references/guia-visual.md](./references/guia-visual.md) (cartão neutro × destaque, hachura, logos e setas) e, em `docs/roteiro.md`, as seções *Grade (sem pixels)*, *Tipos de peça*, *Visual dos cartões e setas*, *Modo fluxograma contínuo*, *Tema e material* e *Como desenhar um mural* (se ainda não leu na sessão). Use `exemplos/hcescritorio-fluxos.roteiro.json` como **modelo de referência** (compacto, ala com `ao_lado_de`, `leque`, grupo entre passos, `tese` com pulso, `clique_expande`).
2. Crie `exemplos/<slug>.roteiro.json` com este esqueleto na raiz:
   ```json
   {
     "titulo": "…", "subtitulo": "…",
     "modo": "fluxograma", "densidade": "compacto", "tema": "lousa",
     "capa": true, "encerramento": { "titulo": "…", "mensagem": "<regra de bolso>" },
     "material": [{ "titulo": "…", "url": "https://…" }],
     "secoes": [ … ]
   }
   ```
   - `tema`: `lousa` | `estudio` | `readme`. `material`: só links http/https vindos das fontes do `.md` (omita se não houver).
   - **Mapeamento `.md` → JSON:** seção do `.md` = item de `secoes`; passo = item de `passos` (`nome` curto, ≤ ~25 caracteres, pois aparece no HUD); âncoras = textos das peças; pergunta-gancho = cartão/nota mostrado antes do clique, com `"animacao": { "revelar": "clique" }` no passo; fala = **não entra no JSON**.
   - **IDs:** curtos, únicos na aula e descritivos (`api`, `db`, `n-token`, `lq-prov`); nunca reutilize um id removido.
3. **Regras de proximidade (o gerador ou o validador reclamam se violadas):**
   - `ao_lado_de` aponta **só** para peça de passo anterior **da mesma seção** (`lado`: `direita` padrão, `esquerda`, `abaixo`); sem ele, use `posicao`: `abaixo` (padrão) | `direita` | `esquerda`.
   - `seta` liga peças **da mesma seção**; nunca entre extremos do quadro (> 1500 px na horizontal vira aviso `salto`).
   - `leque.de` aponta para um hub **do mesmo passo**; 3–7 itens (máx. 8), 1–2 palavras cada.
   - `grupo.envolve` só peças da mesma seção (pode juntar passos seguidos).
   - Prefira espinha vertical + alas curtas a fileiras com 3+ passos para a direita.
4. **Orçamento visual e tipográfico:**
   - Máximo de 4–5 peças novas por passo; em cada passo, uma peça principal clara.
   - Título de `cartao` ≤ 18 caracteres (ou `largura` 1.3+); subtítulo em até 2 linhas. Use `"variante": "compacto"` para nós secundários e `"pill"` para itens curtos.
   - Rótulo de `seta` com 1–2 palavras; `curva: "auto"` quando houver peça no caminho, `"cima"`/`"baixo"` para forçar o arco.
   - `tese` é escrita em MAIÚSCULAS (mais larga): ≤ ~40 caracteres, ou quebre com `\n`. `"pulso": true` só na tese final (no máximo 1–2 pulsos na aula).
   - Peças por função: `leque` (listas sob um nó), `codigo` (trechos), `tabela` (comparações/armadilha), `nota` (princípio; `aviso: true` para alerta), `mockup` (tela), `grupo` (camada), `tese` (conclusão).
   - **Cartão neutro por padrão** (`"cor": "branco", "preenchimento": "vazio"`); cor + hachura só no protagonista do passo (1 por passo, máx. 2 por tela), no hub de um `leque` ou no alerta. Vermelho apenas para erro, trava ou alerta. Evite borda colorida com fundo de outra cor.
   - `"logo"` só em empresa/produto de marca conhecida e com arquivo em `exemplos/logos/`; sem arquivo, omita e avise o usuário.
   - Um nó que aponta para vários: use `leque` (setas organizadas), não várias `seta` soltas.
   - `clique_expande: true` só em peça cujo passo de destino existe e vale a pena abrir (mostra `»` no canto).
5. **Compile com o validador geométrico rigoroso** (no Windows, force UTF-8 antes):
   ```powershell
   $env:PYTHONIOENCODING = "utf-8"; python scripts/lousa/gerar_aula.py exemplos/<slug>.roteiro.json aulas/<slug>.excalidraw --strict
   ```
6. **Loop de correção determinístico:** se sair com código 1, leia os avisos (use `--json-avisos` para lê-los estruturados) e corrija pela causa:
   - `sobreposicao` → mude `col`/`linha`, use `ao_lado_de`/`posicao` ou reduza peças no passo.
   - `texto-estoura` → encurte o texto (preferível) ou aumente `largura`.
   - `rotulo` / `seta-cruza` → encurte o rótulo, use `curva: "auto"` ou reposicione a peça.
   - `salto` → aproxime o destino da origem (`ao_lado_de`) ou remova a seta.
   Repita até **`0 avisos geométricos`**. O validador estima larguras de texto: `0 avisos` é necessário, mas não prova que o quadro está bonito.

---

## Etapa 3 — Verificação visual (opcional) e entrega

1. Se o usuário optou por verificação visual: veja se a Lousa já está rodando (`http://localhost:3737`); se não, suba com `run.bat` na raiz do projeto (porta inicial 3737; se ocupada, ele usa a próxima livre — leia a porta no terminal). Abra `http://localhost:<porta>/?aula=<slug>.excalidraw`, confira os passos com clique/leque/ala, o **quadro inteiro** (tecla `F`) e se nenhum texto encosta na borda. Desligue o servidor só se foi você que o subiu.
2. Entregue ao usuário:
   - Links clicáveis para `materiais/<slug>.md`, `exemplos/<slug>.roteiro.json` e `aulas/<slug>.excalidraw`.
   - Contagem final de seções/passos/elementos e confirmação de `0 avisos geométricos` no `--strict`.
   - Nota rápida se houver algum ponto de melhoria visual ou pedagógica observado.
