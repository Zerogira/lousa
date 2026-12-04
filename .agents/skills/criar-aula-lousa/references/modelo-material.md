# Modelo de Material da Aula (`materiais/<slug>.md`)

Use esta estrutura na Etapa 1 do skill `criar-aula-lousa`, aplicando as regras de [guia-pedagogico.md](./guia-pedagogico.md). Mantenha o texto enxuto e direto — sem JSON nem coordenadas. Campos marcados com *(opcional)* só entram quando agregam clareza.

```markdown
# <Título da Aula>

- **Slug:** `<slug-em-minusculas>` (o mesmo de `exemplos/<slug>.roteiro.json` e `aulas/<slug>.excalidraw`)
- **Objetivo:** <o que quem assiste consegue explicar ou decidir ao final — verificável, com verbo de ação>
- **Público:** <ex.: devs, equipe hospitalar, iniciantes>
- **Porte estimado:** <Curta / Média / Completa> (~<N> seções, ~<M> passos)
- **Fontes usadas:** <arquivos, notas ou links consultados>

---

## Seção 1 — <Nome do capítulo>
- **Padrão de mural:** `espinha + alas` | `leque de pills` | `faixas com grupo compartilhado`
- **Acento de cor:** `verde` | `azul` | `amarelo`
- **Cenário / dor de abertura:** <situação concreta que motiva a seção antes de qualquer definição formal>

### Passo 1 — <Nome curto do passo>
- **Ideia central:** <1 frase objetiva — apenas 1 conceito novo>
- **Âncora no quadro + direção visual:** <rótulos curtos que aparecem nas peças (sem frases da fala) + composição, ex.: `front → api ↓ db` em `grupo` tracejado + `nota` menta com princípio>
- **Peça de destaque:** <qual cartão leva cor + hachura neste passo (1 só); os demais ficam neutros. Marca conhecida? anote o logo, ex.: `logo: gemini.svg`>
- **Fala / explicação:**
  <2 a 4 linhas explicando o "porquê" como o apresentador falaria. Não repetir o texto literal dos cartões.>

### Passo 2 — <Nome curto do passo> *(ala lateral: `ao_lado_de: api`, lado `direita`)*
- **Ideia central:** <1 frase objetiva>
- **Pergunta-gancho *(obrigatória quando o passo usa `revelar: "clique"`)*:** <ex.: "O que impede alguém de subir um .exe renomeado para .pdf?"> — vai num cartão/nota visível antes do clique; a resposta entra no clique.
- **Âncora no quadro + direção visual:** <ex.: janela `codigo` (`storage.py`) + `nota` amarela `aviso: true` + seta curva saindo de `api`>
- **Armadilha / contraste *(pelo menos 1 na aula)*:** <ex.: "Parece: validar extensão do arquivo / Na prática: validar magic bytes do conteúdo">
- **Fala / explicação:**
  <2 a 4 linhas. Se usar analogia para conceito abstrato, incluir em 1 linha onde ela vale e onde quebra.>

---

## Seção 2 — <Nome do capítulo>
- **Padrão de mural:** `leque de pills`
- **Acento de cor:** `azul`

### Passo 3 — <Nome curto do passo>
- **Ideia central:** <1 frase objetiva>
- **Âncora no quadro + direção visual:** <ex.: cartão hub + `leque` de 5 pills (`revelar: "clique"`)>
- **Fala / explicação:**
  <2 a 4 linhas.>

---

## Fechamento / Síntese
- **Regra de bolso (`tese` com `pulso: true`, ≤ ~40 caracteres):** <critério prático ou frase acionável, ex.: "Use X quando Y; evite quando Z">
- **Checagem do objetivo *(opcional)*:** <1 pergunta que quem assistiu deve saber responder, ex.: "Onde mora a regra: na tela ou na API?">
- **Links para o botão Material *(opcional)*:**
  - <Título> — <URL https://...>
```
