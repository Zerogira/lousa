# Revisão Obrigatória (Etapa 5)

Toda falha encontrada em qualquer dos 4 eixos abaixo **volta para a Etapa 3 ou 4 e é corrigida** antes de entregar — nunca apenas relatada.

## 1. Revisão Pedagógica
- Os fatos, nomes de arquivos, rotas, tabelas e números batem 100% com as fontes reais?
- **Passo 1 cumprido:** cada sistema, tabela, módulo ou sigla central foi explicado (*o que é e para que serve*) **antes** de aparecer em fluxos, setas ou comparações?
- Os conceitos fundamentais da pergunta focal estão presentes e bem motivados (concreto antes do abstrato)?
- As relações importantes têm verbo claro e explicação do "porquê"?
- Há lacunas lógicas ou saltos de um termo novo para outro sem degrau?
- A ordem das seções/passos facilita a compreensão e os exemplos ensinam de verdade?

## 2. Revisão de Completude
- O `--strict` confirma **100% dos itens e relações `essencial` cobertos** (`cobertura: E/E essenciais`)?
- Releia `materiais/<slug>.md` procurando qualquer ponto crítico que tenha ficado de fora do `.mapa.json`.
- Nenhum conceito aparece sem contexto nem relação sem explicação.
- **Regra anti-fachada:** um `cobre` só conta se a figura mostra o item (nó, seta com verbo, desvio ou evidência). Nome solto, sem ligação com nada, não conta.
- Todo item `complementar` fora do quadro precisa estar explicado no `.md`.

## 3. Revisão "Só pelo Quadro" (`--texto`)
1. Rode o extrator de texto visível (ele imprime só o que está desenhado no quadro, sem o Material):
   ```powershell
   $env:PYTHONIOENCODING = "utf-8"; python scripts/lousa/gerar_aula.py exemplos/<slug>.roteiro.json aulas/<slug>.excalidraw --texto
   ```
2. Responda **cada pergunta de `checagem` do `.mapa.json`** usando **exclusivamente** a saída do `--texto` (se houver subagente disponível, passe a ele apenas essa saída e as perguntas).
3. As perguntas de `checagem` cobrem o que é `essencial`. Se uma resposta falhar, ajuste primeiro a **figura** (nó, seta, rótulo) e só depois a frase do passo — não resolva com parágrafo.

## 4. Revisão Visual no App
1. Suba o app (`run.bat` ou Vite local na porta padrão `3737`: `http://localhost:3737/?aula=<slug>.excalidraw`).
2. Capture screenshots de cada passo e do **quadro inteiro** (tecla `F`).
3. Confira em cada imagem:
   - Uma figura central por seção, legível de relance no quadro inteiro, sem virar coluna estreita de blocos;
   - Zero sobreposição, zero corte de texto, zero erro de destino de setas;
   - Legibilidade e ausência de excesso de carga visual no passo;
   - Fidelidade ao plano de `regioes` no `.mapa.json` (não só caçar defeitos).
4. Se não houver navegador disponível no ambiente, declare explicitamente na entrega final que a revisão visual no app não foi executada.
