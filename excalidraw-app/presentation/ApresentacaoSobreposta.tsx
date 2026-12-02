import { useEffect, useMemo, useRef, useState } from "react";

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

  // O render com throttle guarda só a última cena pedida em cada quadro, e é
  // um só para as duas instâncias do Excalidraw (editor e apresentação): um
  // render do editor no mesmo quadro descartava o da apresentação e o passo
  // ficava em branco. Desliga antes de a apresentação montar; devolve ao sair.
  const [throttleAnterior] = useState(() => {
    const anterior = window.EXCALIDRAW_THROTTLE_RENDER;
    window.EXCALIDRAW_THROTTLE_RENDER = false;
    return anterior;
  });
  useEffect(() => {
    window.EXCALIDRAW_THROTTLE_RENDER = false;
    return () => {
      window.EXCALIDRAW_THROTTLE_RENDER = throttleAnterior;
    };
  }, [throttleAnterior]);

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
