# Guia Pedagógico para a Etapa 1 (Material da Aula)

Leia este guia antes de escrever `materiais/<slug>.md`. O objetivo é garantir que a aula **ensine bem** antes mesmo de pensar em coordenadas.

## Diretrizes Pedagógicas

1. **Concreto antes do abstrato (Problema → Exemplo → Conceito):**
   - Não abra uma seção com definição de dicionário (*"X é um padrão que..."*).
   - Comece com um cenário real, uma dor prática ou um exemplo concreto; dê o nome técnico e a regra geral só depois.

2. **Lousa não é teleprompter (Dual Coding / Princípio da Redundância):**
   - O quadro segura a **estrutura visual e as relações** (âncoras curtas de 1–4 palavras, setas, grupos).
   - O **roteiro de fala** no `.md` segura a narrativa e o "porquê".
   - Nunca copie frases inteiras da fala para dentro de cartões ou pills — isso divide a atenção do aluno e estoura as caixas na Etapa 2.

3. **Um conceito novo por passo (Carga Cognitiva):**
   - Se um passo exige explicar duas ideias novas ao mesmo tempo, divida em dois passos curtos.

4. **Contraste de armadilhas (pelo menos 1 por aula):**
   - Inclua pelo menos um bloco desmontando o modelo mental errado mais comum (*"Parece que é X / Na prática é Y"*), usando `tabela` ou `nota` (`aviso: true`).
   - Não force armadilhas artificiais em toda seção: use onde o erro realmente acontece.

5. **Revelação com propósito (`revelar: "clique"` / `clique_expande`):**
   - Use o clique para criar **micro-pausas cognitivas**: mostre primeiro o cenário ou uma pergunta-gancho (*"O que acontece se X falhar?"*) e revele a causa, trava ou solução no clique seguinte.
   - Dose: 2–4 passos com clique numa aula Média. Clique em todo passo vira burocracia; nenhum clique vira leitura passiva.
   - `clique_expande` serve para abrir um detalhe opcional; não esconda nele algo essencial ao objetivo.

6. **Analogia com fronteira explícita *(condicional)*:**
   - Use analogia **somente** quando o conceito for abstrato e precisar de ponte intuitiva — não force metáfora em fluxos já concretos.
   - Sempre que usar uma analogia, diga em 1 linha na fala **onde ela vale e onde deixa de valer**.

7. **Fechamento acionável (regra de bolso):**
   - Toda `tese` final deve ser uma heurística prática ou critério de decisão memorável (*"Regra na API, tela só bipa"*, *"Use X quando Y; evite quando Z"*), nunca um resumo genérico (*"Vimos que X é importante"*).
