import { useCallback, useEffect, useRef, useState } from "react";

import { AjudaMenu } from "./AjudaMenu";
import { ConfigMenu } from "./ConfigMenu";
import { fetchAulasList } from "./loadAula";
import { linkDaAula } from "./material";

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
        <div
          className="lousa-aulas__dropdown"
          role="listbox"
          aria-label="Aulas"
        >
          {currentAula && (
            <div className="lousa-aulas__actions">
              <button
                type="button"
                className="lousa-aulas__action"
                title="Copia o endereço que abre esta aula direto"
                onClick={copiarLink}
              >
                <span>
                  {linkCopiado ? "Link copiado ✓" : "Copiar link desta aula"}
                </span>
              </button>
            </div>
          )}
          {!compact &&
            (onNovoPasso ||
              onNovoPassoComFoco ||
              onNovaSecao ||
              onTelaInicial ||
              onSlideFinal ||
              onToggleFluxo ||
              onApresentarOutraGuia ||
              onSalvarComo) && (
              <div className="lousa-aulas__actions">
                {onSalvarComo && (
                  <button
                    type="button"
                    className="lousa-aulas__action"
                    onClick={() => {
                      setOpen(false);
                      onSalvarComo();
                    }}
                  >
                    <span>Salvar como</span>
                  </button>
                )}
                {onNovoPasso && (
                  <button
                    type="button"
                    className="lousa-aulas__action"
                    onClick={() => {
                      setOpen(false);
                      onNovoPasso();
                    }}
                  >
                    <span>+ Novo passo</span>
                    <kbd className="lousa-aulas__kbd">Alt+Shift+P</kbd>
                  </button>
                )}
                {onNovoPassoComFoco && (
                  <button
                    type="button"
                    className="lousa-aulas__action"
                    onClick={() => {
                      setOpen(false);
                      onNovoPassoComFoco();
                    }}
                  >
                    <span>+ Novo passo com foco</span>
                    <kbd className="lousa-aulas__kbd">Alt+Shift+D</kbd>
                  </button>
                )}
                {onNovaSecao && (
                  <button
                    type="button"
                    className="lousa-aulas__action"
                    onClick={() => {
                      setOpen(false);
                      onNovaSecao();
                    }}
                  >
                    <span>+ Nova seção</span>
                    <kbd className="lousa-aulas__kbd">Alt+Shift+S</kbd>
                  </button>
                )}
                {onTelaInicial && (
                  <button
                    type="button"
                    className="lousa-aulas__action"
                    onClick={() => {
                      setOpen(false);
                      onTelaInicial();
                    }}
                  >
                    <span>+ Tela inicial</span>
                  </button>
                )}
                {onSlideFinal && (
                  <button
                    type="button"
                    className="lousa-aulas__action"
                    onClick={() => {
                      setOpen(false);
                      onSlideFinal();
                    }}
                  >
                    <span>+ Slide final</span>
                  </button>
                )}
                {onToggleFluxo && (
                  <button
                    type="button"
                    className="lousa-aulas__action"
                    onClick={() => {
                      setOpen(false);
                      onToggleFluxo();
                    }}
                  >
                    <span>Fluxo na seta</span>
                    <kbd className="lousa-aulas__kbd">Alt+Shift+F</kbd>
                  </button>
                )}
                {onApresentarOutraGuia && (
                  <button
                    type="button"
                    className="lousa-aulas__action"
                    title="Abre a apresentação numa guia separada (para projetar numa segunda tela)"
                    onClick={() => {
                      setOpen(false);
                      onApresentarOutraGuia();
                    }}
                  >
                    <span>Apresentar em outra guia</span>
                  </button>
                )}
              </div>
            )}
          {loading && aulas.length === 0 ? (
            <div className="lousa-aulas__empty">Carregando...</div>
          ) : error ? (
            <div className="lousa-aulas__empty">{error}</div>
          ) : aulas.length === 0 ? (
            <div className="lousa-aulas__empty">Nenhuma aula em aulas/</div>
          ) : (
            <ul className="lousa-aulas__list">
              {aulas.map((aula) => {
                const isActive = currentAula === aula.path;
                return (
                  <li key={aula.path}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      className={
                        isActive
                          ? "lousa-aulas__item is-active"
                          : "lousa-aulas__item"
                      }
                      title={aula.path}
                      onClick={() => handleSelect(aula)}
                    >
                      <span className="lousa-aulas__item-title">
                        {aula.title}
                      </span>
                      <span className="lousa-aulas__item-path">
                        {aula.path}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
