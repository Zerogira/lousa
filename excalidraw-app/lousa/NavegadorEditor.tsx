import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import { newElementWith } from "@excalidraw/element";

import type {
  ExcalidrawElement,
  ExcalidrawFrameElement,
} from "@excalidraw/element/types";
import type {
  AppState,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";

import { NavegadorPassos } from "./NavegadorPassos";
import { centroDaTela, indicePassoAtual, ordenarMolduras } from "./passoAtual";
import { buildSections, renomearPasso } from "./sections";

const STORAGE_RECOLHIDO = "lousa:navegador-editor-recolhido";

const lerRecolhido = () => {
  try {
    return window.localStorage.getItem(STORAGE_RECOLHIDO) === "1";
  } catch {
    return false;
  }
};

/** Chave que só muda quando muda o que o painel mostra (id, nome e y). */
const chaveDasMolduras = (frames: readonly ExcalidrawFrameElement[]) =>
  frames.map((f) => `${f.id}:${f.name ?? ""}:${Math.round(f.y)}`).join("|");

/**
 * Painel de seções e passos no editor: o mesmo da apresentação, com ir até a
 * moldura, + Passo, + Seção, Apresentar daqui e renomear (duplo clique).
 */
export const NavegadorEditor = ({
  excalidrawAPI,
  onNovoPasso,
  onNovaSecao,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI;
  onNovoPasso: () => void;
  onNovaSecao: () => void;
}) => {
  const [frames, setFrames] = useState<ExcalidrawFrameElement[]>(() =>
    ordenarMolduras(excalidrawAPI.getSceneElements()),
  );
  const [indiceAtual, setIndiceAtual] = useState(0);
  const [bibliotecaAberta, setBibliotecaAberta] = useState(false);
  const [recolhido, setRecolhido] = useState(lerRecolhido);
  const chaveRef = useRef(chaveDasMolduras(frames));

  // onChange dispara a cada movimento do mouse: junta tudo num quadro só e
  // recalcula a lista apenas quando as molduras mudam.
  useEffect(() => {
    let raf: number | null = null;
    let ultimo: {
      elements: readonly ExcalidrawElement[];
      appState: AppState;
    } | null = null;

    const atualizar = () => {
      raf = null;
      if (!ultimo) {
        return;
      }
      const { elements, appState } = ultimo;
      const novos = ordenarMolduras(elements);
      const chave = chaveDasMolduras(novos);
      if (chave !== chaveRef.current) {
        chaveRef.current = chave;
        setFrames(novos);
      }
      setIndiceAtual(
        indicePassoAtual(
          novos,
          elements,
          appState.selectedElementIds,
          centroDaTela(appState),
        ),
      );
      setBibliotecaAberta(appState.openSidebar !== null);
    };

    const unsubscribe = excalidrawAPI.onChange((elements, appState) => {
      ultimo = { elements, appState };
      if (raf === null) {
        raf = window.requestAnimationFrame(atualizar);
      }
    });
    ultimo = {
      elements: excalidrawAPI.getSceneElementsIncludingDeleted(),
      appState: excalidrawAPI.getAppState(),
    };
    atualizar();
    return () => {
      unsubscribe();
      if (raf !== null) {
        window.cancelAnimationFrame(raf);
      }
    };
  }, [excalidrawAPI]);

  const alternarRecolhido = useCallback(() => {
    setRecolhido((v) => {
      const next = !v;
      try {
        window.localStorage.setItem(STORAGE_RECOLHIDO, next ? "1" : "0");
      } catch {
        // sem localStorage: vale só nesta visita
      }
      return next;
    });
  }, []);

  // Alt+Shift+N recolhe/mostra (P, F, E, L e D já são ferramentas do editor).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.altKey &&
        e.shiftKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        e.code === "KeyN" &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        e.preventDefault();
        alternarRecolhido();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [alternarRecolhido]);

  const sections = useMemo(() => buildSections(frames), [frames]);

  const irPara = useCallback(
    (frameIndex: number) => {
      const frame = ordenarMolduras(excalidrawAPI.getSceneElements())[
        frameIndex
      ];
      if (!frame) {
        return;
      }
      excalidrawAPI.updateScene({
        appState: { selectedElementIds: { [frame.id]: true } },
        captureUpdate: CaptureUpdateAction.NEVER,
      });
      excalidrawAPI.scrollToContent(frame, {
        fitToViewport: true,
        viewportZoomFactor: 0.9,
        animate: true,
      });
    },
    [excalidrawAPI],
  );

  const renomear = useCallback(
    (frameIndex: number, novoNome: string) => {
      const frame = ordenarMolduras(excalidrawAPI.getSceneElements())[
        frameIndex
      ];
      if (!frame) {
        return;
      }
      const nome = renomearPasso(frame.name ?? "", novoNome);
      if (nome === frame.name) {
        return;
      }
      excalidrawAPI.updateScene({
        elements: excalidrawAPI
          .getSceneElementsIncludingDeleted()
          .map((el) =>
            el.id === frame.id ? newElementWith(frame, { name: nome }) : el,
          ),
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
    },
    [excalidrawAPI],
  );

  const apresentarDaqui = useCallback(() => {
    window.location.hash = `#presentation=${indiceAtual}`;
  }, [indiceAtual]);

  // Não cobre a biblioteca (nem outra barra lateral) do Excalidraw.
  if (bibliotecaAberta) {
    return null;
  }

  return (
    <NavegadorPassos
      className="lousa-steps--editor"
      sections={sections}
      indiceAtual={indiceAtual}
      aoEscolher={irPara}
      recolhido={recolhido}
      aoRecolher={alternarRecolhido}
      aoRenomear={renomear}
      rodape={
        <>
          <button
            type="button"
            className="lousa-steps__acao"
            title="Novo passo (Alt+Shift+P)"
            onClick={onNovoPasso}
          >
            + Passo
          </button>
          <button
            type="button"
            className="lousa-steps__acao"
            title="Nova seção (Alt+Shift+S)"
            onClick={onNovaSecao}
          >
            + Seção
          </button>
          {frames.length > 0 && (
            <button
              type="button"
              className="lousa-steps__acao lousa-steps__acao--principal"
              title="Apresentar a partir do passo atual"
              onClick={apresentarDaqui}
            >
              Apresentar daqui
            </button>
          )}
        </>
      }
    />
  );
};
