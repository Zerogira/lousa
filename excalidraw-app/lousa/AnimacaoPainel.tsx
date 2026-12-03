import { useEffect, useState } from "react";

import { CaptureUpdateAction } from "@excalidraw/excalidraw";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type {
  AppState,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";

import {
  ENTRADA_OPCOES,
  SENTIDO_OPCOES,
  aplicarAnimacaoNasPecas,
  ehSeta,
  lerAnimacaoPeca,
  pecasSelecionadas,
} from "./animacaoPeca";

import "./AnimacaoPainel.scss";

import type { AnimacaoPeca, EntradaPeca, FluxoSentido } from "./animacaoPeca";

export const AnimacaoPainel = ({
  excalidrawAPI,
  onVisualizar,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI;
  onVisualizar: () => void;
}) => {
  const [pecas, setPecas] = useState<ExcalidrawElement[]>([]);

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

  if (pecas.length === 0) {
    return null;
  }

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
    <div className="lousa-animacao" role="region" aria-label="Animação">
      <div className="lousa-animacao__titulo">Animação</div>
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
    </div>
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
