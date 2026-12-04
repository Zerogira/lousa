# HC Escritório: Suprimentos, Auditoria Presencial e Inventário

- **Objetivo:** Dominar a arquitetura, os cálculos e as validações dos 3 menus de Suprimentos do HC Escritório: **Gestão de Estoques** (suas 8 abas e regras contábeis/operacionais), **Formulário de Auditoria** (`cd_menu 82`, auditoria presencial em 8 etapas) e **Inventário de Estoque** (`/inventario`).
- **Público:** Desenvolvedores, analistas de TI e gestores de Suprimentos/Almoxarifado do HCFMB.
- **Porte estimado:** Completa (4 seções, 13 passos)
- **Fontes usadas:** `hcescritorio/docs/modules/gestao_estoque.md`, `GestaoEstoquePage.tsx`, `VisaoGeralTab.tsx`, `EstoqueConsumoTab.tsx`, `MovimentacoesTab.tsx`, `CurvaAbcTab.tsx`, `AuditoriaTab.tsx`, `SolicitacoesTab.tsx`, `RastreioLotesTab.tsx`, `FormularioDeAuditoriaPage.tsx`, `AbaFormulario.tsx`, `AbaGestao.tsx`, `ModalPendencias.tsx`, `ModalNovoFormulario.tsx`, `InventarioPage.tsx`, `InventarioAoVivoTab.tsx`, `InventarioItensTab.tsx`.

---

## Seção 1 — Gestão de Estoques (`menu 52`): Proposta, Filtros e Travas
- **Padrão de mural:** `espinha + alas`
- **Acento de cor:** `verde`
- **Cenário / dor de abertura:** O SoulMV acumula `58 milhões` de movimentos em `ITMVTO_ESTOQUE` e até `80%` dos vínculos em `EST_PRO` com saldo zerado. Sem filtros e travas rígidas, qualquer consulta trava o banco, mistura estoques primários (`45d`) com satélites (`10d`) e expõe dados entre gestores.

### Passo 1 — Proposta e Governança dos Filtros Globais
- **Ideia central:** A Gestão de Estoques é a central analítica dos almoxarifados e não dispara nenhuma consulta até o usuário escolher um estoque permitido na barra global.
- **Âncora no quadro + direção visual:** Cartão `Filtros Globais` → `leque` de 3 pills (`Comitê (8 primários)`, `Sem zerados`, `Competência`) + `nota` menta com as metas (`Primário D: 45d` | `Satélite S: 10d`).
- **Fala / explicação:**
  A barra global orquestra todas as abas. O grupo *Comitê* (`115, 116, 144, 117, 142, 138, 131, 132`) evita misturar almoxarifados centrais (meta de 45 dias) com subestoques (10 dias). Já o filtro `Saldos Zerados` vem desligado por padrão para esconder os ~80% de produtos inativos da `DBAMV.EST_PRO` e mostrar apenas o patrimônio físico real.

### Passo 2 — Travas de Acesso e Modo Retroativo *(ala lateral: `ao_lado_de: filtros-hub`, lado `direita`)*
- **Ideia central:** O backend valida acesso por estoque (`403`) e o modo *"Voltando no Tempo"* separa fotografia fechada (`C_CONEST`) de indicadores ao vivo.
- **Pergunta-gancho *(para `revelar: "clique"`)*:** *"O que acontece se um gestor pedir o consolidado geral ou selecionar um mês fechado no passado?"*
- **Âncora no quadro + direção visual:** `tabela` de 3 linhas (`Regra` | `O que valida`) com `revelar: "clique"`:
  - `Acesso (435/445)` → `API 403 fora da lista; trava último admin`
  - `Grupo Comitê` → `Oculto sem os 8 estoques liberados`
  - `Mês retroativo` → `Lê C_CONEST; oculta cards só atuais`
- **Fala / explicação:**
  A segurança não é só visual: `exigir_acesso_estoque` no FastAPI barra com `403` qualquer `cd_estoque` não liberado em `HCESCRITORIO_ESTOQUE_ACESSO`, e o papel `445` nunca deixa remover o último acesso total. Ao trocar para um mês passado, o sistema nunca mistura passado e presente: lê o fechamento oficial `DBAMV.C_CONEST` e bloqueia 6 cards de governança que só existem no tempo real.

---

## Seção 2 — As 8 Abas da Gestão de Estoques na Prática
- **Padrão de mural:** `faixas com grupo compartilhado` + `espinha + alas`
- **Acento de cor:** `azul`
- **Cenário / dor de abertura:** Cada uma das 8 abas dinâmicas (`HCESCRITORIO_SUB_MENU`) resolve uma pergunta diferente — do saldo executivo do dia até a reconciliação contábil no centavo ou o mapa de um lote suspeito.

### Passo 3 — Visão Geral, Consumo ($CMD$) e Curva ABC
- **Ideia central:** As abas analíticas transformam saldo e saída em dias de cobertura, simulação de saldo saudável e estratificação de Pareto (80/20).
- **Âncora no quadro + direção visual:** 3 cartões ligados em sequência:
  1. `Visão Geral` (`KPIs + Saldo Saudável` simulação 45–60d)
  2. `Consumo` (`CMD = soma/N×30` · `Cobertura = Saldo/CMD` · 5 diagnósticos)
  3. `Curva ABC` (`Pareto 80/20` · R\$ saldo, R\$ consumo ou volume UN)
- **Fala / explicação:**
  A *Visão Geral* reúne KPIs, o grid 4×2 de governança e a simulação *Saldo Saudável* (quanto custaria manter todo item entre 45 e 60 dias). Na aba *Consumo*, o backend calcula o Consumo Médio Diário (`CMD`) na janela de 3/6/12 meses, os *Dias de Cobertura* e aponta 5 diagnósticos (como risco de ruptura ou estoque acumulando). Já a *Curva ABC* aplica Pareto (80/20) sobre consumíveis, evitando que bens permanentes `'N'/'P'` distorçam a curva.

### Passo 4 — Movimentações (`58M+`) e Histórico (`Git Diff` + 23 Naturezas) *(ala lateral: `ao_lado_de: aba-consumo`, lado `abaixo`)*
- **Ideia central:** *Movimentações* audita lançamentos unitários (`View B`) com corte obrigatório de período, enquanto *Histórico* reconcilia fechamentos com 100% das 23 naturezas do SoulMV.
- **Âncora no quadro + direção visual:** 2 cartões dentro de `grupo` (`Rastreio & Contabilidade`) + `nota` amarela `aviso: true` (`58M linhas: período obrigatório`):
  - `Movimentações` (`P, S, T, X, M, E, C, D` na menor unidade `vl_fator = 1`)
  - `Histórico` (`Estoque Git Diff` Waterfall 7 degraus + `Balancete 23 naturezas`)
- **Fala / explicação:**
  Como `ITMVTO_ESTOQUE` passa de 58 milhões de linhas, a aba *Movimentações* obriga período + estoque e traduz códigos do MV (`P` paciente, `S` setor, `T` transferência, `C/D` devoluções). Já a aba *Histórico* traz o *Estoque Git Diff* (Waterfall de 7 degraus mostrando o que Aumentou, entrou Novo, Reduziu ou Zerou entre dois meses) e o *Balancete* com as 23 naturezas contábeis fechando `Saldo Atual = Anterior + Entradas - Saídas`.

### Passo 5 — Auditoria (5 Radares), Solicitações e Rastreio de Lotes
- **Ideia central:** As abas finais cruzam riscos financeiros/contratuais, carga horária de pedidos e o grafo completo de circulação de cada lote.
- **Âncora no quadro + direção visual:** 3 cartões (`Auditoria (5 sub)`, `Solicitações`, `Rastreio Lotes`) + `nota` azul (`Clique no item abre ProdutoDrawer360`):
  - `Auditoria`: *Dinheiro Parado*, *Radar Inventário*, *Anomalias Custo*, *Validade*, *Atas & RP* (SGMA)
  - `Solicitações`: *Recebimento vs Expedição* + *Heatmap de horários*
  - `Rastreio Lotes`: *Grafo visual* (NF → setor/paciente/baixa; oculta internas por padrão)
- **Fala / explicação:**
  A aba *Auditoria* concentra 5 radares: dinheiro parado (`<90d` a `>2 anos`), conformidade de inventário, anomalias de custo (`-50%` a `>+300%`), validade de lotes e *Atas & RP* (que cruza atas vencendo com processos `SGMA` para evitar falso pânico). *Solicitações* mede SLA e horários de pico de pedidos. E *Rastreio de Lotes* desenha o grafo do lote no hospital, acessível direto de qualquer produto pelo `ProdutoDrawer360`.

---

## Seção 3 — Formulário de Auditoria (`menu 82`): Inspeção Presencial
- **Padrão de mural:** `espinha + alas`
- **Acento de cor:** `amarelo`
- **Cenário / dor de abertura:** Números no sistema não garantem que o almoxarifado físico tenha alvará em dia, geladeira controlada, PEPS respeitado ou saldo real na prateleira. É para auditar a realidade presencial que existe o menu **Formulário de Auditoria** (`cd_menu 82`).

### Passo 6 — Armadilha de Navegação *(contraste explícito)*
- **Ideia central:** No portal existem duas telas com "Auditoria" no nome e propósitos opostos: o menu `54` audita prontuário clínico; o menu `82` (`formulario_de_auditoria`) é a inspeção presencial de Suprimentos.
- **Armadilha / contraste:**
  - *Parece:* Todo menu chamado "Auditoria" é de estoque ou prontuário.
  - *Na prática:* Menu `54` = **Prontuário clínico** | Aba `52` = **Risco analítico de estoque** | Menu `82` = **Formulário presencial de Suprimentos**.
- **Âncora no quadro + direção visual:** `tabela` comparativa (3 linhas: `Menu 54`, `Aba Menu 52`, `Menu 82`) + `nota` amarela `aviso: true`.
- **Fala / explicação:**
  Vale separar os três lugares no portal: o menu `54` (`Auditoria`) é clínico; a aba *Auditoria* dentro do menu `52` é analítica; e o menu `82` (`Formulário de Auditoria`) é o checklist presencial que os auditores levam para o almoxarifado no Ciclo Anual do HCFMB.

### Passo 7 — Ciclo de Gestão e as 8 Etapas do Formulário
- **Ideia central:** A aba *Gestão de Formulários* agenda a visita com múltiplos auditores (`DBASGU`), e o auditor preenche 8 etapas sequenciais da estrutura física até 10 produtos na prateleira.
- **Âncora no quadro + direção visual:** Cartão hub `Formulário (8 etapas)` → `leque` de 4 blocos agrupados (`1–2 Dados & Avaliação`, `3–5 Estrutura & Armazém`, `4–6–7 Gestor & PEPS`, `8 Inspeção 10 Produtos`).
- **Fala / explicação:**
  Na aba *Gestão*, cria-se o agendamento vinculando estoque e auditores (`AGENDADO → LIBERADO → EM_ANDAMENTO → CONCLUIDO`). Ao abrir o formulário, o auditor percorre 8 abas: Dados Gerais, Avaliação Inicial (alvará, licença, manuais), Estrutura Física (iluminação, temperatura, lixo), Questionário ao Gestor I e II (extintores, pragas, geladeira, PEPS e controlados), Recepção/Armazenamento, Gerenciamento e a Inspeção Física de 10 Produtos.

### Passo 8 — O que `verificarPendenciasAuditoria` Valida *(ala lateral: `ao_lado_de: form-hub`, lado `direita`)*
- **Ideia central:** É possível salvar rascunho livremente, mas o envio final bloqueia pendências condicionais e impede código MV duplicado nos 10 produtos.
- **Pergunta-gancho *(para `revelar: "clique"`)*:** *"Se o estoque não tiver geladeira nem controlados, o formulário exige esses campos mesmo assim?"*
- **Âncora no quadro + direção visual:** `tabela` de validações (`Gatilho / Etapa` | `Regra exigida`) com `revelar: "clique"`:
  - `Alvará / Extintor = SIM` → `Exige validade`
  - `Geladeira = SIM` → `Exige controle + °C na visita`
  - `Controlados = SIM` → `Libera e exige +6 perguntas`
  - `Etapa 8 (10 itens)` → `Qtd física + proíbe MV duplicado`
- **Fala / explicação:**
  O `ModalPendencias` agrupa tudo que falta por aba com botão para pular direto à etapa. Regras condicionais evitam preenchimento inútil: só pede validade se houver alvará/extintor, só pede temperatura se houver geladeira e só abre as 6 perguntas especiais (área restrita, livros, órgão competente) se houver controlados. Na Etapa 8, exige os 10 produtos com quantidade física e trava códigos MV repetidos.

---

## Seção 4 — Inventário de Estoque (`/inventario`) e Síntese
- **Padrão de mural:** `espinha + alas`
- **Acento de cor:** `azul`
- **Cenário / dor de abertura:** Durante a contagem física no SoulMV, o gestor precisa acompanhar o avanço em tempo real, cobrar a equipe e detectar na hora se a consolidação multiplicou alguma quantidade antes de fechar o inventário.

### Passo 9 — Fluxo Ao Vivo (30s) e as 3 Abas (`/inventario`)
- **Ideia central:** O módulo herda o controle de acesso por estoque (`435/445`) e atualiza automaticamente a cada 30s o *Resumo* (donut), a *Equipe* e as *Divergências* (14 filtros).
- **Âncora no quadro + direção visual:** 3 cartões em linha (`Acesso + Contagem` → `Ao Vivo (30s)` → `Resumo · Equipe · Divergências`) + `nota` azul (`14 filtros · ordena por impacto R$`).
- **Fala / explicação:**
  Ao selecionar uma contagem (`cd_contagem`), o painel carrega 3 abas: *Resumo* (donut de acuracidade com Exatos, Aumentou, Reduziu, Zerou e Encontrados), *Equipe* (produtividade clicável por usuário) e *Divergências* (14 filtros de situação ordenáveis pelo maior impacto financeiro em reais).

### Passo 10 — Validação Crítica: Alerta de Consolidação (ITC) *(ala lateral: `ao_lado_de: inv-abas`, lado `direita`)*
- **Ideia central:** Quando o valor consolidado no banco fica maior que o coletado na contagem, a tela dispara o alerta vermelho de excesso e filtra pendentes de recontagem em 1 clique.
- **Pergunta-gancho *(para `revelar: "clique"`)*:** *"E se a gravação final do inventário multiplicar uma quantidade coletada por engano?"*
- **Âncora no quadro + direção visual:** Cartão vermelho `Alerta ITC` (`Consolidado > Coletado`) → seta para `Recontagem` (`multiplicados_itc` / `multiplicados_pendentes`) dentro de `grupo` vermelho.
- **Fala / explicação:**
  Se `alerta_consolidacao.status === 'ALERTA'`, um banner vermelho no topo mostra quantos produtos foram multiplicados na gravação final, o excesso em R\$ e quantos seguem sem recontagem. Com um clique, o gestor cai direto na aba *Divergências* filtrada em `multiplicados_pendentes`.

---

## Fechamento / Síntese
- **Regra de bolso (`tese` com `pulso: true`):** `52 analisa · 82 inspeciona · /inventario confere` — *acesso na API, corte no MV, validação na entrega*.
- **Links para o botão Material *(opcional)*:**
  - Documentação `gestao_estoque.md` no repositório `hcescritorio`
