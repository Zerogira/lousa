---
name: criar-aula-lousa
description: >-
  Cria aulas completas e autossuficientes para a Lousa (Excalidraw em modo
  fluxograma), gerando Material limpo para o aluno, mapa de conhecimento
  (.mapa.json), planejamento por regiões com representações adequadas e
  roteiro validado com cobertura e geometria (--strict) + revisão só pelo
  quadro e no navegador. Use sempre que o usuário pedir para criar, montar,
  planejar ou gerar uma aula ou apresentação na Lousa.
---

# Criar Aula na Lousa (`completo` por padrão; `palco` a pedido)

Aulas novas seguem o padrão **`completo`** com **o desenho como protagonista**: o quadro mostra a estrutura (quem fala com quem, o que acontece, onde decide ou trava) e o botão **📖 Material** guarda a profundidade. Só use o modo **`palco`** se o usuário pedir explicitamente.

### Regra do quadro (vale sobre qualquer outra orientação)
1. **Uma figura central por seção**, de preferência horizontal. Os passos **completam a mesma figura**; não empilhe um bloco novo por passo.
2. Alinhe o fluxo principal com `"ao_lado_de": "<peça anterior>", "lado": "direita"`; o detalhe (erro, ramificação) fica abaixo do nó a que pertence.
3. Cada caixa: título curto + no máximo uma linha. Cada passo: **no máximo uma frase** explicativa (até 2 linhas).
4. Concreto no lugar de texto: ícone (`logo`), janela `mockup`/`navegador`, `codigo`, captura de tela real quando o usuário fornecer.
5. Parágrafos, listas de regras, códigos, metas e a maioria das tabelas vão para o `.md`. `tabela` e `explicacao` só quando a comparação **é** o assunto da seção.
6. No quadro inteiro, cada seção precisa ser entendida de relance.

---

## Sequência obrigatória (`completo`)

### 0. Entender (fontes reais + custo em 1 linha)
1. Identifique assunto, objetivo (verbo de Bloom), público, conhecimento prévio e fontes.
2. **Código quando a doc não basta:** se a documentação estiver incompleta ou desatualizada, leia os arquivos reais do módulo (páginas, abas, tipos, serviços e funções de cálculo/validação — nunca só as primeiras 100 linhas). Se não tiver acesso à pasta ou não localizar um menu citado, **peça permissão ou o caminho exato** antes de prosseguir — nunca substitua por módulo homônimo.
3. Pergunte apenas o que mudaria a aula.
4. Informe a **previsão de custo em uma linha** (sem tabela longa nem pedido de aprovação), ex.: *"Estimativa: ~X k tokens (entrada+saída); custo baixo/médio conforme o modelo."*

### 1. Explicar por completo (`materiais/<slug>.md`)
1. Leia [references/guia-pedagogico.md](./references/guia-pedagogico.md) e [references/modelo-material.md](./references/modelo-material.md).
2. Escreva `materiais/<slug>.md` como explicaria o assunto numa conversa completa, **sem pensar na lousa**:
   - **Passo 1 obrigatório — O que é cada coisa antes de interagir:** comece apresentando brevemente **quem são os atores, sistemas, tabelas, siglas ou conceitos centrais** (o que é e para que serve cada um, em linguagem direta), assumindo que quem assiste ainda não conhece aqueles nomes. Só depois explique como eles se conectam, competem ou funcionam juntos.
   - **Proibido agrupamento preguiçoso:** em sistemas/módulos, cada aba ou recurso relevante precisa explicar **para que serve + o que calcula/faz + o que valida**.
   - Fatos conferidos nas fontes; lista de fontes no fim.
   - **Nenhuma instrução de produção** no `.md` (nada de "padrão de mural", "âncora", "acento de cor" ou nomes de peças): esse arquivo vai direto para o botão **📖 Material** da Lousa.

### 2. Mapear (`materiais/<slug>.mapa.json`)
1. Leia [references/mapa-conhecimento.md](./references/mapa-conhecimento.md).
2. Releia `materiais/<slug>.md` parágrafo a parágrafo: todo ponto importante vira um item em `itens` (incluindo itens `tipo: "definicao"` para cada peça/sistema/tabela central antes dos fluxos), as conexões viram `relacoes` e as perguntas que verificam o objetivo viram `checagem`. **`essencial` = precisa aparecer na figura**; detalhe que basta estar no Material é `complementar`.

### 3. Planejar a lousa (`regioes` no `.mapa.json`) + Checkpoint único
1. Leia [references/representacoes.md](./references/representacoes.md).
2. Preencha `regioes` no `.mapa.json` respondendo, para cada região:
   - quantas regiões serão (acima de 8 regiões, divida em aulas *"Parte 1" / "Parte 2"*, cada uma com seu mapa — **dividir, nunca cortar**);
   - hierarquia (**Região 1 obrigatória: apresentar o que é cada peça/ator/sistema/tabela principal** em linguagem clara; só a partir da Região 2 mostrar fluxos, relações e comparações);
   - distribuição espacial e quais conexões ligam as ideias;
   - qual é a figura central (nós e setas, na ordem), que evidência concreta aparece e o que fica só no Material;
   - como o olhar do aluno percorre a região.
3. **Checkpoint único:** mostre ao usuário um resumo curto no chat (objetivo, seções/regiões, representações escolhidas e links para `.md` e `.mapa.json`) antes de gerar o roteiro. *(Dispensado se o usuário pediu modo direto.)*

### 4. Gerar (`exemplos/<slug>.roteiro.json`)
1. Leia [references/guia-visual.md](./references/guia-visual.md) e as seções relevantes de `docs/roteiro.md`.
2. Gere o roteiro com:
   ```json
   {
     "titulo": "…",
     "subtitulo": "…",
     "padrao": "completo",
     "modo": "fluxograma",
     "densidade": "compacto",
     "tema": "lousa",
     "capa": true,
     "encerramento": { "titulo": "…", "mensagem": "<regra de bolso>" },
     "mapa": "../materiais/<slug>.mapa.json",
     "material_arquivo": "../materiais/<slug>.md",
     "secoes": [ … ]
   }
   ```
   - Construa uma região por vez; **toda peça relevante declara `"cobre": [...]`**.
   - **Texto:** siga a *Regra do quadro*. Não existe teto para o total de seções, mas limite a **1 conceito novo por passo** e cerca de 5 peças.
   - **Proximidade e IDs:** `ao_lado_de` aponta só para peça de passo anterior **da mesma seção**; IDs curtos, únicos e descritivos (`api`, `n-trava`, `e-cmd`).

### 5. Validar e corrigir (obrigatório)
1. Rode até atingir **`0 avisos geométricos`** e **100% dos essenciais cobertos**:
   ```powershell
   $env:PYTHONIOENCODING = "utf-8"; python scripts/lousa/gerar_aula.py exemplos/<slug>.roteiro.json aulas/<slug>.excalidraw --strict
   ```
2. Siga integralmente [references/revisao.md](./references/revisao.md):
   - Revisão pedagógica e de completude (reler o `.md` vs quadro);
   - Revisão **"só pelo quadro"** rodando `--texto` e respondendo cada pergunta de `checagem`;
   - Revisão visual no app (`http://localhost:3737/?aula=<slug>.excalidraw` ou porta ativa).
   - Qualquer falha volta à etapa 3 ou 4 e é corrigida antes da entrega — nunca apenas relatada.

### 6. Entregar
Informe ao usuário:
- Links clicáveis para `materiais/<slug>.md`, `materiais/<slug>.mapa.json`, `exemplos/<slug>.roteiro.json` e `aulas/<slug>.excalidraw`.
- Contagem de regiões/passos/elementos e cobertura (`essenciais` e `complementares`).
- O que foi verificado no navegador (ou declarar explicitamente se não foi verificado).

---

## Modo `palco` (somente a pedido explícito)

Se o usuário pedir aula enxuta para apresentação falada (`"padrao": "palco"`), mantenha âncoras curtas no quadro e a explicação longa no `materiais/<slug>.md` (ainda limpo, sem instruções de produção para o aluno), seguindo as regras de `palco` em `docs/roteiro.md`.
