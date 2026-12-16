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

import {
  ehMolduraRaizFluxograma,
  moldurasVirtuaisDoMural,
  passoAtualNoMural,
  passoDaPeca,
} from "../presentation/fluxograma";

import { NavegadorPassos } from "./NavegadorPassos";
import {
  COMPONENTES_VISUAIS,
  criarComponenteVisual,
} from "./componentesVisuais";
import { reordenarMoldura } from "./novoBloco";
import { centroDaTela, indicePassoAtual, ordenarMolduras } from "./passoAtual";
import { buildSections, renomearPasso } from "./sections";

import type { TipoComponenteVisual } from "./componentesVisuais";
import type { DirecaoBloco } from "./novoBloco";

const STORAGE_RECOLHIDO = "lousa:navegador-editor-recolhido";

const lerRecolhido = () => {
  try {
    return window.localStorage.getItem(STORAGE_RECOLHIDO) === "1";
  } catch {
    return false;
  }
};

/**
 * Molduras que o painel lista. Aula em modo fluxograma (mural): os passos são
 * virtuais, dentro de uma única moldura, então listamos esses passos em vez da
 * moldura-raiz.
 */
const molduraDoPainel = (elements: readonly ExcalidrawElement[]) => {
  const reais = ordenarMolduras(elements);
  const raiz = reais.find(ehMolduraRaizFluxograma);
  return raiz
    ? { frames: moldurasVirtuaisDoMural(raiz, elements).virtuais, raiz }
    : { frames: reais, raiz: null };
};

/** Chave que só muda quando muda o que o painel mostra (id, nome, posição ou ordem). */
const chaveDasMolduras = (frames: readonly ExcalidrawFrameElement[]) =>
  frames
    .map(
      (f) =>
        `${f.id}:${f.name ?? ""}:${Math.round(f.x)}:${Math.round(f.y)}:${
          f.customData?.ordem ?? ""
        }`,
    )
    .join("|");

/**
 * Painel de seções e passos no editor: o mesmo da apresentação, com ir até a
 * moldura, + Passo, + Seção, Apresentar daqui e renomear (duplo clique).
 */
export const NavegadorEditor = ({
  excalidrawAPI,
  onNovoPasso,
  onNovoPassoComFoco,
  onNovaSecao,
  onNovaSecaoDirecao,
  onTelaInicial,
  onSlideFinal,
  onToggleFluxo,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI;
  onNovoPasso: () => void;
  onNovoPassoComFoco?: () => void;
  onNovaSecao: () => void;
  onNovaSecaoDirecao?: (direcao: DirecaoBloco) => void;
  onTelaInicial?: () => void;
  onSlideFinal?: () => void;
  onToggleFluxo?: () => void;
}) => {
  const [frames, setFrames] = useState<ExcalidrawFrameElement[]>(
    () => molduraDoPainel(excalidrawAPI.getSceneElements()).frames,
  );
  const [mural, setMural] = useState(
    () => molduraDoPainel(excalidrawAPI.getSceneElements()).raiz !== null,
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
      const { frames: novos, raiz } = molduraDoPainel(elements);
      const chave = chaveDasMolduras(novos);
      if (chave !== chaveRef.current) {
        chaveRef.current = chave;
        setFrames(novos);
      }
      setMural(raiz !== null);
      setIndiceAtual(
        raiz
          ? passoAtualNoMural(
              elements.filter(
                (el) =>
                  !el.isDeleted &&
                  el.type !== "frame" &&
                  el.frameId === raiz.id,
              ),
              appState.selectedElementIds,
              centroDaTela(appState),
            )
          : indicePassoAtual(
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
      const elementos = excalidrawAPI.getSceneElements();
      const raiz = ordenarMolduras(elementos).find(ehMolduraRaizFluxograma);
      if (raiz) {
        // mural: seleciona e enquadra as peças que entram neste passo
        const conteudo = elementos.filter(
          (el) =>
            !el.isDeleted && el.type !== "frame" && el.frameId === raiz.id,
        );
        const doPasso = conteudo.filter((el) => passoDaPeca(el) === frameIndex);
        const alvo = doPasso.length
          ? doPasso
          : conteudo.filter((el) => passoDaPeca(el) <= frameIndex);
        if (alvo.length === 0) {
          return;
        }
        excalidrawAPI.updateScene({
          appState: {
            selectedElementIds: Object.fromEntries(
              doPasso.map((el) => [el.id, true as const]),
            ),
          },
          captureUpdate: CaptureUpdateAction.NEVER,
        });
        excalidrawAPI.scrollToContent(alvo, {
          fitToViewport: true,
          viewportZoomFactor: 0.8,
          animate: true,
        });
        return;
      }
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

  const reordenar = useCallback(
    (frameIndex: number, delta: -1 | 1) => {
      const frame = ordenarMolduras(excalidrawAPI.getSceneElements())[
        frameIndex
      ];
      if (!frame) {
        return;
      }
      const nextElements = reordenarMoldura(
        excalidrawAPI.getSceneElementsIncludingDeleted(),
        frame.id,
        delta,
      );
      excalidrawAPI.updateScene({
        elements: nextElements,
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
    },
    [excalidrawAPI],
  );

  const apresentarDaqui = useCallback(() => {
    window.location.hash = `#presentation=${indiceAtual}`;
  }, [indiceAtual]);

  const [pecasAbertas, setPecasAbertas] = useState(false);

  const inserirPeca = useCallback(
    (tipo: TipoComponenteVisual) => {
      const elementos = excalidrawAPI.getSceneElements();
      const appState = excalidrawAPI.getAppState();
      const molduras = ordenarMolduras(elementos);
      const centro = centroDaTela(appState);
      const idx = indicePassoAtual(
        molduras,
        elementos,
        appState.selectedElementIds,
        centro,
      );
      const moldura = molduras[idx];
      const dentro =
        moldura &&
        centro.x >= moldura.x &&
        centro.x <= moldura.x + moldura.width &&
        centro.y >= moldura.y &&
        centro.y <= moldura.y + moldura.height;
      const criados = criarComponenteVisual(tipo, {
        centroX: dentro || !moldura ? centro.x : moldura.x + moldura.width / 2,
        centroY: dentro || !moldura ? centro.y : moldura.y + moldura.height / 2,
        frameId: moldura?.id ?? null,
      });
      // no mural a peça entra no passo que está aberto no painel
      const novos = mural
        ? criados.map((el) => ({
            ...el,
            customData: { ...el.customData, passo: indiceAtual },
          }))
        : criados;
      // o grupo/tracejado fica atrás das demais peças; as outras entram no topo
      const lista =
        tipo === "grupo" ? [...novos, ...elementos] : [...elementos, ...novos];
      excalidrawAPI.updateScene({
        elements: lista,
        appState: {
          selectedElementIds: Object.fromEntries(
            novos.map((e) => [e.id, true as const]),
          ),
          selectedGroupIds: { [novos[0].groupIds[0]]: true },
        },
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
    },
    [excalidrawAPI, mural, indiceAtual],
  );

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
      aoRenomear={mural ? undefined : renomear}
      aoReordenar={mural ? undefined : reordenar}
      rodape={
        <>
          {!mural && (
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
            </>
          )}
          {onNovoPassoComFoco && (
            <button
              type="button"
              className="lousa-steps__acao"
              title="Passo com destaque no quadro (Alt+Shift+D)"
              onClick={onNovoPassoComFoco}
            >
              + Passo com foco
            </button>
          )}
          {onTelaInicial && (
            <button
              type="button"
              className="lousa-steps__acao"
              title="Slide de capa da aula"
              onClick={onTelaInicial}
            >
              + Capa
            </button>
          )}
          {onSlideFinal && (
            <button
              type="button"
              className="lousa-steps__acao"
              title="Slide final da aula"
              onClick={onSlideFinal}
            >
              + Final
            </button>
          )}
          {onToggleFluxo && (
            <button
              type="button"
              className="lousa-steps__acao"
              title="Liga ou desliga o pulso nas setas (Alt+Shift+F)"
              onClick={onToggleFluxo}
            >
              Fluxo na seta
            </button>
          )}
          <button
            type="button"
            className="lousa-steps__acao"
            title="Inserir uma peça pronta no passo atual"
            aria-expanded={pecasAbertas}
            onClick={() => setPecasAbertas((v) => !v)}
          >
            + Peça
          </button>
          {pecasAbertas && (
            <div className="lousa-steps__dir-row lousa-steps__pecas">
              {COMPONENTES_VISUAIS.map((c) => (
                <button
                  key={c.tipo}
                  type="button"
                  className="lousa-steps__dir-btn"
                  onClick={() => inserirPeca(c.tipo)}
                >
                  {c.rotulo}
                </button>
              ))}
            </div>
          )}
          {!mural && onNovaSecaoDirecao && (
            <div className="lousa-steps__dir-row">
              <span>2D:</span>
              {(
                [
                  { dir: "direita", icon: "→", label: "Nova seção à direita" },
                  { dir: "baixo", icon: "↓", label: "Nova seção abaixo" },
                  {
                    dir: "esquerda",
                    icon: "←",
                    label: "Nova seção à esquerda",
                  },
                  { dir: "cima", icon: "↑", label: "Nova seção acima" },
                ] as Array<{ dir: DirecaoBloco; icon: string; label: string }>
              ).map((item) => (
                <button
                  key={item.dir}
                  type="button"
                  className="lousa-steps__dir-btn"
                  title={item.label}
                  aria-label={item.label}
                  onClick={() => onNovaSecaoDirecao(item.dir)}
                >
                  {item.icon}
                </button>
              ))}
            </div>
          )}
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
