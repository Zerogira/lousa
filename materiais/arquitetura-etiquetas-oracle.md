# Arquitetura de Etiquetas e Impressões no Oracle (MV e Report Manager)

- **Objetivo:** Ao final, você será capaz de diagnosticar em quais tabelas do Oracle 11g cada layout, vínculo de tela/permissão e log de impressão de etiquetas, pulseiras e relatórios personalizados é salvo, como essas tabelas se relacionam e como auditar uso real sem cair em armadilhas de SQL ou tabelas legadas.
- **Público:** Desenvolvedores, analistas de banco Oracle/SoulMV e equipe do HC Escritório (HCFMB).
- **Pré-requisitos:** Noções de SQL Oracle e estrutura básica de menus/relatórios do SoulMV.

---

## 1. O que é cada peça no Oracle (antes de ver como interagem)

Antes de ligar tabelas com setas ou comparar fluxos, vale conhecer quem são os **schemas (grupos de tabelas)** e os **tipos de impressão** que aparecem no Oracle do hospital:

### Os 4 schemas reais e a tabela que engana pelo nome
- **`REMWEB` (Report Manager / MVReport Web):** é o motor web de relatórios do SoulMV. Guarda layouts gráficos (relatórios e etiquetas/pulseiras visuais) e registra cada chamada feita por URL.
- **`DBAMV` (schema principal do SoulMV):** é o banco operacional do hospital (atendimento, estoque, farmácia, laboratório). Nele ficam o cadastro nativo de **etiquetas térmicas** (`DBAMV.ETIQUETA*`), os vínculos com telas de atendimento (`REPO_ATE`) e os logs com usuário MV (`LOG_IMPRESSAO_ETIQUETA`).
- **`DBASGU` (Segurança e Usuários do SoulMV):** controla usuários, perfis de permissão (`PAPEL`), menus do sistema (`MENU`) e liberações de módulos (`MODULOS`, `AUT_MOD`).
- **`GIW` (Gerenciador de Impressão Web — gravado em `DBAMV.IMPRESSAO`):** é a fila de impressão que recebe pedidos do laboratório (`PSSD`) e encaminha para impressoras físicas cadastradas por terminal (`IMP_REGISTRO_TERMINAL`).
- **`DBACP.PAPEL` (Portal MV — não é impressão):** `DBACP` é o schema do Portal MV. A tabela `DBACP.PAPEL` tem só 2 colunas (`CD_PAPEL`, `NM_PAPEL`) e guarda apenas **11 perfis de acesso do portal** (**Super Usuário, Financeiro, Clínico...**), ligada a 18 tabelas filhas de portal (`PORTLET_PAPEL`, `USUARIO_PORTAL_PAPEL`, `DBAPORTAL.DOCUMENTO`).

### Os 3 tipos de impressão no dia a dia
- **Relatório personalizado:** listagem ou documento gerencial criado no `REMWEB` e normalmente acessado pelo menu do SoulMV (`DBASGU.MENU`).
- **Etiqueta gráfica / pulseira:** layout visual também salvo no `REMWEB`, mas disparado por botões de tela (`REPO_ATE`) ou fluxos internos — não pelo menu principal.
- **Etiqueta térmica (`ZPL`/`PPL`):** etiqueta enviada em linguagem de impressora de rolo (farmácia, estoque, amostras), salva em `DBAMV.ETIQUETA*` ou despachada pela fila `GIW`.

- **Parece vs. Na prática:** Parece que `DBACP.PAPEL` guarda papéis de impressão ou formatos de etiqueta. Na prática, `DBACP` é o schema do Portal MV e `PAPEL` ali significa perfil de acesso — as etiquetas reais vivem nos **dois motores independentes**: **Motor 1 (`REMWEB.*`, gráfico por IP/URL sem usuário MV)** e **Motor 2 (`DBAMV.ETIQUETA*` + `LOG_IMPRESSAO_ETIQUETA` e `GIW`, térmico com usuário MV e impressora)**.

---

## 2. Motor 1 — Report Manager (`REMWEB.*`), Telas e Permissões

### Onde o layout e as execuções são salvos e como se relacionam
- **`REMWEB.FOLDER` (26 pastas):** categoriza por módulo (`PARI, PAEU, PSND, PSDI, MGES, MGCE, PARA, PSSD...`).
- **`REMWEB.REPORT` (416 relatórios; 54 etiquetas/pulseiras reais):** ligada a `FOLDER` pela FK `CNT_REPORT_FOLDER` (`FOLDER_ID`), guarda `REPORT_ID`, `MODULE_ID`, `PRINT_MODE`, `DT_LAST_MODIFIED` e o layout em `CONTENT` (`CLOB`). Possui ainda FKs para `REMWEB.ANALYZED_QUERY` (`2.965` linhas) e `REMWEB.PERMISSION` (`0` linhas).
- **`REMWEB.TRACE` (4.823.121 linhas, de `2024-07-06` a `2026-12-10`):** guarda `DH_START`, `DH_END`, `STATUS` (`'DONE'`) e `REMOTE_ADDRESS` (IP do cliente). **Não existe FK** ligando `REPORT` a `TRACE`: a ligação é feita por string dentro de `REQUEST_URL` (índice `IND_TRACE_URL`):
  - por nome do módulo: `'name=' || MODULE_ID` (ex.: `name=USR_ETIQ_PACIENTE_PEQUENA&cdMultiEmpresa=1...`)
  - ou por ID numérico: `'id=' || REPORT_ID` (ex.: `id=600&...`).
- Auxiliares em `REMWEB`: `ERROR` (`4.458` linhas), `USERNAME` (`44`), `MEMBERSHIP` (`6`), `USER_GROUP` (`1`), `REPORT_AUTHENTICATION` (`0`).

### Onde ficam telas e permissões (`MODULE_ID` = `CD_MODULO`)
Também **sem FK formal**, o campo `REMWEB.REPORT.MODULE_ID` casa com `CD_MODULO` no SoulMV:
- **`DBAMV.REPO_ATE` (+ `DBAMV.EMPRESA_REPO_ATE`):** define os relatórios/etiquetas exibidos diretamente nas telas de Atendimento (`IP` Internação, `AE` Urgência/Emergência, `TA`/`TD` Ambulatório, `PD`, `PL`, `ED`). **12 das 54 etiquetas** estão ali (ex.: `ETIQ PACIENTE PEQUENA`, `Pulseira Adulto`).
- **`DBASGU.PAPEL_MOD` → `DBASGU.PAPEL` → `DBASGU.PAPEL_USUARIOS`:** vincula módulos (`DBASGU.MODULOS`) aos papéis do SoulMV e usuários.
- **`DBASGU.AUT_MOD`:** guarda liberações individuais diretas por usuário (ex.: `ETIQUETA - DILUIÇÃO` com 7 usuários diretos).
- **`DBASGU.MENU` e `DBASGU.USUARIO_MENU_FAVORITO`:** possuem **0 vínculos** para essas 54 etiquetas — porque etiquetas em `REMWEB` são disparadas por botões de tela (`REPO_ATE`) e fluxos internos, não pelo menu principal.

---

## 3. Fluxo de Registro: Etiquetas vs. Relatórios Personalizados

Entender a diferença nos fluxos evita procurar usuário onde só existe IP ou procurar menu onde só existe botão de tela:

| Dimensão | Relatório Personalizado (`REMWEB`) | Etiqueta Gráfica (`REMWEB`) | Etiqueta Térmica (`ETIQUETA*`) | GIW Amostras (`PSSD`) |
|---|---|---|---|---|
| **Onde salva o layout** | `REMWEB.REPORT` (`CONTENT` CLOB) | `REMWEB.REPORT` (54 dentre 416) | `DBAMV.ETIQUETA` + `ETIQUETA_ITEM` (`ZPL`/`PPL`) | `DBAMV.ETIQUETA_PSSD` / módulo |
| **Exposição no MV** | `DBASGU.MENU` ou botão de tela | `0` em `DBASGU.MENU`; `12` em `REPO_ATE` + fluxos | `ETIQUETA_ESTOQUE`, `CONFIGEST`, `IMPRESSAO_PALM` | `DBASGU.PAPEL_ACOES_PSSD` |
| **Onde registra execução** | `REMWEB.TRACE` | `REMWEB.TRACE` | `DBAMV.LOG_IMPRESSAO_ETIQUETA` | `DBAMV.IMPRESSAO` + `IMP_TRACE` |
| **Identifica usuário MV?** | **Não** (só IP `REMOTE_ADDRESS`) | **Não** (só IP `REMOTE_ADDRESS`) | **Sim** (`CD_USUARIO` + `DS_IMPRESSORA`) | **Sim** (`NM_USUARIO`, `SOLICITANTE`) |
| **Diferença extra no log** | Parametrizado por `REQUEST_URL` | Exige filtro `%ETIQ%`/`%PULS%` excluindo ID `48` | Salva `CD_SOLSAI_PRO` e o ZPL impresso (`DS_CONTEUDO_ETIQUETA`) | Mapeia `DESTINO` em `IMP_REGISTRO_TERMINAL` (`149` terminais) |

---

## 4. Motor 2 — Etiquetas Térmicas (`DBAMV.ETIQUETA*`), Farmácia e GIW

### Layouts térmicos e seus vínculos operacionais
- **`DBAMV.ETIQUETA`** guarda **28 layouts** (`CD_ETIQUETA`, `DS_ETIQUETA`, `TP_DRIVER` em `ZPL` ou `PPL`, dimensões, margens e `QT_COLUNA`).
- **5 vínculos por FK:**
  1. `DBAMV.ETIQUETA_ITEM` (`734` linhas) — campos/objetos do layout;
  2. `DBAMV.ESTOQUE` (`210` estoques) via `CD_ETIQUETA` e `CD_ETIQUETA_CONTROLE_IMPRESSAO` (atualmente **0** preenchidos; 52 têm só `DS_ETIQUETA_ENTRADA` como `LPT1`/`LPT2`);
  3. `DBAMV.ETIQUETA_ESTOQUE` (`17` linhas, usando apenas layouts `4, 9, 19, 35, 37`);
  4. `DBAMV.CONFIGEST` (`1` linha, via `CD_ETIQUETA_PRODUCAO`).
- **Vínculos sem FK formal:** `DBAMV.IMPRESSAO_PALM` (`6` linhas, layouts `19, 35`) e `DBAMV.GRUPO_BARRA` (`12` linhas, layouts `12, 19, 35, 54`).
- **Saldo estrutural:** dos 28 layouts, apenas **7** (`4, 9, 12, 19, 35, 37, 54`) têm vínculo operacional; **21** não possuem vínculo além de `ETIQUETA_ITEM`.
- **Tabelas por módulo:** `ETIQUETA_PSSD` (4), `ETIQUETA_CME` (2), `ETIQUETA_AMDC` (8), `ETIQUETA_AMAP` (3), `ETIQUETA_PARI` (8), `ETIQUETA_UNITARIZACAO` (6), `ETIQUETA_BARRA` (219), `IDENTIFICADOR_ETIQUETA` (135.961 gerados por produto/lote/solicitação) e `CIMED.LACTARIO_ETIQUETA` (18).

### Logs com usuário MV (`LOG_IMPRESSAO_ETIQUETA` e GIW)
- **Farmácia / Solicitações (`DBAMV.LOG_IMPRESSAO_ETIQUETA`):** `224.697` registros (`2024-12-10` a `2026-12-10`), `117` usuários (`CD_USUARIO`), impressora `DS_IMPRESSORA = 'LPT2'`, solicitação `CD_SOLSAI_PRO` e o comando ZPL impresso (`DS_CONTEUDO_ETIQUETA`).
- **GIW (`DBAMV.IMPRESSAO` + `IMP_TRACE` + `IMP_REGISTRO_TERMINAL`):** fila/histórico recente (`128.235` linhas de `2026-11-24` a `2026-12-10`), concentrando **`67.082` impressões** de `NM_RELATORIO = 'ETIQUETA'` (`TITULO = 'Etiqueta de Amostra'`), **`NM_USUARIO` (787 usuários)**, `SOLICITANTE` e **`DESTINO` (`149` terminais)** ligados a `IMP_REGISTRO_TERMINAL` (`DS_TERMINAL`, `DS_PORTA`, `IP_AGENTE`, `HOSTNAME_AGENTE`). No `GV$SQL`, roda via `DBAMV.PKG_IMPRESSAO_ETIQUETA_PSSD.PRC_IMPRIME_ETIQUETA` e `PRC_IMPRIME_ETIQUETA_AMOSTRA`.
- **Impressões corporativas gerais:** `CIMED.PC_LOGS_IMPRESSAO` guarda `682.965` registros do PaperCut MF.

---

## 5. Auditoria Real, Tabelas Mortas e Risco de Exclusão (`(APAGAR)`)

### Tabelas que NÃO servem para rastrear uso atual
- `DBAMV.REPORTS_MONITOR_REQUEST` (`321.603` linhas): congelada entre `2011-11-30` e `2012-08-24`.
- `DBAMV.TAB_RELATORIOS_EXECUTADOS` (`409` linhas): `0` registros de etiquetas.
- `DBASGU.MOD_LOG_ACESSO_MV2000`: apenas `54` registros antigos (`2010`–`2012`) de módulos legados (`M_CONFIG_ETIQUETA`, `R_IMP_ETIQUETA`).

### Retrato real levantado em `2026-12-10` (`REMWEB.REPORT` × `TRACE`)
- Das **54 etiquetas reais** (excluindo ID `48 | NOTIFICACAO COMPULSORIA` que casa por `%PULS%`): **42 usadas** e **12 com 0 usos** (`ETIQUETA PREFEITURA COVID19`, `Pulseira Paciente TESTE`, `ETIQ PACIENTE PEQUENA(BACKUP) 334`, etc.).
- **Top 3:** `20 | ETIQ PACIENTE PEQUENA` (`467.552` usos; `17.475` em 30d; `738` IPs), `270 | PULSEIRA INTERNACAO` (`84.275`), `177 | ETIQUETA PACIENTE` (`69.918`).
- **Alerta crítico em etiquetas marcadas `(APAGAR)` / `(BACKUP)`:** mesmo marcadas para remoção, ainda têm produção ativa nos últimos 30 dias — `600 | ETIQUETA IDENTIFICACAO PEQUENA (APAGAR)` teve **107 usos** (`35` IPs), `597` teve **70 usos** (`23` IPs), `596` teve **30 usos** (`9` IPs) e `602` (`BACKUP`) teve **5 usos**. Sempre faça zoom por `REMOTE_ADDRESS` antes de apagar!

---

## 6. Consultas no Oracle 11g (DBeaver) e 4 Armadilhas SQL

Para auditar no `REMWEB`, combine duas CTEs (`usos_por_id` por `id=` e `usos_por_name` por `name=`) unidas por `UNION ALL` e ligadas via `LEFT JOIN` a partir de `etiq`:

```sql
WITH params AS (
  SELECT TO_DATE('01/11/2026 00:00:00', 'DD/MM/YYYY HH24:MI:SS') AS dt_ini,
         TO_DATE('10/12/2026 23:59:59', 'DD/MM/YYYY HH24:MI:SS') AS dt_fim FROM dual
),
usos_por_id AS (
  SELECT /*+ LEADING(e p t) USE_NL(t) INDEX(t IND_TRACE_URL) */ e.report_id, t.dh_start, t.remote_address
  FROM etiq e CROSS JOIN params p
  JOIN remweb.trace t
    ON (t.request_url = 'id=' || TO_CHAR(e.report_id) OR t.request_url LIKE 'id=' || TO_CHAR(e.report_id) || '&%')
   AND t.dh_start BETWEEN p.dt_ini AND p.dt_fim
)
```

### As 4 Armadilhas do Oracle 11g nesta arquitetura
1. **`FETCH FIRST N ROWS ONLY` falha (`ORA-00933`):** o banco é Oracle 11g — use subconsulta com `WHERE ROWNUM <= N`.
2. **Full scan em `REMWEB.TRACE` (4,8M linhas):** `REGEXP_LIKE` ou `UPPER(request_url)` ignoram `IND_TRACE_URL` (`> 90s`). Use `LIKE 'id=...'` / `'name=...'` + hints `LEADING` + `USE_NL` + `INDEX(t IND_TRACE_URL)` (`~18s`).
3. **Filtro de data no `WHERE` externo:** transforma `LEFT JOIN` em `INNER JOIN` e esconde etiquetas com `0` usos; filtre `t.dh_start` **dentro** das CTEs.
4. **Dicionário multi-schema:** em joins de `ALL_TAB_COLUMNS` / `ALL_TAB_COMMENTS`, sempre inclua `OWNER` no `ON` para não multiplicar `DBACP.PAPEL` × `DBASGU.PAPEL`.

---

## Síntese
- **Regra de bolso:** **`REMWEB` guarda layout gráfico + `REQUEST_URL`/IP sem usuário; `DBAMV.ETIQUETA*` + `LOG_IMPRESSAO_ETIQUETA`/`IMPRESSAO` gravam ZPL/PPL + usuário MV e impressora.**

## Fontes consultadas
- `Base de Conhecimento/02 - Projetos/hcescritorio/Arquitetura de etiquetas e impressões no Oracle (MV e Report Manager).md`
- `Base de Conhecimento/02 - Projetos/hcescritorio/Execuções/2026-12-10 1110 - hcescritorio - investigacao uso de etiquetas no Oracle.md`
