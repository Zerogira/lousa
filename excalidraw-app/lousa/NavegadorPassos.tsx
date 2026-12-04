import { useState } from "react";

import { BordaRabiscada } from "./BordaRabiscada";
import "./NavegadorPassos.scss";

import type { ReactNode } from "react";

import type { Section } from "./sections";

export interface NavegadorPassosProps {
  sections: Section[];
  /** Índice (na ordem das molduras) do passo atual. */
  indiceAtual: number;
  aoEscolher: (frameIndex: number) => void;
  /** Painel recolhido: mostra só o botão para abrir de novo. */
  recolhido?: boolean;
  /** Sem esta função, o painel não tem botão de recolher. */
  aoRecolher?: () => void;
  /** Duplo clique no nome do passo para renomear. */
  aoRenomear?: (frameIndex: number, novoNome: string) => void;
  /** Reordenar passo no caminho mapeado (`-1` antes, `+1` depois). */
  aoReordenar?: (frameIndex: number, delta: -1 | 1) => void;
  /** Botões extras no cabeçalho (ex.: "destaque" na apresentação). */
  cabecalhoExtra?: ReactNode;
  /** Botões no rodapé (ex.: + Passo, + Seção, Apresentar daqui no editor). */
  rodape?: ReactNode;
  /** Falso quando os passos da seção atual aparecem em outro lugar (card). */
  mostrarPassosDaSecao?: boolean;
  className?: string;
}

/**
 * Painel de seções e passos: o quadradinho numerado de cada seção, os passos
 * da seção atual e clique para ir. Usado pela apresentação e pelo editor.
 */
export const NavegadorPassos = ({
  sections,
  indiceAtual,
  aoEscolher,
  recolhido = false,
  aoRecolher,
  aoRenomear,
  aoReordenar,
  cabecalhoExtra,
  rodape,
  mostrarPassosDaSecao = true,
  className,
}: NavegadorPassosProps) => {
  const [editando, setEditando] = useState<{
    frameIndex: number;
    valor: string;
  } | null>(null);

  if (recolhido) {
    return aoRecolher ? (
      <button
        type="button"
        className={`lousa-steps-abrir${className ? ` ${className}` : ""}`}
        title="Mostrar seções e passos (Alt+Shift+N)"
        onClick={aoRecolher}
      >
        passos ◂
      </button>
    ) : null;
  }

  const isFlatMode = sections.length === 1 && Boolean(sections[0].isLoose);
  const secaoAtual = Math.max(
    0,
    sections.findIndex((sec) =>
      sec.passos.some((p) => p.frameIndex === indiceAtual),
    ),
  );

  const classeDoPasso = (frameIndex: number) =>
    frameIndex === indiceAtual
      ? "is-current"
      : frameIndex < indiceAtual
      ? "is-done"
      : "";

  const confirmarEdicao = () => {
    if (editando && aoRenomear && editando.valor.trim()) {
      aoRenomear(editando.frameIndex, editando.valor);
    }
    setEditando(null);
  };

  const renderPasso = (
    passo: { frameIndex: number; nome: string },
    numero: number,
  ) => (
    <li key={passo.frameIndex} className={classeDoPasso(passo.frameIndex)}>
      {editando?.frameIndex === passo.frameIndex ? (
        <input
          className="lousa-steps__input"
          autoFocus
          value={editando.valor}
          aria-label="Nome do passo"
          onChange={(e) => setEditando({ ...editando, valor: e.target.value })}
          onBlur={confirmarEdicao}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") {
              confirmarEdicao();
            } else if (e.key === "Escape") {
              setEditando(null);
            }
          }}
        />
      ) : (
        <div className="lousa-steps__item-row">
          <button
            type="button"
            title={aoRenomear ? "Duplo clique para renomear" : undefined}
            onClick={() => aoEscolher(passo.frameIndex)}
            onDoubleClick={
              aoRenomear
                ? () =>
                    setEditando({
                      frameIndex: passo.frameIndex,
                      valor: passo.nome,
                    })
                : undefined
            }
          >
            <span className="lousa-steps__num">{numero}</span>
            <span className="lousa-steps__name">{passo.nome}</span>
          </button>
          {aoReordenar && (
            <span className="lousa-steps__order-btns">
              <button
                type="button"
                className="lousa-steps__order-btn"
                title="Subir na ordem"
                aria-label="Subir na ordem"
                onClick={() => aoReordenar(passo.frameIndex, -1)}
              >
                ↑
              </button>
              <button
                type="button"
                className="lousa-steps__order-btn"
                title="Descer na ordem"
                aria-label="Descer na ordem"
                onClick={() => aoReordenar(passo.frameIndex, 1)}
              >
                ↓
              </button>
            </span>
          )}
        </div>
      )}
    </li>
  );

  return (
    <nav
      className={`lousa-steps${className ? ` ${className}` : ""}`}
      aria-label="Passos"
    >
      <BordaRabiscada />
      <div className="lousa-steps__header">
        <div className="lousa-steps__title">
          {isFlatMode ? "passos" : "seções"}
        </div>
        <div className="lousa-steps__header-actions">
          {cabecalhoExtra}
          {aoRecolher && (
            <button
              type="button"
              className="lousa-steps__recolher"
              title="Recolher (Alt+Shift+N)"
              aria-label="Recolher painel de passos"
              onClick={aoRecolher}
            >
              ▸
            </button>
          )}
        </div>
      </div>
      {sections.length === 0 ? (
        <div className="lousa-steps__vazio">nenhum passo ainda</div>
      ) : isFlatMode ? (
        <ol>{sections[0].passos.map((p, i) => renderPasso(p, i + 1))}</ol>
      ) : (
        <div className="lousa-sections">
          {sections.map((section, sIdx) => {
            const isCurrentSection = sIdx === secaoAtual;
            return (
              <div
                key={`${section.titulo}-${section.passos[0].frameIndex}`}
                className={
                  isCurrentSection
                    ? "lousa-section is-current"
                    : sIdx < secaoAtual
                    ? "lousa-section is-done"
                    : "lousa-section"
                }
              >
                <button
                  type="button"
                  className="lousa-section__header"
                  onClick={() => aoEscolher(section.passos[0].frameIndex)}
                >
                  <span className="lousa-section__badge">{section.icone}</span>
                  <span className="lousa-section__texto">
                    <span className="lousa-section__title">
                      {section.titulo}
                    </span>
                    {(!isCurrentSection || !mostrarPassosDaSecao) && (
                      <span className="lousa-section__meta">
                        {section.passos.length}{" "}
                        {section.passos.length === 1 ? "passo" : "passos"}
                      </span>
                    )}
                  </span>
                </button>
                {isCurrentSection && mostrarPassosDaSecao && (
                  <ol className="lousa-section__steps">
                    {section.passos.map((p) =>
                      renderPasso(p, p.frameIndex + 1),
                    )}
                  </ol>
                )}
              </div>
            );
          })}
        </div>
      )}
      {rodape && <div className="lousa-steps__rodape">{rodape}</div>}
    </nav>
  );
};
