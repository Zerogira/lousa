import { useCallback, useEffect, useRef, useState } from "react";

import { fetchAulasList } from "./loadAula";

import "./AulasMenu.scss";

import type { AulaInfo } from "./loadAula";

interface AulasMenuProps {
  currentAula?: string | null;
  compact?: boolean;
  onSelectAula: (aula: AulaInfo) => void | Promise<void>;
}

export const AulasMenu = ({
  currentAula,
  compact = false,
  onSelectAula,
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

  const handleSelect = async (aula: AulaInfo) => {
    setOpen(false);
    await onSelectAula(aula);
  };

  return (
    <div
      ref={containerRef}
      className={compact ? "lousa-aulas lousa-aulas--compact" : "lousa-aulas"}
    >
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

      {open && (
        <div
          className="lousa-aulas__dropdown"
          role="listbox"
          aria-label="Aulas"
        >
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
