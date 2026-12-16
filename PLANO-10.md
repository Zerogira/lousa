# Plano 10 da Lousa: aulas completas (conteúdo, representação e validação)

Para uma IA executora, sem acesso à conversa que gerou o plano. Contexto e diagnóstico: [docs/diagnostico-skill-aulas.md](docs/diagnostico-skill-aulas.md). Continua o `PLANO-9.md` (tarefas 50 a 57).

## Objetivo

Aula nova deve **ensinar sozinha**: quem abre o quadro sem apresentador entende o assunto. Hoje o quadro guarda cerca de 20% do texto do Material (`hcescritorio-suprimentos`: 2,5 mil de 12,8 mil caracteres) porque a skill manda descartar a explicação, o gerador não quebra linha sozinho e nada confere perda.

Decisões do dono do projeto (não reabrir):
- O padrão das aulas novas é **`completo`**. O estilo enxuto atual continua disponível a pedido, como **`palco`**.
- Vale só para aulas novas. **Não refazer aulas existentes.**
- Sem dependências novas (nem npm, nem pip). Skills externas não são chamadas nem instaladas.
- A prioridade é qualidade didática e profundidade, não economia de tokens.

## Regras de execução

1. Uma tarefa por vez, na ordem da seção "Ordem". Só feche a tarefa com o "Pronto quando" verificado.
2. Há alterações **não commitadas** na árvore (`git status`), de trabalho anterior. Não descarte, não reverta, não faça `git checkout`/`stash`. Antes de começar, peça ao usuário para commitar ou autorizar o commit. Commit só quando o usuário pedir.
3. **Nunca regrave os arquivos existentes em `aulas/`.** Alguns têm ajustes manuais que o roteiro não reproduz. Gere saídas de comparação em uma pasta temporária.
4. Textos, nomes de função e comentários em português, no estilo do arquivo. Alteração mínima em `packages/` (este plano não precisa de nenhuma).
5. Os arquivos usam CRLF em parte do repositório: preserve o fim de linha de cada arquivo.
6. Compatibilidade: **roteiro sem `"padrao"` gera saída byte a byte igual à de hoje.** Todo comportamento novo de layout e validação é ligado por `"padrao": "completo"`. As peças novas funcionam nos dois.
7. Se algo no código não bater com este plano (função ausente, linha deslocada), o código manda: localize pelo nome e registre a diferença.
8. Não copie texto nem código de `coleam00/excalidraw-diagram-skill` (sem licença). As ideias já estão reescritas aqui.

Verificações (rodar ao fim de cada tarefa que toque o item):

```powershell
$env:PYTHONIOENCODING = "utf-8"; python scripts/lousa/test_gerar_aula.py
```
```powershell
yarn test:typecheck
```
```powershell
yarn vitest run excalidraw-app
```
```powershell
npx eslint --max-warnings=0 excalidraw-app/lousa excalidraw-app/presentation
```

Antes de commitar: `yarn test:update` (CLAUDE.md), conferindo que só mudaram snapshots esperados.

Ponto de partida conhecido: testes Python 50 ok; vitest `excalidraw-app` 119 ok. No gerador atual, `hc-auditor` tem 1 aviso geométrico, `quadro-2d` 11, `tour-recursos` 1, os demais 0. Esses avisos são anteriores; não os corrija neste plano.

## Mapa do código

| Onde | O que é |
|---|---|
| `scripts/lousa/gerar_aula.py` | `estimar_largura`, `ajustar_texto` (~188–218), `Builder` (~453), `build_piece` (~747: `cartao`, `leque`, `caixa`, `texto` ~965, `codigo`, `nota` ~1157, `tabela` ~1209, `grupo` ~1292, `tese`, `mockup`), `config_da_aula` (~1703), `generate_fluxograma` (~2293), `_tipos_do_roteiro` (~2800), `validar_geometria` (~2832), `main` (~2964) |
| `scripts/lousa/test_gerar_aula.py` | testes; o `__main__` coleta toda função `test_*`. Helpers `_aula`, `_por_nome` |
| `.agents/skills/criar-aula-lousa/` | a skill (`SKILL.md` e `references/`) |
| `docs/roteiro.md` | formato do roteiro |
| `excalidraw-app/lousa/material.ts` | `lerMaterialDaAula`, `lerTextoDoMaterial` |
| `excalidraw-app/presentation/Presentation.tsx` / `.scss` | painel `.lousa-material__painel` |

Contratos que não mudam: cada peça nomeia a forma principal `"<id>-box"` em `customData.name`; peças compostas são agrupadas (`agrupar`); `anchors[id] = (x, y, w, h)` alimenta setas e `grupo`; no fluxograma há uma moldura-raiz, cada elemento leva `customData.passo`, e setas são criadas depois de posicionar os passos.

## Formato novo (referência)

Roteiro:

```json
{
  "padrao": "completo",
  "modo": "fluxograma",
  "densidade": "compacto",
  "mapa": "../materiais/<slug>.mapa.json",
  "material_arquivo": "../materiais/<slug>.md"
}
```

- Caminhos relativos à pasta do roteiro. `material_texto` continua aceito; informar os dois é erro.
- `"padrao"`: `"completo"` | `"palco"`; ausente = `palco`. Outro valor é erro.
- `completo` exige `modo: "fluxograma"` com densidade compacta, `mapa` e material. Faltando, erro claro dizendo o que falta.
- Peça (de qualquer tipo, inclusive `seta` e `grupo`) aceita `"cobre": ["k1", "r2"]`.

Mapa de conhecimento `materiais/<slug>.mapa.json`:

```json
{
  "assunto": "…",
  "pergunta_focal": "…",
  "objetivo": { "verbo": "diagnosticar", "texto": "…" },
  "publico": "…",
  "conhecimento_previo": ["…"],
  "fontes": ["caminho ou URL"],
  "itens": [
    { "id": "k1", "tipo": "mecanismo", "prioridade": "essencial", "texto": "…", "fonte": "…" }
  ],
  "relacoes": [
    { "id": "r1", "de": "k1", "verbo": "valida", "para": "k2", "prioridade": "essencial" }
  ],
  "regioes": [
    { "secao": "…", "pergunta": "…", "representacao": "sequencia", "itens": ["k1"], "porque": "…" }
  ],
  "checagem": [ { "pergunta": "…", "itens": ["k1", "r1"] } ]
}
```

- `tipo`: `contexto`, `conceito`, `definicao`, `finalidade`, `componente`, `mecanismo`, `etapa`, `exemplo`, `caso-de-uso`, `excecao`, `erro-comum`, `consequencia`, `aplicacao`.
- `prioridade`: `essencial` | `complementar`.
- `regioes` é o plano da lousa: a ordem da lista é a ordem de leitura.

---

## Tarefas

### 58. Quebra de linha automática (só em `completo`)

Em `gerar_aula.py`:
- Nova `quebrar_linhas(texto, largura_max, size, font=FONT) -> str`: quebra por palavras, preserva os `\n` existentes, usa a mesma estimativa de largura do `Builder.text` (fator 0.6 para código). Palavra maior que a largura fica inteira (o validador avisa).
- Passar `padrao` até `build_piece` (parâmetro ou global limpo em `generate_lesson`, como `COR_CARTOES`).
- `texto`: quebra em `span_to_w(largura)`; `subtitulo` também.
- `nota`: a caixa mantém a largura da grade (não alarga); o texto quebra em `w - 36`; a altura cresce.
- `tabela`: cabeçalho e células quebram na largura da coluna; altura de cada linha = maior número de linhas × tamanho × 1.25 + 12; novo campo opcional `larguras: [1, 2, 2]` (proporções).
- `cartao`: subtítulo quebra em quantas linhas precisar e o cartão cresce; título mantém a regra atual.
- Linhas de `codigo` **não** quebram (o validador avisa se estourar).

Testes: parágrafo de 300 caracteres em `texto`, `nota`, célula e subtítulo fica dentro da largura; linhas de tabela não se sobrepõem; sem `padrao`, saída igual à anterior.

Pronto quando: testes passam e os 7 roteiros de `exemplos/` geram byte a byte igual à geração feita **antes** da mudança (gere a base antes de editar).

### 59. Refluxo vertical dentro do passo e fim do limite 4×3 (só em `completo`)

A grade tem linhas em y fixo; texto que cresce passa por cima da peça de baixo.
- Em `generate_fluxograma`, depois de criar as peças do passo (antes de setas e grupos): percorrer os blocos em ordem de topo original e empurrar cada um para baixo até ficar a pelo menos 40 px de todo bloco anterior que se cruze com ele na horizontal. Deslocar elementos (`_deslocar`) **e** âncoras.
- `leque` e seu hub formam um bloco rígido (as setas do leque já foram desenhadas).
- Remover, em `completo`, o erro "peças demais para a grade 4x3": o fluxo automático continua em linhas 4, 5…
- `grupo` continua calculado depois, a partir das âncoras deslocadas.

Testes: nota longa na linha 1 não sobrepõe cartão na linha 2; leque continua ligado ao hub; grupo envolve as posições novas; 5 linhas automáticas geram sem erro.

Pronto quando: nenhum caso acima gera aviso `sobreposicao`.

### 60. Peça `explicacao`

Bloco de texto corrido para o "o quê / como / por quê".

```json
{ "tipo": "explicacao", "id": "e1", "col": 1, "linha": 2, "largura": 2,
  "titulo": "Por que existe a trava", "texto": "Parágrafo.\n\nOutro parágrafo.",
  "itens": ["ponto um", "ponto dois"], "cor": "verde", "cobre": ["k4"] }
```

- Visual: barra vertical fina na cor à esquerda, título 24, corpo 20 em `giz`, itens com "•". Sem caixa pesada. `<id>-box` é um retângulo transparente (traço transparente) que serve de âncora.
- `largura` padrão 2. Altura calculada pelo texto. Quebra automática **sempre** (é peça nova).
- Registrar em `_tipos_do_roteiro`/validador e agrupar os elementos.

Pronto quando: teste de geração, de âncora para seta e de 0 avisos passa; conferido no navegador (traço transparente não aparece, animação de entrada funciona).

### 61. Peças de representação que faltam

Cada uma com teste, seção em `docs/roteiro.md` e conferência no navegador.

| Peça | Campos | Desenho |
|---|---|---|
| `decisao` | `texto`, `cor`, grade | losango (`diamond`) com texto centrado e quebrado; saídas por `seta` com `rotulo` "sim"/"não" |
| `linha_do_tempo` | `itens: [{quando, titulo, texto}]`, `largura` | eixo vertical, marcador por item, data à esquerda, título e texto à direita; âncoras `<id>-1`, `<id>-2`… |
| `sequencia` | `participantes: ["…"]` (2 a 5), `mensagens: [{de, para, texto, retorno?}]` | cabeçalhos, linhas de vida tracejadas, setas horizontais numeradas, retorno tracejado; participante desconhecido é erro |
| `arvore` | `raiz: {titulo, filhos: [...]}` | árvore indentada com linhas, até 4 níveis; serve a mapa mental, hierarquia e classificação |

Em `completo`, `leque` aceita mais de um nível usando outro `leque` com `de` apontando para um item (`<id>-2`); se isso exigir mudar o bloco rígido da tarefa 59, trate pai e filhos como um bloco só. Setas internas dessas peças não podem gerar `seta-cruza`.

Pronto quando: um roteiro `exemplos/representacoes.roteiro.json` com as quatro peças gera com 0 avisos em `--strict` e abre corretamente na apresentação.

### 62. Material lido de arquivo

- `config_da_aula`: aceitar `material_arquivo` (UTF-8, relativo à pasta do roteiro) e gravar em `materialTexto`. Arquivo ausente ou vazio, ou os dois campos juntos: erro claro.

Testes: lê o arquivo; erros. Pronto quando: testes passam.

### 63. Cobertura: nada essencial some

- `generate_lesson` (ou `main`) carrega o `mapa` e valida o formato: ids únicos, `tipo`/`prioridade` válidos, `relacoes` e `regioes` e `checagem` só citando ids existentes.
- Novos avisos em `validar_geometria` (ou função irmã somada à mesma lista), só em `completo`:
  - `nao-coberto`: item ou relação essencial sem peça com o id em `cobre`;
  - `id-desconhecido`: `cobre` cita id que não está no mapa;
  - `cobre-sem-texto`: peça com `cobre` que não produz nenhum texto visível (para relação coberta por `seta`, exigir `rotulo`).
- A saída normal imprime `cobertura: E/E essenciais, c/C complementares`.
- `--strict` falha com qualquer um dos três.

Testes: um por aviso, mais o caso limpo. Pronto quando: remover o `cobre` de um item essencial faz `--strict` sair com 1.

### 64. Legibilidade (só em `completo`)

Novos avisos:
- `passo-grande`: caixa de um passo maior que 1600 × 1000 (a câmera enquadra o passo e o texto fica pequeno). Conselho: dividir em dois passos.
- `fonte-pequena`: texto com `fontSize` < 16.
- `texto-estoura` passa a conferir também `texto`, `explicacao` e as peças da tarefa 61 contra a própria largura.
- Trocar o conselho de `texto-estoura` em `completo`: "aumente `largura`, quebre em outra peça ou divida o passo", **nunca** "encurte o texto".

Pronto quando: testes por aviso passam.

### 65. Exportar o texto visível

`python scripts/lousa/gerar_aula.py roteiro.json saida.excalidraw --texto` imprime, na ordem de seções e passos, só o que aparece no quadro (incluindo rótulos de seta). Serve à revisão "só pelo quadro". Atualizar o conjunto de flags e a mensagem de uso em `main`.

Pronto quando: teste confirma ordem e que o Material não aparece na saída.

### 66. Painel Material legível

- Novo `excalidraw-app/lousa/markdownSimples.tsx`: títulos `#`–`###`, parágrafos, listas `-` e `1.`, `**negrito**`, `` `código` ``, blocos cercados, tabelas simples, links só `http(s)` (reaproveitar a checagem de `material.ts`). Só elementos React; **nunca** `dangerouslySetInnerHTML`.
- Usar no painel; largura `min(720px, 100vw - 36px)`, altura máxima `75vh`.
- `Esc` com o painel aberto fecha o painel e não sai da apresentação (o handler de `Escape` fica em `Presentation.tsx`, ~linha 1695, em fase de captura).
- Com o foco no painel, setas e espaço rolam o texto em vez de avançar o passo.

Testes vitest: renderização dos blocos; HTML no texto aparece como texto; link `javascript:` não vira link. Pronto quando: testes e conferência no navegador (rolar com a roda, Esc, clicar em link).

### 67. Skill: nova sequência

Reescrever `SKILL.md` mantendo o que funciona (leitura do código real, proibido agrupamento preguiçoso, comando `--strict`, loop de correção, IDs descritivos, regras de proximidade). Atualizar também a `description` do cabeçalho: já não é só "fluxograma/mural".

Sequência obrigatória no `completo`:

0. **Entender:** assunto, objetivo, público, conhecimento prévio, fontes lidas por inteiro. Pergunte só o que mudaria a aula. Previsão de custo em uma linha, sem pedir aprovação (substitui a tabela e a confirmação atuais).
1. **Explicar por completo:** escrever `materiais/<slug>.md` como explicaria numa conversa, sem pensar na lousa. Fatos conferidos, fontes no fim. Esse texto vai ao botão Material: **nenhuma instrução de produção** nele.
2. **Mapear:** `materiais/<slug>.mapa.json` (`itens`, `relacoes`, `checagem`). Reler o `.md` parágrafo a parágrafo: todo ponto importante vira item.
3. **Planejar a lousa:** preencher `regioes`, respondendo: quantas regiões; hierarquia; distribuição; quais conexões; o que precisa de explicação; onde entram exemplos; como o olhar percorre. **Checkpoint único** com o usuário (resumo no chat), dispensado em modo direto.
4. **Gerar:** roteiro uma região por vez, cada peça com `cobre`. Primeiro passo: visão geral do assunto. Depois, uma região por seção.
5. **Validar e corrigir:** `--strict` até zerar; revisão de `references/revisao.md`. Falha volta à etapa 3 ou 4 e é corrigida, não só relatada.
6. **Entregar:** links, contagens, cobertura, o que foi verificado no navegador e o que não foi.

Regras de texto no `completo`:
- Cartão continua com título curto; a explicação vai em subtítulo, `explicacao`, `tabela` ou `nota` encostada na peça.
- Máximo de **um conceito novo** por passo e cerca de 5 peças. Nunca há teto para o total da aula.
- Acima de 8 regiões, dividir em aulas "Parte 1/2", cada uma com seu mapa. Dividir, nunca cortar.
- `palco`: pedido explícito; vale o comportamento atual (âncoras curtas, fala fora do quadro), com o `.md` ainda limpo para o aluno.

Retirar: "fala não entra no JSON", "Lousa não é teleprompter" como regra geral, teto de 5 seções, "encurte o texto (preferível)", o `material_texto` colado no JSON (usar `material_arquivo`). Atualizar também o checklist de autorrevisão atual conforme as regras acima.

Pronto quando: seguindo só a skill, é possível produzir `.md`, mapa, roteiro e aula sem consultar este plano.

### 68. Referências da skill

**`references/guia-pedagogico.md`** (reescrever). Princípios como perguntas que orientam, não como regras rígidas:
- **Bloom:** o verbo do objetivo decide o que é obrigatório. Lembrar/entender: definições, relações, exemplos. Aplicar: passo a passo e caso trabalhado. Analisar: comparação, causas, falhas. Avaliar/criar: critérios, alternativas, consequências.
- **Andaimes:** em cada conceito central, subir conforme o público: uma frase simples → imagem do cotidiano (se ajudar) → exemplo real → como funciona, um termo novo por vez → definição precisa, casos-limite e onde a analogia deixa de valer.
- **Novak:** partir da pergunta focal; toda relação importante vira "conceito — verbo — conceito".
- **Carga cognitiva:** limitar o que é novo **por passo**, não o total; ir do conhecido ao desconhecido.
- **Mayer:** segmentar; sinalizar o foco; texto junto da figura que explica; cortar enfeite. Redundância vale contra repetir uma narração; sem narrador, o quadro precisa conter a explicação.
- Manter: concreto antes do abstrato; confusões comuns no formato "parece X / na prática Y" (as que ocorrem de verdade); revelação por clique com pergunta-gancho; fechamento acionável.
- Aulas técnicas: mostrar **evidência real** (código, payload, nome de tabela, rota), tirada das fontes, nunca inventada.
- Completude, quando pertinente: contexto, definições, finalidade, componentes, funcionamento, relações, etapas e dependências, exemplos, casos de uso, exceções, erros comuns, consequências, aplicações. Não é lista obrigatória; o que for omitido por não se aplicar não precisa de item.

**`references/representacoes.md`** (novo). Escolher pelo comportamento do conteúdo, região a região; uma aula pode usar várias. Para cada linha, incluir um trecho de roteiro testado:

| Se o conteúdo é… | Representação | Peças |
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

Dois testes: sem os textos, a forma ainda sugere o que acontece? Quem não conhece o assunto aprende algo concreto? Não usar a mesma grade de cartões para tudo.

**`references/mapa-conhecimento.md`** (novo): o formato desta página, um exemplo completo curto e como decidir `essencial` (sem o item, o objetivo não é atingido).

**`references/modelo-material.md`** (reescrever): texto corrido para o aluno, com objetivo, contexto, desenvolvimento por tema, exemplos, erros comuns, síntese e fontes. Sem "padrão de mural", "âncora", "acento de cor".

**`references/guia-visual.md`**: manter; acrescentar `explicacao` e as peças novas e a hierarquia de leitura (título de região → conceito → explicação → evidência).

**`references/revisao.md`** (novo), com correção obrigatória de cada falha:
- *Pedagógica:* correto e coerente com as fontes; fundamentais presentes; relações claras e explicadas; sem lacuna; ordem facilita; exemplos ensinam.
- *Completude:* cobertura 100% dos essenciais; reler o `.md` procurando o que ficou fora do mapa; nenhum conceito sem contexto; nenhuma relação sem explicação; um `cobre` que só cita o nome não conta como coberto.
- *Só pelo quadro:* rodar `--texto` e responder cada pergunta de `checagem` usando apenas essa saída. Se houver subagente disponível, entregar a ele só a saída e as perguntas. Resposta incompleta = falha.
- *Visual, no app:* abrir `http://localhost:3737/?aula=<slug>.excalidraw` (subir com `run.bat` se preciso); capturar cada passo e o quadro inteiro (tecla `F`); conferir organização, sobreposição, legibilidade, destino das setas, distribuição e excesso de carga; comparar com o `regioes` planejado; corrigir e repetir até passar. Sem navegador disponível, declarar na entrega que não foi verificado.

Atualizar `docs/roteiro.md` (`padrao`, `mapa`, `material_arquivo`, `cobre`, peças novas, avisos novos, `--texto`; ajustar as regras de texto curto para dizer que valem para `palco`).

Pronto quando: todo trecho de roteiro das referências gera sem erro.

### 69. Aula piloto

Refazer o assunto de `hcescritorio-suprimentos` **seguindo só a skill**, com slug novo `suprimentos-completo` (arquivos novos; o original fica intacto). Exige o código do HC Escritório; sem acesso, peça o caminho ao usuário ou combine outro assunto. Não substitua por conhecimento presumido.

Entregar comparação antes/depois: caracteres visíveis, regiões, passos, representações usadas, cobertura, capturas do quadro inteiro e de 3 passos, respostas da revisão "só pelo quadro".

Pronto quando: `--strict` com 0 avisos, revisão completa feita e **o usuário aprovou**. Problemas de método encontrados aqui voltam para as tarefas 58 a 68.

---

## Ordem

58 → 59 → 60 → 61 → 62 → 63 → 64 → 65 → 66 → 67 → 68 → 69.

66 independe de 58–65 e pode ser antecipada. 67 e 68 só depois de o gerador aceitar tudo o que elas descrevem.

## Pronto, no total

- Verificações das quatro linhas de comando passando.
- Os 7 roteiros existentes geram igual a antes.
- Skill, `docs/roteiro.md` e gerador dizem a mesma coisa.
- Aula piloto aprovada pelo usuário.
- Relatório final com o que foi feito, o que não foi verificado e as decisões tomadas fora do plano.

## Fora do escopo

Refazer aulas antigas; layout automático por grafo; exportar para PNG por script; progresso do aluno, quizzes e revisão espaçada; mudanças em `packages/`; novas dependências.
