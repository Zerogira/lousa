# HC Escritório: Suprimentos, Auditoria Presencial e Inventário

- **Objetivo:** Ao final, você será capaz de diagnosticar como funcionam, o que calculam e quais regras/travas validam os 3 menus de Suprimentos do HC Escritório: **Gestão de Estoques** (`menu 52`, suas 8 abas e modo retroativo), **Formulário de Auditoria** (`menu 82`) e **Inventário de Estoque** (`/inventario`).
- **Público:** Desenvolvedores, analistas de TI e gestores de Suprimentos do HCFMB.
- **Pré-requisitos:** Noções básicas de almoxarifado hospitalar e fechamento mensal no SoulMV.

---

## 1. Visão Geral e Governança da Gestão de Estoques (`menu 52`)

O SoulMV acumula mais de **58 milhões de movimentos** em `DBAMV.ITMVTO_ESTOQUE` e cerca de **80% dos vínculos** em `DBAMV.EST_PRO` com saldo zerado. Sem filtros prévios e controle de acesso, qualquer consulta derrubaria o banco, distorceria indicadores com cadastros inativos e exporia estoques entre gestores.

### Barra de Filtros Globais e Metas MV
- A tela abre em estado neutro ("Selecione um estoque...") e **não dispara nenhuma consulta** até o usuário escolher um almoxarifado.
- **Comitê (8 Primários):** agrupa os estoques `115, 116, 144, 117, 142, 138, 131, 132` no topo do seletor para análise executiva sem misturar primários com subestoques.
- **Saldos Zerados (`exibir_zerados`):** desligado por padrão (`qt_estoque_atual > 0`), escondendo os ~80% de itens sem saldo físico.
- **Metas por tipo (`TP_ESTOQUE`):**
  - Estoque Primário (`'D'`): meta saudável de **45 dias** (ruptura crítica `< 15d`, excesso `> 60d`).
  - Subestoque / Satélite (`'S'`): meta saudável de **10 dias** (ruptura crítica `< 3d`, excesso `> 10d`).

### Travas de Acesso e Modo Retroativo ("Voltando no Tempo")
- **Controle por estoque (`CIMED.HCESCRITORIO_ESTOQUE_ACESSO`):** a dependência `exigir_acesso_estoque` no FastAPI devolve **HTTP 403** se o usuário pedir um `cd_estoque` não liberado. O grupo *Comitê* só aparece se todos os 8 códigos estiverem liberados (ou `full_access`).
- **Papel 445 (Analistas):** libera a engrenagem de configuração de acessos (`ConfigAcessoEstoqueModal`) e trava a remoção do último usuário com acesso total.
- **Mês passado fechado (`DBAMV.C_CONEST`):** quando a competência é anterior ao mês atual, o sistema lê o fechamento oficial `C_CONEST` (nunca mistura passado e presente) e **bloqueia 6 cards exclusivamente ao vivo** na Visão Geral (*Dinheiro Parado, Inventário Físico, Controle de Validade, RP, Saldo RP e Pendência de Entrega*).

---

## 2. As 8 Abas da Gestão de Estoques (`HCESCRITORIO_SUB_MENU`)

As abas vêm dinamicamente do Oracle (`useSubMenus(52)`), carregam sob demanda (*lazy* + *keep-alive*) e compartilham o painel transversal **`ProdutoDrawer360`** ao clicar em qualquer item.

1. **Visão Geral (`visao_geral`):** KPIs executivos, grid 4×2 de Governança e a faixa **Saldo Saudável** (simulação hipotética de quanto custaria manter todo item com giro entre **45–60d** no primário ou **10–15d** no satélite).
2. **Consumo (`estoque_consumo`):** calcula o **Consumo Médio Diário** ($\text{CMD} = \sum \text{Consumo} / (N \times 30)$ na janela de 3, 6 ou 12 meses) e os **Dias de Cobertura** ($\text{Saldo} / \text{CMD}$), além de classificar 5 diagnósticos (*estoque acumulando, baixo giro, risco de ruptura, consumo crescente, alto estoque + baixo consumo*).
3. **Curva ABC (`curva_abc`):** estratificação de **Pareto (80/20)** por 3 critérios (*Saldo R\$, Valor Consumido R\$, Volume UN*), filtrando consumíveis por padrão para que bens permanentes (`'N'` e `'P'`) não distorçam a curva.
4. **Movimentações (`movimentacoes`):** extrato unitário da `View B` sobre `ITMVTO_ESTOQUE`. Por ter 58M+ linhas, **exige período e estoque**. Decodifica os códigos MV (`P` paciente, `S` setor, `T` transferência, `X` baixa, `M` manipulação, `E` empréstimo, `C/D` devoluções) e normaliza tudo na menor unidade (`vl_fator = 1`).
5. **Histórico (`historico`):** série temporal `C_CONEST` com **Estoque Git Diff** (gráfico Waterfall de 7 degraus reconciliando Período A → B: *Aumentaram, Novos, Reduziram, Zerados, Estáveis*) e **Balancete Contábil** com 100% das **23 naturezas do SoulMV** ($\text{Saldo Atual} = \text{Anterior} + \text{Entradas} - \text{Saídas}$).
6. **Auditoria (`auditoria`):** reúne 5 subvisões de risco — *Dinheiro Parado* (`<90d` até `>2 anos`), *Radar de Inventário*, *Anomalias de Custo* (`-50%` até `>+300%`), *Validade de Lotes* (`≤30d / ≤60d` com atalho para Rastreio) e *Atas & RP* (que cruza atas com processos de compra `SGMA` nos últimos 12 meses).
7. **Solicitações (`solicitacoes`):** monitora fluxos de *Recebimento* e *Expedição* com tempo médio (SLA), **Heatmap de carga horária** e relatório de bipagem.
8. **Rastreio de Lotes (`rastreio_lotes`):** grafo visual da trajetória do produto/lote (entrada NF → setor/paciente/baixa), ocultando transferências internas por padrão para manter o mapa legível.

---

## 3. Formulário de Auditoria (`menu 82`)

> **Parece vs. Na prática:** Parece que todo menu chamado "Auditoria" é a mesma tela. Na prática, o **menu 54 (`AuditoriaPage`)** rastreia prontuário clínico, a **aba Auditoria do menu 52** analisa riscos financeiros/físicos no banco, e o **menu 82 (`formulario_de_auditoria`)** é a inspeção presencial em 8 etapas nos almoxarifados.

### Gestão de Formulários e As 8 Etapas Presenciais
- A aba **Gestão de Formulários** acompanha KPIs do Ciclo Anual HCFMB e agenda visitas vinculando estoque e múltiplos auditores `DBASGU` (`AGENDADO → LIBERADO → EM_ANDAMENTO → CONCLUIDO`).
- O auditor preenche **8 etapas sequenciais**:
  1. Dados Gerais · 2. Avaliação Inicial (alvará, licença, manuais) · 3. Estrutura Física (conservação, limpeza, iluminação, temperatura) · 4. Questionário Gestor I (extintores, pragas, geladeira) · 5. Recepção e Armazenamento (empilhamento, PEPS, piso) · 6. Questionário Gestor II (PEPS, perdas, inventários, **controlados**) · 7. Gerenciamento · 8. **Inspeção Física de 10 Produtos**.

### Validações Condicionais (`verificarPendenciasAuditoria`)
- É possível salvar rascunho livremente, mas o envio final abre o `ModalPendencias` e bloqueia pendências por aba:
  - `Alvará = SIM` ou `Extintores = SIM` → exige informar validade;
  - `Geladeira = SIM` → exige controle e temperatura registrada na visita;
  - `Controlados = SIM` → libera e exige 6 perguntas extras (área restrita, livros especiais, órgão competente);
  - **Etapa 8 (10 Produtos):** exige os 10 produtos com `qt_estoque_fisico` preenchida e **proíbe código MV duplicado** entre os 10 itens.

---

## 4. Inventário de Estoque (`/inventario`)

Durante uma contagem física no SoulMV, o gestor precisa acompanhar acuracidade e equipe em tempo real sem esperar o fechamento final.

- **Acesso e Modo Ao Vivo:** herda `obterMeuAcessoApi` (travas `435/445`) e atualiza automaticamente a cada **30 segundos** quando ligado.
- **3 Abas:**
  1. **Resumo:** donut de acuracidade em 5 faixas (*Exatos, Aumentou, Reduziu, Zerou, Encontrados*).
  2. **Equipe:** produtividade por usuário, clicável para filtrar divergências daquela pessoa.
  3. **Divergências:** 14 filtros de situação ordenáveis pelo maior impacto financeiro em reais (`R$`).
- **Validação Crítica — Alerta de Consolidação (ITC):** quando `alerta_consolidacao.status === 'ALERTA'`, o sistema detecta que a gravação final consolidou quantidade maior do que a coletada (`multiplicados_itc`), calcula o excesso em R\$ e leva em 1 clique para os itens `multiplicados_pendentes` de recontagem.

---

## Síntese
- **Regra de bolso:** `Menu 52 analisa estoque · Menu 82 inspeciona presencialmente · /inventario confere a contagem ao vivo.`

## Fontes consultadas
- `hcescritorio/docs/modules/gestao_estoque.md`
- `hcescritorio/src/modules/gestao-estoque/pages/GestaoEstoquePage.tsx` e abas (`VisaoGeralTab`, `EstoqueConsumoTab`, `CurvaAbcTab`, `MovimentacoesTab`, `AuditoriaTab`, `SolicitacoesTab`, `RastreioLotesTab`)
- `hcescritorio/src/modules/formulario_de_auditoria/` (`FormularioDeAuditoriaPage.tsx`, `AbaFormulario.tsx`, `AbaGestao.tsx`, `ModalPendencias.tsx`, `ModalNovoFormulario.tsx`)
- `hcescritorio/src/modules/inventario/` (`InventarioPage.tsx`, `InventarioAoVivoTab.tsx`, `InventarioItensTab.tsx`)
