# Diagnóstico: skill `criar-aula-lousa`

Data: 2026-12-07. Nada na skill, no gerador ou no app foi alterado para produzir este documento.

## 1. Por que a explicação sai completa e a lousa sai rasa

Medição na aula `hcescritorio-suprimentos`: o Material (`.md`) tem 12,8 mil caracteres; o quadro gerado tem 2,5 mil, **cerca de 20%**. A perda é consequência do desenho atual, não de descuido do agente:

1. **A skill manda descartar.** "Fala = não entra no JSON"; âncoras de 1 a 4 palavras; título de cartão com até 18 caracteres; rótulo de seta com 1 a 2 palavras; tese com até 40; no máximo 4 a 5 peças por passo; teto de 5 seções.
2. **A premissa é "há um apresentador".** O "porquê" fica na fala. Quem estuda a lousa sozinho não ouve ninguém. O princípio da redundância de Mayer vale para texto que repete uma **narração**; sem narração, o texto explicativo junto da figura é o que ensina.
3. **O gerador pune texto longo.** `texto` (`gerar_aula.py:965`), `nota` (`:1157`) e `tabela` (`:1209`) não quebram linha sozinhos. Célula de tabela tem altura fixa de 38 px. O validador não confere estouro da peça `texto`. O conselho para `texto-estoura` é "encurte o texto (preferível)".
4. **Nada confere perda.** Não há lista do que precisa aparecer no quadro. `--strict` só olha geometria.
5. **O teto força agrupamento.** No Material de suprimentos, os passos 3 e 5 juntam três assuntos cada um, apesar de a skill pedir um conceito por passo.
6. **A verificação visual é opcional.**

**Problema no que foi feito hoje:** `material_texto` recebe o `.md` inteiro, que tem direção de cena ("Padrão de mural", "Acento de cor", "Âncora no quadro") e markdown cru. Quem abre o botão Material lê instruções de produção. A tarefa 2 corrige.

## 2. As referências

**claude-teacher-plugin** (licença MIT). A skill `excalidraw` dele é quase toda a mesma da referência 2 (filosofia, testes, biblioteca de padrões, três níveis de zoom). A pedagogia própria está em `explain`, `compare` e no estilo `tutor`.

Aproveitar:
- Escada de 5 níveis (uma frase → analogia → exemplo real → mecanismo → versão precisa, com casos-limite e onde a analogia quebra) como andaime de cada conceito central.
- Confusões comuns no formato "crença errada → o que é verdade".
- Profundidade avaliada antes de desenhar; na dúvida, aprofundar.
- Conferir fatos e guardar as fontes; explicação escrita ao lado do diagrama.

Não aproveitar: progresso do aluno, quizzes, hooks, "uma ideia e espere a resposta" (é tutoria em conversa).

**excalidraw-diagram-skill** (sem arquivo de licença: reescrever as ideias, não copiar texto nem código).

Aproveitar:
- "O diagrama argumenta": o padrão visual espelha o comportamento do conceito.
- Artefatos de evidência (código real, payload, nomes reais) em aulas técnicas.
- Visão geral → regiões → detalhe.
- Construir seção por seção.
- Ciclo obrigatório renderizar → olhar → corrigir → repetir, comparando com o planejado e não só caçando defeitos.

Não aproveitar:
- JSON do Excalidraw escrito à mão: quebra o contrato roteiro → `gerar_aula.py` (molduras, passos, animação, `customData`).
- O renderizador Playwright que importa o Excalidraw público de um CDN: não conhece as customizações da Lousa. Renderizar no próprio app.
- Paleta clara, `roughness: 0`, fonte monoespaçada, "menos de 30% em caixas": conflitam com a identidade da Lousa.

## 3. O que a skill atual já faz bem e deve ficar

- Separar pedagogia (`.md`) de composição (JSON).
- Ler o código real quando a documentação não basta; proibir agrupamento preguiçoso.
- Objetivo verificável, concreto antes do abstrato, pelo menos um contraste, analogia com fronteira.
- Roteiro declarativo, gerador determinístico, `--strict` com loop de correção.
- Mural compacto, `ao_lado_de`, `leque`, revelação por clique, guia de cor.

## 4. Lacunas

| Lacuna | Hoje |
|---|---|
| Mapa de conhecimento antes do plano | não existe |
| Escolha da representação pelo conteúdo | 3 padrões de mural, todos de disposição |
| Texto explicativo no quadro | evitado pela skill e mal suportado pelo gerador |
| Rastreio de cobertura | não existe |
| Revisão pedagógica depois de gerar | só antes, sobre o `.md` |
| Revisão visual com correção | opcional |

Representações com as peças atuais:

| Representação | Situação |
|---|---|
| Fluxograma, arquitetura | atende (`cartao`, `seta`, `grupo`) |
| Comparativo | parcial: `tabela` sem células de várias linhas |
| Mapa conceitual | parcial: rótulos curtos, setas só na mesma seção |
| Mapa mental, hierarquia | parcial: `leque` de um nível, até 8 itens |
| Linha do tempo, ciclo de vida | parcial: montagem manual |
| Decisão | falta losango |
| Sequência entre participantes | falta raia/linha de vida |

## 5. Arquitetura proposta

Incorporar as ideias na própria skill, **sem dependência externa**: as duas referências geram outro formato, e chamar três skills duplicaria instruções conflitantes.

```
criar-aula-lousa/
  SKILL.md                    coordena as etapas
  references/
    mapa-conhecimento.md      novo: modelo do inventário e das relações
    guia-pedagogico.md        revisado: andaimes, Bloom, Novak, carga cognitiva, Mayer
    representacoes.md         novo: conteúdo → representação → peças
    modelo-material.md        revisado: separa texto do aluno e direção de cena
    guia-visual.md            mantido
    revisao.md                novo: checklists pedagógico, visual e de completude
```

Nova sequência:

1. **Entender:** assunto, objetivo (verbo de Bloom), público, conhecimento prévio, fontes lidas.
2. **Explicar por completo:** escrever a explicação como em uma conversa, sem pensar na lousa. É o texto do botão Material.
3. **Mapear:** inventário em `materiais/<slug>.mapa.json`, cada item com id, tipo (conceito, mecanismo, exemplo, exceção, erro comum, consequência), essencial ou complementar, e relações "conceito — verbo — conceito".
4. **Planejar a lousa:** regiões, representação por região, onde entra cada id, ordem de leitura.
5. **Gerar:** roteiro seção por seção; cada peça declara `cobre: ["k3"]`.
6. **Validar e corrigir:** cobertura → geometria → visual no app → leitura "só pelo quadro" (responder as perguntas do objetivo sem o `.md`). Qualquer falha volta para a etapa 4 ou 5.

Checkpoint com o usuário: um só, depois da etapa 4 (dispensável em modo direto).

Como os princípios orientam sem virar regra rígida:
- **Bloom:** o verbo do objetivo decide o que é obrigatório ("diagnosticar" pede erros e casos; "listar" não).
- **Andaimes:** ordem visão geral → exemplo → mecanismo → casos-limite.
- **Novak:** pergunta focal e toda relação importante com verbo de ligação.
- **Carga cognitiva:** limita o que é **novo por passo**, nunca o total da aula. Assunto grande vira mais regiões ou partes.
- **Mayer:** segmentar, sinalizar o foco, texto encostado na figura, cortar enfeite.

Como evitar perda de conteúdo: o inventário é o contrato. Item essencial sem peça que o cubra reprova a geração. Resumir um item é permitido; sumir com ele não. O `cobre` prova presença, não qualidade, por isso existe a leitura "só pelo quadro".

## 6. Plano de implementação

| # | Tarefa | Pronto quando |
|---|---|---|
| 1 | Gerador: quebra automática em `texto`, `nota` e `tabela` (altura de linha variável); peça `explicacao` (título + parágrafo); validador cobre estouro delas | parágrafo de 300 caracteres gera com 0 avisos; testes passam; aulas atuais continuam gerando |
| 2 | Material: texto limpo para o aluno, direção de cena em arquivo separado; painel formata títulos e listas | botão Material não mostra instrução de produção |
| 3 | Skill: mapa de conhecimento, nova sequência, guia pedagógico revisado, retirar tetos de texto e de seções | skill descreve as 6 etapas e o modelo do mapa |
| 4 | `representacoes.md` usando as peças que já existem | cada tipo tem exemplo de roteiro que passa no `--strict` |
| 5 | Cobertura: campo `cobre` e opção `--mapa` no gerador | item essencial ausente faz `--strict` falhar; teste |
| 6 | `revisao.md`: revisão visual obrigatória no app, com correção e repetição | skill exige capturas por região e do quadro inteiro |
| 7 | Piloto: refazer suprimentos em arquivo novo, comparar com o atual | comparação lado a lado aprovada por você |
| 8 | Peças novas (decisão, linha do tempo, sequência), só as que o piloto pedir | teste e exemplo por peça |

Ordem: 1 primeiro, porque sem ela a skill pede texto que o gerador não desenha. 3 a 6 dependem dela. 8 fica por último.

Riscos: quadro mais denso fica ilegível no "quadro inteiro" (mitigar com visão geral curta e detalhe por passo); mais etapas custam mais tokens; o piloto (7) é o ponto para ajustar antes de seguir.

## 7. Decisão pendente

Qual deve ser o padrão das aulas novas?
- **Completa (recomendado):** o quadro se explica sozinho; modo "palco" (enxuto, como hoje) disponível a pedido.
- **Palco:** o quadro continua enxuto e a profundidade fica no botão Material.
