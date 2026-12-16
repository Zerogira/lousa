# Guia Pedagógico (Etapa 1 e Revisão)

Estes princípios funcionam como **perguntas que orientam** o desenho da aula — nunca como formulário burocrático.

## 1. Bloom: o objetivo decide o que é obrigatório
O verbo do objetivo dita o nível de profundidade que o quadro precisa atingir:
- **Lembrar / Entender:** definições claras, relações entre partes e exemplos concretos.
- **Aplicar:** passo a passo executável e pelo menos um caso trabalhado de ponta a ponta.
- **Analisar:** comparação lado a lado, relações de causa/efeito e falhas comuns.
- **Avaliar / Criar:** critérios de decisão, alternativas/trade-offs e consequências de cada escolha.

## 2. Andaimes (subir o conceito em camadas)
Para cada conceito central, avance conforme o conhecimento prévio do público:
1. Uma frase simples com a ideia central.
2. Imagem do cotidiano *(somente quando o conceito for abstrato e ajudar; diga em 1 linha onde a analogia deixa de valer)*.
3. Exemplo real concreto (do código, sistema ou situação do usuário).
4. Como funciona por dentro, introduzindo **um termo novo por vez**.
5. Definição precisa e casos-limite / exceções.

## 3. Novak e Carga Cognitiva
- Parta da **pergunta focal** da aula: toda relação importante deve ficar explícita no formato *"conceito — verbo — conceito"*.
- Limite o que é **novo por passo** (~1 conceito novo, ~5 peças), nunca o tamanho total da aula. Assunto grande vira mais regiões ou partes.
- Vá sempre do conhecido ao desconhecido.

## 4. Mayer no modo `completo` (sem narrador)
- **Segmentar** por passos focados; **sinalizar** o foco com cor; **manter a frase explicativa encostada na figura**; **cortar enfeite**.
- O quadro ensina a **estrutura** (relações com verbo, decisões, travas); a explicação longa fica no **📖 Material**. Parágrafo no quadro compete com o desenho.

## 5. Regras práticas de clareza
- **O que é cada coisa antes de interagir (obrigatório):** antes de ligar peças com setas, comparar fluxos ou mostrar armadilhas, apresente brevemente **o que é e para que serve** cada sistema, tabela, módulo ou sigla central — nunca assuma que quem assiste já conhece aqueles nomes (ex.: antes de dizer que `DBACP.PAPEL` é uma armadilha, explique o que é o schema `DBACP` e o que essa tabela realmente representa).
- **Concreto antes do abstrato:** abra toda seção com dor real, cenário ou exemplo antes da definição formal.
- **Confusões comuns:** inclua contrastes verdadeiros (*"Parece X / Na prática Y"*) onde o erro realmente acontece.
- **Revelação com propósito:** use `revelar: "clique"` ou `clique_expande` para perguntas-gancho (mostrar o problema/pergunta primeiro; revelar causa ou resposta no clique seguinte).
- **Evidência real em aulas técnicas:** mostre trechos reais de código, payloads, nomes de tabelas, views ou rotas tirados das fontes — nunca inventados.
- **Fechamento acionável (sem duplicar com o Encerramento):** toda conclusão final deve usar o componente `conclusao` (banner retangular com título `"Conclusão"` e faixa lateral embutida, nunca círculo oval `tese`) trazendo a regra de bolso prática; o `encerramento` da apresentação não deve repetir a mesma frase — use-o apenas como fechamento leve (ex.: `"Fim da aula"` + convite ao botão Material).

## 6. Completude (quando pertinente ao assunto)
Considere cobrir, conforme o tema pedir: contexto, definições, finalidade, componentes, funcionamento, relações, etapas e dependências, exemplos, casos de uso, exceções, erros comuns, consequências e aplicações. O que não se aplicar ao assunto não precisa entrar.
