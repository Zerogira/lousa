import clsx from "clsx";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import { ToolButton } from "@excalidraw/excalidraw/components/ToolButton";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type {
  AppState,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";

import {
  ENTRADA_OPCOES,
  SENTIDO_OPCOES,
  aplicarAnimacaoNasPecas,
  animacaoDisponivel,
  ehSeta,
  lerAnimacaoPeca,
  pecasSelecionadas,
} from "./animacaoPeca";

import { BordaRabiscada } from "./BordaRabiscada";
import "./AnimacaoPainel.scss";

import type { AnimacaoPeca, EntradaPeca, FluxoSentido } from "./animacaoPeca";

const iconeAnimacao = (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
    <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
  </svg>
);

/**
 * Botão "Animação" na barra de ferramentas do Excalidraw (vertical, antes de
 * "mais ferramentas"), via a prop renderToolbarExtra.
 * Abre um menu com o mesmo visual dos outros; desabilitado sem peça
 * selecionada. Fecha com Esc, clique fora ou quando a seleção some.
 */
export const AnimacaoMenu = ({
  excalidrawAPI,
  onVisualizar,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI;
  onVisualizar: () => void;
}) => {
  const [pecas, setPecas] = useState<ExcalidrawElement[]>([]);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let raf = 0;
    const onChange = (
      elements: readonly ExcalidrawElement[],
      appState: AppState,
    ) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        setPecas(pecasSelecionadas(elements, appState.selectedElementIds));
      });
    };
    const unsub = excalidrawAPI.onChange(onChange);
    onChange(excalidrawAPI.getSceneElements(), excalidrawAPI.getAppState());
    return () => {
      cancelAnimationFrame(raf);
      unsub();
    };
  }, [excalidrawAPI]);

  const habilitado = animacaoDisponivel(pecas);

  useEffect(() => {
    if (!habilitado) {
      setOpen(false);
    }
  }, [habilitado]);

  // Abre ao lado da barra e do painel de propriedades (sem cobri-lo),
  // alinhado por baixo com o botão e crescendo para cima.
  const [posicao, setPosicao] = useState<React.CSSProperties>({});
  useLayoutEffect(() => {
    if (!open || !containerRef.current) {
      return;
    }
    const botao = containerRef.current.getBoundingClientRect();
    const propriedades = document
      .querySelector(".App-menu__left")
      ?.getBoundingClientRect();
    const esquerda = Math.max(botao.right, propriedades?.right ?? 0) + 10;
    setPosicao({
      left: esquerda,
      bottom: Math.max(8, window.innerHeight - botao.bottom),
      maxHeight: Math.max(200, botao.bottom - 16),
    });
  }, [open, pecas]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const fora = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", fora, true);
    document.addEventListener("keydown", tecla, true);
    return () => {
      document.removeEventListener("pointerdown", fora, true);
      document.removeEventListener("keydown", tecla, true);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="lousa-animacao-menu">
      <ToolButton
        type="button"
        className={clsx("Shape", "lousa-animacao-menu__botao", {
          "is-open": open,
        })}
        icon={iconeAnimacao}
        title={
          habilitado ? "Animação" : "Animação (selecione uma ou mais peças)"
        }
        aria-label="Animação"
        data-testid="toolbar-lousa-animacao"
        selected={open}
        disabled={!habilitado}
        onClick={() => setOpen((v) => !v)}
      />
      {open && habilitado && (
        <div
          className="lousa-config__panel lousa-animacao lousa-animacao-menu__painel"
          role="dialog"
          aria-label="Animação das peças selecionadas"
          style={posicao}
        >
          <BordaRabiscada />
          <AnimacaoCampos
            excalidrawAPI={excalidrawAPI}
            pecas={pecas}
            onVisualizar={() => {
              setOpen(false);
              onVisualizar();
            }}
          />
        </div>
      )}
    </div>
  );
};

const AnimacaoCampos = ({
  excalidrawAPI,
  pecas,
  onVisualizar,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI;
  pecas: ExcalidrawElement[];
  onVisualizar: () => void;
}) => {
  const valores = lerAnimacaoPeca(pecas[0]);
  const mostraFluxo = pecas.every(ehSeta);

  const aplicar = (patch: Parameters<typeof aplicarAnimacaoNasPecas>[2]) => {
    const ids = Object.fromEntries(pecas.map((el) => [el.id, true]));
    excalidrawAPI.updateScene({
      elements: aplicarAnimacaoNasPecas(
        excalidrawAPI.getSceneElementsIncludingDeleted(),
        ids,
        patch,
      ),
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
  };

  return (
    <>
      <div className="lousa-config__section-title">
        Animação
        {pecas.length > 1 ? ` (${pecas.length} peças)` : ""}
      </div>
      <div className="lousa-animacao__label">Entrada</div>
      <div className="lousa-animacao__pills">
        {ENTRADA_OPCOES.map((op) => (
          <button
            key={op.value}
            type="button"
            className={
              valores.entrada === op.value
                ? "lousa-animacao__pill is-active"
                : "lousa-animacao__pill"
            }
            onClick={() => aplicar({ entrada: op.value as EntradaPeca })}
          >
            {op.label}
          </button>
        ))}
      </div>
      <div className="lousa-animacao__label">Ordem</div>
      <div className="lousa-animacao__ordem">
        <button
          type="button"
          className="lousa-animacao__pill"
          aria-label="ordem anterior"
          onClick={() => aplicar({ ordem: Math.max(0, valores.ordem - 1) })}
        >
          −
        </button>
        <span>{valores.ordem || "—"}</span>
        <button
          type="button"
          className="lousa-animacao__pill"
          aria-label="próxima ordem"
          onClick={() => aplicar({ ordem: valores.ordem + 1 })}
        >
          +
        </button>
      </div>
      <label className="lousa-animacao__check">
        <input
          type="checkbox"
          checked={valores.foco}
          onChange={(e) => aplicar({ foco: e.target.checked })}
        />
        Destaque (foco)
      </label>
      {mostraFluxo && <FluxoCampos valores={valores} aplicar={aplicar} />}
      <button
        type="button"
        className="lousa-animacao__ver"
        onClick={onVisualizar}
      >
        Visualizar passo
      </button>
    </>
  );
};

const FluxoCampos = ({
  valores,
  aplicar,
}: {
  valores: AnimacaoPeca;
  aplicar: (patch: Parameters<typeof aplicarAnimacaoNasPecas>[2]) => void;
}) => (
  <>
    <label className="lousa-animacao__check">
      <input
        type="checkbox"
        checked={valores.fluxo.ligado}
        onChange={(e) => aplicar({ fluxo: { ligado: e.target.checked } })}
      />
      Fluxo
    </label>
    {valores.fluxo.ligado && (
      <>
        <div className="lousa-animacao__label">Cor do fluxo</div>
        <input
          type="color"
          className="lousa-animacao__cor"
          value={valores.fluxo.cor}
          onChange={(e) => aplicar({ fluxo: { cor: e.target.value } })}
          aria-label="Cor do fluxo"
        />
        <div className="lousa-animacao__label">Velocidade</div>
        <input
          type="number"
          className="lousa-animacao__num"
          min={40}
          max={400}
          step={20}
          value={valores.fluxo.velocidade}
          onChange={(e) =>
            aplicar({ fluxo: { velocidade: Number(e.target.value) || 160 } })
          }
          aria-label="Velocidade do fluxo"
        />
        <div className="lousa-animacao__label">Sentido</div>
        <div className="lousa-animacao__pills">
          {SENTIDO_OPCOES.map((op) => (
            <button
              key={op.value}
              type="button"
              className={
                valores.fluxo.sentido === op.value
                  ? "lousa-animacao__pill is-active"
                  : "lousa-animacao__pill"
              }
              onClick={() =>
                aplicar({ fluxo: { sentido: op.value as FluxoSentido } })
              }
            >
              {op.label}
            </button>
          ))}
        </div>
      </>
    )}
  </>
);
