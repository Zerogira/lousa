import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { AjudaMenu } from "./AjudaMenu";
import { BordaRabiscada } from "./BordaRabiscada";
import { ConfigMenu } from "./ConfigMenu";
import { fetchAulasList } from "./loadAula";
import { linkDaAula } from "./material";
import { filtrarAulas, tempoRelativo } from "./metaAula";

import "./AulasMenu.scss";

import type { LousaConfig } from "./config";
import type { AulaInfo } from "./loadAula";

interface AulasMenuProps {
  currentAula?: string | null;
  compact?: boolean;
  onSelectAula: (aula: AulaInfo) => void | Promise<void>;
  onNovoPasso?: () => void;
  onNovoPassoComFoco?: () => void;
  onNovaSecao?: () => void;
  onTelaInicial?: () => void;
  onSlideFinal?: () => void;
  onToggleFluxo?: () => void;
  onApresentarOutraGuia?: () => void;
  onSalvarComo?: () => void;
  pastaAulas?: string;
  onChangePasta?: (pasta: string) => void;
  config?: LousaConfig;
  onChangeConfig?: (patch: Partial<LousaConfig>) => void;
}

interface Acao {
  rotulo: string;
  dica?: string;
  atalho?: string;
  principal?: boolean;
  fazer: () => void;
}

/** "HC Escritório: fluxos" → "HE"; usa até 2 iniciais de palavras. */
const iniciais = (titulo: string) => {
  const palavras = titulo
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((p) => p.length > 1 || /\d/.test(p));
  const letras = palavras
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
  return letras || "•";
};

export const AulasMenu = ({
  currentAula,
  compact = false,
  onSelectAula,
  onNovoPasso,
  onNovoPassoComFoco,
  onNovaSecao,
  onTelaInicial,
  onSlideFinal,
  onToggleFluxo,
  onApresentarOutraGuia,
  onSalvarComo,
  pastaAulas,
  onChangePasta,
  config,
  onChangeConfig,
}: AulasMenuProps) => {
  const [open, setOpen] = useState(false);
  const [aulas, setAulas] = useState<AulaInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchAulasList();
      setAulas(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao listar as aulas.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadList();
  }, [loadList]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const handleOutsidePointerDown = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", handleOutsidePointerDown, true);
    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener(
        "pointerdown",
        handleOutsidePointerDown,
        true,
      );
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [open]);

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      loadList();
    }
  };

  const [linkCopiado, setLinkCopiado] = useState(false);
  const copiarLink = async () => {
    if (!currentAula) {
      return;
    }
    try {
      await navigator.clipboard.writeText(linkDaAula(currentAula));
      setLinkCopiado(true);
      window.setTimeout(() => setLinkCopiado(false), 1600);
    } catch {
      window.prompt("Copie o link desta aula:", linkDaAula(currentAula));
    }
  };

  const handleSelect = async (aula: AulaInfo) => {
    setOpen(false);
    await onSelectAula(aula);
  };

  const [busca, setBusca] = useState("");
  const [selecionada, setSelecionada] = useState(0);
  const buscaRef = useRef<HTMLInputElement>(null);
  const filtradas = useMemo(() => {
    const lista = filtrarAulas(aulas, busca);
    // A aula aberta sobe para o topo.
    return [...lista].sort(
      (a, b) => Number(b.path === currentAula) - Number(a.path === currentAula),
    );
  }, [aulas, busca, currentAula]);

  useEffect(() => {
    if (open) {
      setBusca("");
      setSelecionada(0);
      window.setTimeout(() => buscaRef.current?.focus(), 0);
    }
  }, [open]);

  const acoes: Acao[] = [
    onSalvarComo && { rotulo: "Salvar como", fazer: onSalvarComo },
    onNovoPasso && {
      rotulo: "+ Passo",
      dica: "Novo passo",
      atalho: "Alt+Shift+P",
      fazer: onNovoPasso,
      principal: true,
    },
    onNovoPassoComFoco && {
      rotulo: "+ Passo com foco",
      atalho: "Alt+Shift+D",
      fazer: onNovoPassoComFoco,
    },
    onNovaSecao && {
      rotulo: "+ Seção",
      dica: "Nova seção",
      atalho: "Alt+Shift+S",
      fazer: onNovaSecao,
    },
    onTelaInicial && {
      rotulo: "+ Capa",
      dica: "Tela inicial",
      fazer: onTelaInicial,
    },
    onSlideFinal && {
      rotulo: "+ Final",
      dica: "Slide final",
      fazer: onSlideFinal,
    },
    onToggleFluxo && {
      rotulo: "Fluxo na seta",
      atalho: "Alt+Shift+F",
      fazer: onToggleFluxo,
    },
    onApresentarOutraGuia && {
      rotulo: "Apresentar em outra guia",
      dica: "Abre a apresentação numa guia separada (segunda tela)",
      fazer: onApresentarOutraGuia,
    },
  ].filter(Boolean) as Acao[];

  return (
    <div
      ref={containerRef}
      className={compact ? "lousa-aulas lousa-aulas--compact" : "lousa-aulas"}
    >
      <div className="lousa-aulas__bar">
        <button
          type="button"
          className="lousa-aulas__trigger"
          aria-expanded={open}
          aria-haspopup="listbox"
          onClick={handleToggle}
        >
          <span>Aulas</span>
          <span className="lousa-aulas__caret" aria-hidden="true">
            ▾
          </span>
          <BordaRabiscada raio={10} />
        </button>
        {config && onChangeConfig && (
          <ConfigMenu
            config={config}
            compact={compact}
            onChange={onChangeConfig}
            pastaAulas={pastaAulas}
            onChangePasta={onChangePasta}
          />
        )}
        {!compact && <AjudaMenu onAbrirTutorial={onSelectAula} />}
      </div>

      {open && (
        <div className="lousa-aulas__dropdown" aria-label="Aulas">
          <BordaRabiscada />
          <div className="lousa-aulas__header">
            <div className="lousa-aulas__title">
              aulas
              {aulas.length > 0 && (
                <span className="lousa-aulas__count">{aulas.length}</span>
              )}
            </div>
            <div className="lousa-aulas__header-actions">
              {currentAula && (
                <button
                  type="button"
                  className={
                    linkCopiado
                      ? "lousa-aulas__chip is-active"
                      : "lousa-aulas__chip"
                  }
                  title="Copia o endereço que abre esta aula direto"
                  onClick={copiarLink}
                >
                  {linkCopiado ? "copiado ✓" : "copiar link"}
                </button>
              )}
              <button
                type="button"
                className="lousa-aulas__chip lousa-aulas__chip--icone"
                title="Atualizar a lista"
                aria-label="Atualizar a lista de aulas"
                onClick={loadList}
              >
                ↻
              </button>
            </div>
          </div>

          {aulas.length > 5 && (
            <input
              ref={buscaRef}
              className="lousa-aulas__busca"
              type="search"
              placeholder="buscar aula…"
              aria-label="Buscar aula"
              value={busca}
              onChange={(e) => {
                setBusca(e.target.value);
                setSelecionada(0);
              }}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  const delta = e.key === "ArrowDown" ? 1 : -1;
                  setSelecionada((i) =>
                    Math.max(0, Math.min(filtradas.length - 1, i + delta)),
                  );
                } else if (e.key === "Enter" && filtradas[selecionada]) {
                  handleSelect(filtradas[selecionada]);
                } else if (e.key === "Escape") {
                  setOpen(false);
                }
              }}
            />
          )}

          {loading && aulas.length === 0 ? (
            <div className="lousa-aulas__empty">carregando…</div>
          ) : error ? (
            <div className="lousa-aulas__empty">{error}</div>
          ) : aulas.length === 0 ? (
            <div className="lousa-aulas__empty">
              nenhuma aula na pasta ainda
            </div>
          ) : filtradas.length === 0 ? (
            <div className="lousa-aulas__empty">nada com “{busca}”</div>
          ) : (
            <ol className="lousa-aulas__list" role="listbox">
              {filtradas.map((aula, i) => {
                const isActive = currentAula === aula.path;
                const meta = [
                  aula.passos
                    ? `${aula.passos} ${aula.passos === 1 ? "passo" : "passos"}`
                    : "",
                  aula.fluxograma ? "mural" : "",
                  tempoRelativo(aula.modificadoEm),
                ]
                  .filter(Boolean)
                  .join(" · ");
                const classes = ["lousa-aulas__item"];
                if (isActive) {
                  classes.push("is-active");
                }
                if (i === selecionada && busca) {
                  classes.push("is-selected");
                }
                return (
                  <li key={aula.path}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      className={classes.join(" ")}
                      title={aula.path}
                      onClick={() => handleSelect(aula)}
                    >
                      <span className="lousa-aulas__badge">
                        {iniciais(aula.title)}
                      </span>
                      <span className="lousa-aulas__item-text">
                        <span className="lousa-aulas__item-title">
                          {aula.title}
                        </span>
                        <span className="lousa-aulas__item-meta">
                          {isActive ? "aberta agora" : meta || aula.path}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          )}

          {!compact && acoes.length > 0 && (
            <div className="lousa-aulas__rodape">
              <div className="lousa-aulas__rodape-titulo">nesta aula</div>
              <div className="lousa-aulas__acoes">
                {acoes.map((acao) => (
                  <button
                    key={acao.rotulo}
                    type="button"
                    className={
                      acao.principal
                        ? "lousa-aulas__acao lousa-aulas__acao--principal"
                        : "lousa-aulas__acao"
                    }
                    title={
                      acao.atalho
                        ? `${acao.dica ?? acao.rotulo} (${acao.atalho})`
                        : acao.dica ?? acao.rotulo
                    }
                    onClick={() => {
                      setOpen(false);
                      acao.fazer();
                    }}
                  >
                    {acao.rotulo}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
