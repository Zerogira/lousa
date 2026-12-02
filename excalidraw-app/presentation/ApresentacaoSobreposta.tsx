import { useEffect, useMemo, useRef } from "react";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { ordenarMolduras } from "../lousa/passoAtual";

import { PresentationScene } from "./Presentation";

import type { AulaInfo } from "../lousa/loadAula";

/**
 * Apresentação na mesma guia: fica por cima do editor (que continua montado,
 * com desfazer, seleção e alterações não salvas) em `position: fixed`.
 * A cena é copiada do editor uma vez, ao entrar.
 */
export const ApresentacaoSobreposta = ({
  excalidrawAPI,
  passoInicial,
  telaCheia,
  onSair,
  onFrameChange,
  onSelectAula,
  currentAula,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI;
  passoInicial: number;
  telaCheia: boolean;
  onSair: (frameIndex: number) => void;
  onFrameChange?: (frameIndex: number) => void;
  onSelectAula?: (aula: AulaInfo) => void | Promise<void>;
  currentAula?: string | null;
}) => {
  // Cópia profunda, como no caminho da outra guia (BroadcastChannel): a
  // apresentação reposiciona e altera elementos, e o editor não pode ver isso.
  const cena = useMemo(
    () => ({
      elements: structuredClone(
        excalidrawAPI.getSceneElements(),
      ) as ExcalidrawElement[],
      appState: structuredClone(excalidrawAPI.getAppState()),
      files: excalidrawAPI.getFiles(),
    }),
    [excalidrawAPI],
  );
  const frames = useMemo(() => ordenarMolduras(cena.elements), [cena]);
  const telaCheiaRef = useRef(telaCheia);

  // A apresentação desliga o throttle de render; devolve o valor ao sair.
  useEffect(() => {
    const anterior = window.EXCALIDRAW_THROTTLE_RENDER;
    return () => {
      window.EXCALIDRAW_THROTTLE_RENDER = anterior;
    };
  }, []);

  // Tela cheia: pede ao entrar e sai ao fechar. Se o navegador recusar,
  // segue sem tela cheia, sem mensagem.
  useEffect(() => {
    if (telaCheiaRef.current && !document.fullscreenElement) {
      document.documentElement.requestFullscreen?.()?.catch(() => {});
    }
    return () => {
      if (document.fullscreenElement) {
        document.exitFullscreen?.()?.catch(() => {});
      }
    };
  }, []);

  // O editor por baixo ouve colar/copiar/recortar e keyup no document;
  // enquanto a apresentação estiver aberta, nada disso chega a ele.
  useEffect(() => {
    const bloquear = (e: Event) => e.stopPropagation();
    const eventos = ["paste", "copy", "cut", "keyup"] as const;
    for (const ev of eventos) {
      document.addEventListener(ev, bloquear, true);
    }
    return () => {
      for (const ev of eventos) {
        document.removeEventListener(ev, bloquear, true);
      }
    };
  }, []);

  if (frames.length === 0) {
    return null;
  }
  const inicial =
    passoInicial >= 0 && passoInicial < frames.length ? passoInicial : 0;

  return (
    <div className="lousa-apresentacao-sobreposta">
      <PresentationScene
        elements={cena.elements}
        appState={cena.appState}
        frames={frames}
        initialFrameIndex={inicial}
        files={cena.files}
        currentAula={currentAula}
        onSelectAula={onSelectAula}
        onExit={onSair}
        onFrameChange={onFrameChange}
      />
    </div>
  );
};
