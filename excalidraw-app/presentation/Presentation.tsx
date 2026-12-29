import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Excalidraw } from "@excalidraw/excalidraw";
import { KEYS, supportsResizeObserver } from "@excalidraw/common";
import { isInitializedImageElement } from "@excalidraw/element/typeChecks";

import type {
  AppState,
  BinaryFiles,
  ExcalidrawImperativeAPI,
  NormalizedZoomValue,
} from "@excalidraw/excalidraw/types";
import type {
  ExcalidrawElement,
  ExcalidrawFrameElement,
  FileId,
} from "@excalidraw/element/types";

import { LocalData } from "../data/LocalData";
import { appLangCodeAtom } from "../app-language/language-state";
import { useAtomValue } from "../app-jotai";
import { updateStaleImageStatuses } from "../data/FileManager";
import { AulasMenu } from "../lousa/AulasMenu";
import { desenharCaminhoNoCanvas } from "../lousa/CaminhoOverlay";
import { resolverLousaConfig, salvarConfigLocal } from "../lousa/config";
import {
  aplicarTemaNoDocumento,
  estiloPontilhado,
  obterTema,
  proximoTema,
} from "../lousa/temas";
import { loadAulaFromUrl } from "../lousa/loadAula";
import { MarkdownSimples } from "../lousa/markdownSimples";
import { lerMaterialDaAula, lerTextoDoMaterial } from "../lousa/material";
import { ordenarMolduras } from "../lousa/passoAtual";
import { buildSections } from "../lousa/sections";
import { NavegadorPassos } from "../lousa/NavegadorPassos";

import {
  ArrowLeft,
  ArrowRight,
  ArrowRightToLine,
  BookOpen,
  Eraser,
  MousePointer2,
  Palette,
  Pencil,
  RectangleHorizontal,
  Smartphone,
  Type,
  X,
} from "../lousa/lontra-icons";

import {
  CamadaEfeitos,
  cenaParaTela,
  prefersReducedMotion,
  telaParaCena,
} from "./efeitos/camada";
import {
  CORES_CANETA,
  criarEfeitoCaneta,
  filtrarLasersExpirados,
  riscoAcertouPonto,
} from "./efeitos/caneta";
import { prepareChalkEffect } from "./efeitos/chalkDraw";
import { criarEfeitoFluxo } from "./efeitos/fluxo";
import { criarEfeitoPulso } from "./efeitos/pulso";
import {
  aplicarFocoDoPasso,
  caixaCameraDoPasso,
  expandirFluxograma,
  zoomMaximoDaMoldura,
} from "./fluxograma";
import {
  criarLinhaDoTempo,
  estadoNoInstante,
  resolverVelocidade,
} from "./linhaDoTempo";
import { encontrarAlvoNavegacao } from "./navegadorSlide";
import { calcularCameraQuadroInteiro } from "./quadroInteiro";
import { ehChromeApresentacao } from "./chromeApresentacao";
import { QrCode } from "./TelaControle";
import { linkDoControle, partesDoNome, passoDoDeslize } from "./controleRemoto";
import { useVinculo, vinculo } from "./vinculoCelular";
import { aulaDoSite, centroDaCamera } from "./controleRemoto";
import { buildElementMap, getPositionedElementsForFrame } from "./visibilidade";

import "./Presentation.scss";
import "./TelaControle.scss";

import type {
  CanetaRenderEntry,
  EstiloCaneta,
  FerramentaCaneta,
  RiscoCaneta,
} from "./efeitos/caneta";
import type { ChalkEffectController } from "./efeitos/chalkDraw";
import type {
  CameraEspelho,
  ComandoControle,
  TracoCelular,
} from "./controleRemoto";
import type { LinhaDoTempo } from "./linhaDoTempo";

import type { LousaConfig } from "../lousa/config";
import type { AulaInfo } from "../lousa/loadAula";

const RE_PRESENTATION_LINK = /^#presentation=(\d+)$/;
const BOARD_TRANSITION_MS = 550;
const STEPS_PANEL_WIDTH = 260;

const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

const computeBoardBounds = (
  frames: ExcalidrawFrameElement[],
  elements: ExcalidrawElement[],
) => {
  const targets =
    frames.length > 0 ? frames : elements.filter((el) => !el.isDeleted);
  if (targets.length === 0) {
    return { minX: 0, minY: 0, width: 1200, height: 700 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const el of targets) {
    minX = Math.min(minX, el.x);
    minY = Math.min(minY, el.y);
    maxX = Math.max(maxX, el.x + el.width);
    maxY = Math.max(maxY, el.y + el.height);
  }
  return {
    minX,
    minY,
    width: Math.max(maxX - minX, 1),
    height: Math.max(maxY - minY, 1),
  };
};

const cameraForBox = (
  box: { minX: number; minY: number; width: number; height: number },
  vpW: number,
  vpH: number,
  paddingFactor: number,
  maxZoom?: number,
) => {
  const zoom = Math.min(
    (vpW * paddingFactor) / box.width,
    (vpH * paddingFactor) / box.height,
    maxZoom ?? Infinity,
  );
  const scrollX = (vpW / zoom - box.width) / 2 - box.minX;
  const scrollY = (vpH / zoom - box.height) / 2 - box.minY;
  return { zoom, scrollX, scrollY };
};

export const isPresentationLink = (link: string) => {
  const hash = new URL(link).hash;
  return RE_PRESENTATION_LINK.test(hash);
};

export const getFrameIndexFromLink = (link: string) => {
  const hash = new URL(link).hash;
  const match = hash.match(RE_PRESENTATION_LINK);
  if (!match) {
    throw new Error("Invalid match");
  }
  return parseInt(match[1]);
};

export function PresentationScene(props: {
  elements: ExcalidrawElement[];
  appState: Readonly<AppState>;
  frames: ExcalidrawFrameElement[];
  initialFrameIndex?: number;
  files?: BinaryFiles | null;
  currentAula?: string | null;
  onSelectAula?: (aula: AulaInfo) => void | Promise<void>;
  /** Sair da apresentação (Esc ou botão "Sair"), com o passo atual. */
  onExit?: (frameIndex: number) => void;
  /** Avisa a cada troca de passo (usado para centralizar o editor ao sair). */
  onFrameChange?: (frameIndex: number) => void;
}) {
  const {
    appState,
    elements: elementsProp,
    frames: framesProp,
    initialFrameIndex = 0,
    files,
    currentAula,
    onSelectAula,
    onExit,
    onFrameChange,
  } = props;
  // Modo fluxograma: a moldura-raiz vira uma moldura virtual por passo
  const {
    elements,
    frames,
    fluxo: modoFluxograma,
  } = useMemo(
    () => expandirFluxograma(elementsProp, framesProp),
    [elementsProp, framesProp],
  );
  // O idioma do i18n é global: sem langCode, a apresentação trocaria o
  // editor (que fica por baixo) para inglês.
  const langCode = useAtomValue(appLangCodeAtom);
  const onExitRef = useRef(onExit);
  onExitRef.current = onExit;
  const [loadedInitialFrame, setLoadedInitialFrame] = useState(false);
  const [frameIndex, setFrameIndex] = useState(initialFrameIndex);
  const [fullBoard, setFullBoard] = useState(false);
  const [isTransitioningBoard, setIsTransitioningBoard] = useState(false);
  const [lousaConfig, setLousaConfig] = useState<LousaConfig>(() =>
    resolverLousaConfig(elements),
  );
  const material = useMemo(() => lerMaterialDaAula(elements), [elements]);
  const textoDoMaterial = useMemo(
    () => lerTextoDoMaterial(elements),
    [elements],
  );
  const [mostrarMaterial, setMostrarMaterial] = useState(false);
  const mostrarMaterialRef = useRef(mostrarMaterial);
  mostrarMaterialRef.current = mostrarMaterial;
  const tema = obterTema(lousaConfig.tema);
  const pontilhadoRef = useRef<HTMLDivElement>(null);
  const temaRef = useRef(tema);
  temaRef.current = tema;
  // O pontilhado acompanha pan e zoom: lê a câmera do Excalidraw a cada mudança
  const atualizarPontilhado = useCallback(
    (st: { scrollX: number; scrollY: number; zoom: { value: number } }) => {
      const el = pontilhadoRef.current;
      if (!el) {
        return;
      }
      const estilo = estiloPontilhado(
        temaRef.current,
        st.scrollX,
        st.scrollY,
        st.zoom.value,
      );
      el.style.backgroundImage = estilo.backgroundImage;
      el.style.backgroundSize = estilo.backgroundSize;
      el.style.backgroundPosition = estilo.backgroundPosition;
    },
    [],
  );
  useEffect(() => {
    aplicarTemaNoDocumento(tema);
  }, [tema]);
  const [showSteps, setShowSteps] = useState(() => lousaConfig.painelPassos);
  const [showBar, setShowBar] = useState(() => lousaConfig.barraBaixo);
  const [focusEnabled, setFocusEnabled] = useState(() => lousaConfig.destaque);
  const [subStep, setSubStep] = useState({ current: 0, total: 0 });
  const [ferramenta, setFerramenta] = useState<FerramentaCaneta>("apontar");
  const [estiloCaneta, setEstiloCaneta] = useState<EstiloCaneta>("giz");
  const [corCaneta, setCorCaneta] = useState<string>(CORES_CANETA[0].hex);
  const [showStyleMenu, setShowStyleMenu] = useState(false);
  const [isHoveringNavTarget, setIsHoveringNavTarget] = useState(false);
  const lastNavMoveTsRef = useRef(0);
  const ferramentaRef = useRef(ferramenta);
  ferramentaRef.current = ferramenta;
  const showStyleMenuRef = useRef(showStyleMenu);
  showStyleMenuRef.current = showStyleMenu;
  const strokesByStepRef = useRef<Map<number, RiscoCaneta[]>>(new Map());
  const activeStrokeRef = useRef<{
    stepIdx: number;
    risco: RiscoCaneta;
  } | null>(null);
  const isErasingRef = useRef(false);
  // Enter/Esc/blur podem chegar em sequência: só o primeiro fecha a caixa
  const textoFechadoRef = useRef(true);
  const [textoLive, setTextoLive] = useState<{
    stepIdx: number;
    x: number;
    y: number;
    telaX: number;
    telaY: number;
  } | null>(null);
  const frameIndexRef = useRef(frameIndex);
  frameIndexRef.current = frameIndex;
  // O editor tem uma moldura só no modo fluxograma: o passo vira 0 para ele
  const indiceParaEditor = (idx: number) => (modoFluxograma ? 0 : idx);
  useEffect(() => {
    onFrameChange?.(modoFluxograma ? 0 : frameIndex);
  }, [frameIndex, modoFluxograma, onFrameChange]);
  const fullBoardRef = useRef(fullBoard);
  fullBoardRef.current = fullBoard;
  const prevStepCamRef = useRef<{
    scrollX: number;
    scrollY: number;
    zoom: number;
  } | null>(null);
  const stepCamAnimRef = useRef<number | null>(null);
  const isSectionSlidingRef = useRef(false);
  // → ou ← no meio do deslize entre seções conclui o deslize na hora
  const pularDeslizeRef = useRef(false);
  const boardAnimRef = useRef<number | null>(null);
  const animRafRef = useRef<number | null>(null);
  const isAnimatingRef = useRef(false);
  const timelineRef = useRef<LinhaDoTempo | null>(null);
  const revealedCountRef = useRef(0);
  const chalkControllerRef = useRef<ChalkEffectController | null>(null);
  const effectsCanvasRef = useRef<HTMLCanvasElement>(null);
  const camadaRef = useRef<CamadaEfeitos | null>(null);

  const [excalidrawAPI, setExcalidrawAPI] =
    useState<ExcalidrawImperativeAPI | null>(null);

  // troca de tema: repinta o pontilhado com a câmera atual
  useEffect(() => {
    if (excalidrawAPI) {
      atualizarPontilhado(excalidrawAPI.getAppState());
    }
  }, [atualizarPontilhado, excalidrawAPI, tema]);

  // Presentation div observer to know by how much we need to zoom in
  const presentationSceneDiv = useRef<HTMLDivElement>(null);
  const [presentationWidth, setPresentationWidth] = useState(1);
  const [presentationHeight, setPresentationHeight] = useState(1);

  useEffect(() => {
    if (!excalidrawAPI || !effectsCanvasRef.current) {
      return;
    }
    const camada = CamadaEfeitos.fromExcalidrawAPI(
      effectsCanvasRef.current,
      excalidrawAPI,
    );
    camada.resize(presentationWidth, presentationHeight);
    camadaRef.current = camada;
    return () => {
      camada.clear();
      camadaRef.current = null;
    };
  }, [excalidrawAPI]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    camadaRef.current?.resize(presentationWidth, presentationHeight);
  }, [presentationWidth, presentationHeight]);
  const canvasViewportWidth = showSteps
    ? Math.max(320, presentationWidth - STEPS_PANEL_WIDTH)
    : presentationWidth;
  const stepCamera = useMemo(() => {
    const currentFrame = frames[frameIndex];
    const frameEls = getPositionedElementsForFrame(currentFrame, elements);
    const box = caixaCameraDoPasso(currentFrame, frameEls);
    return cameraForBox(
      box,
      canvasViewportWidth,
      presentationHeight,
      0.92,
      zoomMaximoDaMoldura(currentFrame),
    );
  }, [canvasViewportWidth, elements, frameIndex, frames, presentationHeight]);

  const stopActiveTimeline = useCallback(() => {
    if (animRafRef.current !== null) {
      cancelAnimationFrame(animRafRef.current);
      animRafRef.current = null;
    }
    isAnimatingRef.current = false;
    camadaRef.current?.remove("lousa-fluxo");
    camadaRef.current?.remove("lousa-pulso");
    if (chalkControllerRef.current) {
      chalkControllerRef.current.finish();
      camadaRef.current?.remove(chalkControllerRef.current.effect.id);
      chalkControllerRef.current = null;
    }
  }, []);

  const syncFlowEffects = useCallback(
    (visibleElements: readonly ExcalidrawElement[]) => {
      const camada = camadaRef.current;
      if (!camada) {
        return;
      }
      camada.remove("lousa-fluxo");
      camada.remove("lousa-pulso");
      if (lousaConfig.fluxo) {
        const efeito = criarEfeitoFluxo(visibleElements);
        if (efeito) {
          camada.add(efeito);
        }
      }
      const pulso = criarEfeitoPulso(visibleElements);
      if (pulso) {
        camada.add(pulso);
      }
    },
    [lousaConfig.fluxo],
  );

  const finishCurrentAnimation = useCallback(() => {
    if (!excalidrawAPI || !timelineRef.current) {
      stopActiveTimeline();
      return;
    }
    const tl = timelineRef.current;
    stopActiveTimeline();
    const state = estadoNoInstante(
      tl,
      tl.totalAutoDurationMs + 10_000,
      tl.revelar === "clique" ? revealedCountRef.current : undefined,
    );
    excalidrawAPI.updateScene({ elements: state.elements });
    syncFlowEffects(state.elements);
  }, [excalidrawAPI, stopActiveTimeline, syncFlowEffects]);

  const runTimelineLoop = useCallback(
    async (tl: LinhaDoTempo, revealedCount?: number) => {
      if (!excalidrawAPI) {
        return;
      }
      stopActiveTimeline();
      timelineRef.current = tl;
      // Mostra já o começo do passo: enquanto o giz é preparado (pode levar
      // perto de 1 s), a tela não pode ficar com o passo inteiro.
      excalidrawAPI.updateScene({
        elements: estadoNoInstante(tl, 0, revealedCount).elements,
      });

      const gizElements =
        tl.revelar === "clique"
          ? revealedCount && revealedCount > 0
            ? tl.groups[revealedCount - 1]?.items
                .filter((it) => it.entrada === "giz")
                .map((it) => it.element) ?? []
            : []
          : tl.groups
              .flatMap((g) => g.items)
              .filter((it) => it.entrada === "giz")
              .map((it) => it.element);

      if (gizElements.length > 0 && camadaRef.current) {
        const currentFrame = frames[frameIndex];
        const controller = await prepareChalkEffect({
          addedElements: gizElements,
          appState,
          files,
          frameWidth: currentFrame.width,
          frameHeight: currentFrame.height,
        });
        if (controller) {
          chalkControllerRef.current = controller;
          camadaRef.current.add(controller.effect);
        }
      }

      isAnimatingRef.current = true;
      let startTs: number | null = null;

      const tick = (ts: number) => {
        if (startTs === null) {
          startTs = ts;
        }
        const elapsed = ts - startTs;
        const state = estadoNoInstante(tl, elapsed, revealedCount);
        excalidrawAPI.updateScene({ elements: state.elements });
        chalkControllerRef.current?.setProgress(state.gizProgress);

        const doneForClick =
          tl.revelar === "clique" &&
          (revealedCount === 0
            ? elapsed >= tl.moveDurationMs
            : state.done ||
              elapsed >= (tl.groups[(revealedCount ?? 1) - 1]?.endMs ?? 400));

        if (state.done || doneForClick) {
          stopActiveTimeline();
          const finalState = estadoNoInstante(
            tl,
            tl.totalAutoDurationMs + 10_000,
            revealedCount,
          );
          excalidrawAPI.updateScene({ elements: finalState.elements });
          syncFlowEffects(finalState.elements);
          return;
        }
        animRafRef.current = requestAnimationFrame(tick);
      };

      animRafRef.current = requestAnimationFrame(tick);
    },
    [
      appState,
      excalidrawAPI,
      files,
      frameIndex,
      frames,
      stopActiveTimeline,
      syncFlowEffects,
    ],
  );

  const renderFrame = useCallback(
    async (newFrameIndex: number) => {
      if (!excalidrawAPI) {
        return;
      }
      stopActiveTimeline();

      const newFrame = frames[newFrameIndex];
      const currentFrame = frames[frameIndex];

      const oldFrameElements = aplicarFocoDoPasso(
        currentFrame,
        getPositionedElementsForFrame(currentFrame, elements),
        focusEnabled,
      );
      const newFrameElements = aplicarFocoDoPasso(
        newFrame,
        getPositionedElementsForFrame(newFrame, elements),
        focusEnabled,
      );

      const oldElementsMap = buildElementMap(oldFrameElements);
      const newElementsMap = buildElementMap(newFrameElements);

      if (newFrameIndex === frameIndex) {
        setFrameIndex(newFrameIndex);
        setSubStep({ current: 0, total: 0 });
        const initialEls = Array.from(newElementsMap.values());
        excalidrawAPI.updateScene({
          elements: initialEls,
        });
        syncFlowEffects(initialEls);
        return;
      }

      const useChalkDraw =
        lousaConfig.giz &&
        Boolean(
          newFrame.customData?.chalkDraw ??
            (appState as Record<string, any>).chalkDraw,
        );
      const frameAnim = (newFrame.customData?.anim ?? {}) as Record<
        string,
        any
      >;
      const lousaCfg = (frames[0]?.customData?.lousa ?? {}) as Record<
        string,
        any
      >;
      const entradaPadrao =
        frameAnim.entrada ?? (useChalkDraw ? "giz" : "surgir");
      const revelar = frameAnim.revelar ?? lousaCfg.revelar ?? "auto";
      const velocidade = resolverVelocidade(
        newFrame.customData?.velocidade ?? lousaConfig.velocidade,
      );

      const allSections = buildSections(frames);
      const isFlat =
        allSections.length === 1 && Boolean(allSections[0].isLoose);
      const oldSecIdx = allSections.findIndex((sec) =>
        sec.passos.some((p) => p.frameIndex === frameIndex),
      );
      const newSecIdx = allSections.findIndex((sec) =>
        sec.passos.some((p) => p.frameIndex === newFrameIndex),
      );
      // No fluxograma o quadro é um só: a câmera percorre o mesmo canvas
      const deslizaEntreSecoes =
        !modoFluxograma &&
        !isFlat &&
        !fullBoard &&
        oldSecIdx !== newSecIdx &&
        lousaConfig.animacoes &&
        !prefersReducedMotion();

      // Ao deslizar para outra seção, o passo novo começa vazio e tudo entra
      // em ordem (título, depois as peças), sem herdar peças do passo antigo.
      const tl = criarLinhaDoTempo(
        deslizaEntreSecoes ? new Map() : oldElementsMap,
        newElementsMap,
        {
          entradaPadrao,
          intervalo: frameAnim.intervalo,
          duracao: frameAnim.duracao,
          velocidade,
          revelar,
          reducedMotion: !lousaConfig.animacoes ? true : undefined,
          semOrdemPrimeiro: deslizaEntreSecoes,
        },
      );

      // Como o passo novo começa (antes da animação): usado no deslize entre
      // seções, para não mostrar o passo inteiro e depois apagar.
      const elementosIniciais = estadoNoInstante(
        tl,
        0,
        tl.revelar === "clique" && tl.groups.length > 0 ? 0 : undefined,
      ).elements;

      if (deslizaEntreSecoes) {
        isSectionSlidingRef.current = true;
        const fromBox = caixaCameraDoPasso(
          currentFrame,
          getPositionedElementsForFrame(currentFrame, elements),
        );
        const toBox = caixaCameraDoPasso(
          newFrame,
          getPositionedElementsForFrame(newFrame, elements),
        );
        const fromCam = cameraForBox(
          {
            minX: currentFrame.x + fromBox.minX,
            minY: currentFrame.y + fromBox.minY,
            width: fromBox.width,
            height: fromBox.height,
          },
          canvasViewportWidth,
          presentationHeight,
          0.92,
        );
        const toCam = cameraForBox(
          {
            minX: newFrame.x + toBox.minX,
            minY: newFrame.y + toBox.minY,
            width: toBox.width,
            height: toBox.height,
          },
          canvasViewportWidth,
          presentationHeight,
          0.92,
        );
        const oldOnBoard = oldFrameElements.map((e) => ({
          ...e,
          x: e.x + currentFrame.x,
          y: e.y + currentFrame.y,
        }));
        const newOnBoard = elementosIniciais.map((e) => ({
          ...e,
          x: e.x + newFrame.x,
          y: e.y + newFrame.y,
        }));
        const combinedOnBoard = [...oldOnBoard, ...newOnBoard].sort((a, b) => {
          const ia = a.index ?? "";
          const ib = b.index ?? "";
          return ia < ib ? -1 : ia > ib ? 1 : 0;
        });
        excalidrawAPI.updateScene({
          elements: combinedOnBoard,
          appState: {
            scrollX: fromCam.scrollX,
            scrollY: fromCam.scrollY,
            zoom: { value: fromCam.zoom as NormalizedZoomValue },
          },
        });
        pularDeslizeRef.current = false;
        await new Promise<void>((resolve) => {
          let slideStart: number | null = null;
          const slideTick = (ts: number) => {
            if (slideStart === null) {
              slideStart = ts;
            }
            const raw = pularDeslizeRef.current
              ? 1
              : Math.min(
                  1,
                  (ts - slideStart) / (BOARD_TRANSITION_MS * velocidade),
                );
            const t = easeInOutCubic(raw);
            excalidrawAPI.updateScene({
              appState: {
                scrollX:
                  fromCam.scrollX + (toCam.scrollX - fromCam.scrollX) * t,
                scrollY:
                  fromCam.scrollY + (toCam.scrollY - fromCam.scrollY) * t,
                zoom: {
                  value: (fromCam.zoom +
                    (toCam.zoom - fromCam.zoom) * t) as NormalizedZoomValue,
                },
              },
            });
            if (raw < 1) {
              requestAnimationFrame(slideTick);
            } else {
              resolve();
            }
          };
          requestAnimationFrame(slideTick);
        });
        const localToCam = cameraForBox(
          toBox,
          canvasViewportWidth,
          presentationHeight,
          0.92,
        );
        prevStepCamRef.current = localToCam;
        excalidrawAPI.updateScene({
          elements: elementosIniciais,
          appState: {
            scrollX: localToCam.scrollX,
            scrollY: localToCam.scrollY,
            zoom: { value: localToCam.zoom as NormalizedZoomValue },
          },
        });
        isSectionSlidingRef.current = false;
        pularDeslizeRef.current = false;
      }

      setFrameIndex(newFrameIndex);

      if (tl.revelar === "clique" && tl.groups.length > 0) {
        revealedCountRef.current = 1;
        setSubStep({ current: 1, total: tl.groups.length });
        await runTimelineLoop(tl, 1);
      } else {
        revealedCountRef.current = tl.groups.length;
        setSubStep({ current: 0, total: 0 });
        await runTimelineLoop(tl);
      }
    },
    [
      appState,
      canvasViewportWidth,
      elements,
      excalidrawAPI,
      focusEnabled,
      frameIndex,
      frames,
      fullBoard,
      lousaConfig.animacoes,
      lousaConfig.giz,
      lousaConfig.velocidade,
      modoFluxograma,
      presentationHeight,
      runTimelineLoop,
      stopActiveTimeline,
      syncFlowEffects,
    ],
  );

  const applyFocusState = useCallback(
    (next: boolean) => {
      setFocusEnabled(next);
      salvarConfigLocal({ destaque: next });
      setLousaConfig((prev) => ({ ...prev, destaque: next }));
      if (!excalidrawAPI || fullBoard) {
        return;
      }
      const currentFrame = frames[frameIndex];
      if (!currentFrame) {
        return;
      }
      const oldEls = aplicarFocoDoPasso(
        currentFrame,
        getPositionedElementsForFrame(currentFrame, elements),
        focusEnabled,
      );
      const newEls = aplicarFocoDoPasso(
        currentFrame,
        getPositionedElementsForFrame(currentFrame, elements),
        next,
      );
      const tl = criarLinhaDoTempo(
        buildElementMap(oldEls),
        buildElementMap(newEls),
        {
          velocidade: resolverVelocidade(
            currentFrame.customData?.velocidade ?? lousaConfig.velocidade,
          ),
          reducedMotion: !lousaConfig.animacoes ? true : undefined,
        },
      );
      runTimelineLoop(tl);
    },
    [
      elements,
      excalidrawAPI,
      focusEnabled,
      frameIndex,
      frames,
      fullBoard,
      lousaConfig.animacoes,
      lousaConfig.velocidade,
      runTimelineLoop,
    ],
  );

  const toggleFocus = useCallback(() => {
    applyFocusState(!focusEnabled);
  }, [applyFocusState, focusEnabled]);

  const handleChangeConfig = useCallback(
    (patch: Partial<LousaConfig>) => {
      salvarConfigLocal(patch);
      const next = resolverLousaConfig(elements);
      setLousaConfig(next);
      if (patch.painelPassos !== undefined) {
        setShowSteps(next.painelPassos);
      }
      if (patch.barraBaixo !== undefined) {
        setShowBar(next.barraBaixo);
      }
      if (patch.destaque !== undefined && next.destaque !== focusEnabled) {
        applyFocusState(next.destaque);
      }
      if (patch.fluxo !== undefined) {
        if (!next.fluxo) {
          camadaRef.current?.remove("lousa-fluxo");
        } else if (excalidrawAPI) {
          camadaRef.current?.remove("lousa-fluxo");
          const efeito = criarEfeitoFluxo(excalidrawAPI.getSceneElements());
          if (efeito) {
            camadaRef.current?.add(efeito);
          }
        }
      }
    },
    [applyFocusState, elements, excalidrawAPI, focusEnabled],
  );

  // Borda discreta da área do passo na apresentação
  useEffect(() => {
    const camada = camadaRef.current;
    if (!camada) {
      return;
    }
    if (!lousaConfig.bordaApresentacao || fullBoard || modoFluxograma) {
      camada.remove("lousa-borda-passo");
      return;
    }
    const currentFrame = frames[frameIndex];
    if (!currentFrame) {
      camada.remove("lousa-borda-passo");
      return;
    }
    camada.add({
      id: "lousa-borda-passo",
      render: (ctx, camera) => {
        const tl = cenaParaTela(0, 0, camera);
        const w = currentFrame.width * camera.zoom;
        const h = currentFrame.height * camera.zoom;
        ctx.save();
        ctx.strokeStyle = "rgba(233, 236, 239, 0.2)";
        ctx.lineWidth = 1;
        ctx.setLineDash([6, 6]);
        ctx.strokeRect(tl.x, tl.y, w, h);
        ctx.restore();
        return true;
      },
    });
    return () => {
      camada.remove("lousa-borda-passo");
    };
  }, [
    frameIndex,
    frames,
    fullBoard,
    lousaConfig.bordaApresentacao,
    modoFluxograma,
  ]);

  // Guia visual do caminho no modo quadro inteiro (F)
  useEffect(() => {
    const camada = camadaRef.current;
    if (!camada) {
      return;
    }
    if (!fullBoard || !lousaConfig.mostrarCaminho || modoFluxograma) {
      camada.remove("lousa-caminho-quadro");
      return;
    }
    camada.add({
      id: "lousa-caminho-quadro",
      render: (ctx, camera) => {
        desenharCaminhoNoCanvas(ctx, frames, camera);
        return true;
      },
    });
    return () => {
      camada.remove("lousa-caminho-quadro");
    };
  }, [frames, fullBoard, lousaConfig.mostrarCaminho, modoFluxograma]);

  // O Excalidraw inicia a cena de forma assíncrona e, a cada inicialização,
  // troca a cena pela do initialData (vazia). Em desenvolvimento (StrictMode)
  // isso acontece duas vezes; desenhar o passo antes da última apagava tudo.
  // Cada chamada do initialData avisa aqui quando aquela inicialização acabou,
  // e o passo é desenhado de novo depois de cada uma.
  const [inicializacoes, setInicializacoes] = useState(0);
  const inicializacaoDesenhadaRef = useRef(0);
  const carregarDadosIniciais = useCallback(async () => {
    // roda depois que o Excalidraw aplicar a cena vazia desta inicialização
    window.setTimeout(() => setInicializacoes((n) => n + 1), 0);
    return null;
  }, []);

  // Render initial frame and initial state
  useEffect(() => {
    if (
      !excalidrawAPI ||
      inicializacoes === 0 ||
      inicializacaoDesenhadaRef.current === inicializacoes
    ) {
      return;
    }
    inicializacaoDesenhadaRef.current = inicializacoes;
    // Disable rAF throttle since we handle our own rAF
    window.EXCALIDRAW_THROTTLE_RENDER = false;
    renderFrame(loadedInitialFrame ? frameIndex : initialFrameIndex);
    setTimeout(
      () =>
        excalidrawAPI.updateScene({
          appState: {
            theme: appState.theme,
            // o fundo (cor + pontos) é do tema e fica atrás do canvas
            viewBackgroundColor: "transparent",
            frameRendering: {
              enabled: true,
              clip: false,
              name: false,
              outline: false,
            },
          },
        }),
      0,
    );
    setLoadedInitialFrame(true);
  }, [
    inicializacoes,
    appState,
    excalidrawAPI,
    frameIndex,
    initialFrameIndex,
    loadedInitialFrame,
    renderFrame,
  ]);

  // Load files (e.g, images) on elements change
  useEffect(() => {
    if (!excalidrawAPI) {
      return;
    }
    if (files) {
      excalidrawAPI.addFiles(Object.values(files));
    }
    const fileIds =
      elements.reduce((acc, element) => {
        if (isInitializedImageElement(element)) {
          return acc.concat(element.fileId);
        }
        return acc;
      }, [] as FileId[]) || [];
    LocalData.fileStorage
      .getFiles(fileIds)
      .then(({ loadedFiles, erroredFiles }) => {
        if (loadedFiles.length) {
          excalidrawAPI.addFiles(loadedFiles);
        }
        updateStaleImageStatuses({
          excalidrawAPI,
          erroredFiles,
          elements,
        });
      });
  }, [elements, excalidrawAPI, files]);

  useEffect(() => {
    let resizeObserver: ResizeObserver | null = null;
    if (supportsResizeObserver && presentationSceneDiv.current) {
      resizeObserver = new ResizeObserver(() => {
        if (presentationSceneDiv.current) {
          const { width, height } =
            presentationSceneDiv.current.getBoundingClientRect();
          setPresentationWidth(width);
          setPresentationHeight(height);
        }
      });
      resizeObserver.observe(presentationSceneDiv.current);
    }
    return () => {
      resizeObserver?.disconnect();
    };
  }, []);

  // Update camera whenever viewport or frame changes (with smooth zoom/pan when animacoes enabled)
  useEffect(() => {
    if (
      !excalidrawAPI ||
      fullBoard ||
      isTransitioningBoard ||
      isSectionSlidingRef.current
    ) {
      return;
    }
    if (stepCamAnimRef.current !== null) {
      cancelAnimationFrame(stepCamAnimRef.current);
      stepCamAnimRef.current = null;
    }
    const prevSalva = prevStepCamRef.current;
    prevStepCamRef.current = stepCamera;
    // parte de onde a câmera está agora (o usuário pode ter arrastado ou dado zoom)
    const stAtual = excalidrawAPI.getAppState();
    const prev = prevSalva
      ? {
          scrollX: stAtual.scrollX,
          scrollY: stAtual.scrollY,
          zoom: stAtual.zoom.value as number,
        }
      : null;

    if (
      !prev ||
      !lousaConfig.animacoes ||
      prefersReducedMotion() ||
      (Math.abs(prev.scrollX - stepCamera.scrollX) < 0.5 &&
        Math.abs(prev.scrollY - stepCamera.scrollY) < 0.5 &&
        Math.abs(prev.zoom - stepCamera.zoom) < 0.001)
    ) {
      setTimeout(
        () =>
          excalidrawAPI.updateScene({
            appState: {
              scrollX: stepCamera.scrollX,
              scrollY: stepCamera.scrollY,
              zoom: { value: stepCamera.zoom as NormalizedZoomValue },
            },
          }),
        0,
      );
      return;
    }

    let startTs: number | null = null;
    const duration = 420;
    const tick = (ts: number) => {
      if (startTs === null) {
        startTs = ts;
      }
      const raw = Math.min(1, (ts - startTs) / duration);
      const t = easeInOutCubic(raw);
      excalidrawAPI.updateScene({
        appState: {
          scrollX: prev.scrollX + (stepCamera.scrollX - prev.scrollX) * t,
          scrollY: prev.scrollY + (stepCamera.scrollY - prev.scrollY) * t,
          zoom: {
            value: (prev.zoom +
              (stepCamera.zoom - prev.zoom) * t) as NormalizedZoomValue,
          },
        },
      });
      if (raw < 1) {
        stepCamAnimRef.current = requestAnimationFrame(tick);
      } else {
        stepCamAnimRef.current = null;
      }
    };
    stepCamAnimRef.current = requestAnimationFrame(tick);

    return () => {
      if (stepCamAnimRef.current !== null) {
        cancelAnimationFrame(stepCamAnimRef.current);
        stepCamAnimRef.current = null;
      }
    };
  }, [
    excalidrawAPI,
    fullBoard,
    isTransitioningBoard,
    lousaConfig.animacoes,
    stepCamera,
  ]);

  const toggleFullBoard = useCallback(() => {
    if (!excalidrawAPI || isTransitioningBoard || isAnimatingRef.current) {
      return;
    }
    const currentFrame = frames[frameIndex];
    // Fluxograma: a câmera do passo é a mesma de antes, convertida para
    // coordenadas do quadro. O quadro inteiro mostra sempre a aula toda.
    // `elements` repete cada peça por passo (mesmo id); as cópias do último
    // passo já são o mural completo, sem duplicatas.
    const mural = modoFluxograma
      ? elements.filter(
          (el) =>
            !el.isDeleted &&
            el.type !== "frame" &&
            el.frameId === frames[frames.length - 1].id,
        )
      : null;
    const stepCam = modoFluxograma
      ? {
          zoom: stepCamera.zoom,
          scrollX: stepCamera.scrollX - currentFrame.x,
          scrollY: stepCamera.scrollY - currentFrame.y,
        }
      : cameraForBox(
          {
            minX: currentFrame.x,
            minY: currentFrame.y,
            width: currentFrame.width,
            height: currentFrame.height,
          },
          canvasViewportWidth,
          presentationHeight,
          0.92,
        );
    const limitesQuadro = mural
      ? computeBoardBounds([], mural)
      : computeBoardBounds(frames, elements);
    const boardCam = calcularCameraQuadroInteiro(
      mural
        ? {
            minX: limitesQuadro.minX - 60,
            minY: limitesQuadro.minY - 60,
            width: limitesQuadro.width + 120,
            height: limitesQuadro.height + 120,
          }
        : limitesQuadro,
      canvasViewportWidth,
      presentationHeight,
    );

    const entering = !fullBoard;
    const fromCam = entering ? stepCam : boardCam;
    const toCam = entering ? boardCam : stepCam;

    const fromCenterX =
      -fromCam.scrollX + canvasViewportWidth / (2 * fromCam.zoom);
    const fromCenterY =
      -fromCam.scrollY + presentationHeight / (2 * fromCam.zoom);
    const toCenterX = -toCam.scrollX + canvasViewportWidth / (2 * toCam.zoom);
    const toCenterY = -toCam.scrollY + presentationHeight / (2 * toCam.zoom);

    setIsTransitioningBoard(true);
    setFullBoard(entering);
    // remove efeitos de canvas durante a mudança de referencial (passo <-> quadro inteiro)
    camadaRef.current?.remove("lousa-fluxo");
    camadaRef.current?.remove("lousa-pulso");

    const visibleElements = mural ?? elements.filter((el) => !el.isDeleted);
    let startTime: number | null = null;

    const step = (ts: number) => {
      if (startTime === null) {
        startTime = ts;
        excalidrawAPI.refresh();
      }
      const p = easeInOutCubic(
        Math.min(
          (ts - startTime) /
            (BOARD_TRANSITION_MS * resolverVelocidade(lousaConfig.velocidade)),
          1,
        ),
      );
      const cx = fromCenterX + (toCenterX - fromCenterX) * p;
      const cy = fromCenterY + (toCenterY - fromCenterY) * p;
      const z = fromCam.zoom + (toCam.zoom - fromCam.zoom) * p;
      const scrollX = canvasViewportWidth / (2 * z) - cx;
      const scrollY = presentationHeight / (2 * z) - cy;

      excalidrawAPI.updateScene({
        elements: visibleElements,
        appState: {
          scrollX,
          scrollY,
          zoom: { value: z as NormalizedZoomValue },
        },
      });

      if (p < 1) {
        boardAnimRef.current = requestAnimationFrame(step);
      } else {
        boardAnimRef.current = null;
        setIsTransitioningBoard(false);
        if (!entering) {
          const doPasso = getPositionedElementsForFrame(currentFrame, elements);
          const finais = modoFluxograma
            ? aplicarFocoDoPasso(currentFrame, doPasso, focusEnabled)
            : doPasso;
          excalidrawAPI.updateScene({
            elements: finais,
            appState: {
              scrollX: stepCamera.scrollX,
              scrollY: stepCamera.scrollY,
              zoom: { value: stepCamera.zoom as NormalizedZoomValue },
            },
          });
          syncFlowEffects(finais);
        } else {
          syncFlowEffects(visibleElements);
        }
      }
    };

    boardAnimRef.current = requestAnimationFrame(step);
  }, [
    canvasViewportWidth,
    elements,
    excalidrawAPI,
    focusEnabled,
    frameIndex,
    frames,
    fullBoard,
    isTransitioningBoard,
    lousaConfig.velocidade,
    modoFluxograma,
    presentationHeight,
    stepCamera,
    syncFlowEffects,
  ]);

  useEffect(() => {
    return () => {
      if (boardAnimRef.current !== null) {
        cancelAnimationFrame(boardAnimRef.current);
      }
    };
  }, []);

  const nextSlide = useCallback(() => {
    if (isSectionSlidingRef.current) {
      pularDeslizeRef.current = true;
      return;
    }
    if (fullBoard || isTransitioningBoard) {
      return;
    }
    if (isAnimatingRef.current) {
      finishCurrentAnimation();
      return;
    }
    const tl = timelineRef.current;
    if (
      tl &&
      tl.revelar === "clique" &&
      revealedCountRef.current < tl.groups.length
    ) {
      revealedCountRef.current += 1;
      setSubStep({
        current: revealedCountRef.current,
        total: tl.groups.length,
      });
      runTimelineLoop(tl, revealedCountRef.current);
      return;
    }
    if (frameIndex !== frames.length - 1) {
      renderFrame(frameIndex + 1);
    }
  }, [
    finishCurrentAnimation,
    frameIndex,
    frames.length,
    fullBoard,
    isTransitioningBoard,
    renderFrame,
    runTimelineLoop,
  ]);

  const prevSlide = useCallback(() => {
    if (isSectionSlidingRef.current) {
      pularDeslizeRef.current = true;
      return;
    }
    if (fullBoard || isTransitioningBoard) {
      return;
    }
    if (isAnimatingRef.current) {
      finishCurrentAnimation();
      return;
    }
    const tl = timelineRef.current;
    if (tl && tl.revelar === "clique" && revealedCountRef.current > 1) {
      revealedCountRef.current -= 1;
      setSubStep({
        current: revealedCountRef.current,
        total: tl.groups.length,
      });
      if (excalidrawAPI) {
        const state = estadoNoInstante(
          tl,
          tl.totalAutoDurationMs + 10_000,
          revealedCountRef.current,
        );
        excalidrawAPI.updateScene({ elements: state.elements });
      }
      return;
    }
    if (frameIndex !== 0) {
      renderFrame(frameIndex - 1);
    }
  }, [
    excalidrawAPI,
    finishCurrentAnimation,
    frameIndex,
    fullBoard,
    isTransitioningBoard,
    renderFrame,
  ]);

  // Event listeners
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target instanceof Element &&
          e.target.closest(".lousa-material__painel")) ||
        (document.activeElement instanceof Element &&
          document.activeElement.closest(".lousa-material__painel"))
      ) {
        return;
      }
      e.stopPropagation();
      if (e.key === KEYS.ARROW_RIGHT) {
        nextSlide();
      }
      if (e.key === KEYS.ARROW_LEFT) {
        prevSlide();
      }
    };

    const handlePointerDownOrWheel = (e: MouseEvent | WheelEvent) => {
      if (ehChromeApresentacao(e.target)) {
        return;
      }
      e.stopPropagation();
    };

    document.addEventListener("keydown", handleKeyDown, true);
    document.addEventListener("pointerdown", handlePointerDownOrWheel, true);
    document.addEventListener("wheel", handlePointerDownOrWheel, true);
    return () => {
      document.removeEventListener("keydown", handleKeyDown, true);
      document.removeEventListener(
        "pointerdown",
        handlePointerDownOrWheel,
        true,
      );
      document.removeEventListener("wheel", handlePointerDownOrWheel, true);
    };
  }, [frameIndex, frames.length, nextSlide, prevSlide, renderFrame]);

  const loadExcalidrawAPI = useCallback((api: ExcalidrawImperativeAPI) => {
    setExcalidrawAPI(api);
  }, []);

  const goToSlide = useCallback(
    (index: number) => {
      if (
        !fullBoard &&
        !isTransitioningBoard &&
        !isAnimatingRef.current &&
        index !== frameIndex &&
        index >= 0 &&
        index < frames.length
      ) {
        renderFrame(index);
      }
    },
    [frameIndex, frames.length, fullBoard, isTransitioningBoard, renderFrame],
  );

  // ⇥ / End: vai ao último passo, com tudo revelado
  const irParaOFim = useCallback(() => {
    if (fullBoard || isTransitioningBoard) {
      return;
    }
    if (isAnimatingRef.current) {
      finishCurrentAnimation();
    }
    if (frameIndex !== frames.length - 1) {
      renderFrame(frames.length - 1);
    }
  }, [
    finishCurrentAnimation,
    frameIndex,
    frames.length,
    fullBoard,
    isTransitioningBoard,
    renderFrame,
  ]);

  const sections = useMemo(() => buildSections(frames), [frames]);
  const currentSectionIndex = useMemo(() => {
    const idx = sections.findIndex((sec) =>
      sec.passos.some((p) => p.frameIndex === frameIndex),
    );
    return idx === -1 ? 0 : idx;
  }, [frameIndex, sections]);
  const isFlatMode = sections.length === 1 && Boolean(sections[0].isLoose);

  const nextSection = useCallback(() => {
    if (fullBoard || isTransitioningBoard || isAnimatingRef.current) {
      return;
    }
    if (currentSectionIndex < sections.length - 1) {
      renderFrame(sections[currentSectionIndex + 1].passos[0].frameIndex);
    }
  }, [
    currentSectionIndex,
    fullBoard,
    isTransitioningBoard,
    renderFrame,
    sections,
  ]);

  const prevSection = useCallback(() => {
    if (fullBoard || isTransitioningBoard || isAnimatingRef.current) {
      return;
    }
    if (currentSectionIndex > 0) {
      renderFrame(sections[currentSectionIndex - 1].passos[0].frameIndex);
    }
  }, [
    currentSectionIndex,
    fullBoard,
    isTransitioningBoard,
    renderFrame,
    sections,
  ]);

  const ensureCanetaEffect = useCallback(() => {
    const camada = camadaRef.current;
    if (!camada) {
      return;
    }
    camada.add(
      criarEfeitoCaneta((now) => {
        const entries: CanetaRenderEntry[] = [];
        if (fullBoardRef.current) {
          for (const [stepIdx, list] of strokesByStepRef.current.entries()) {
            const cleaned = filtrarLasersExpirados(list, now);
            if (cleaned.length !== list.length) {
              strokesByStepRef.current.set(stepIdx, cleaned);
            }
            const f = frames[stepIdx];
            const ox = f?.x ?? 0;
            const oy = f?.y ?? 0;
            for (const risco of cleaned) {
              entries.push({ risco, offsetX: ox, offsetY: oy });
            }
          }
          if (activeStrokeRef.current) {
            const f = frames[activeStrokeRef.current.stepIdx];
            entries.push({
              risco: activeStrokeRef.current.risco,
              offsetX: f?.x ?? 0,
              offsetY: f?.y ?? 0,
            });
          }
        } else {
          const curIdx = frameIndexRef.current;
          const list = strokesByStepRef.current.get(curIdx) ?? [];
          const cleaned = filtrarLasersExpirados(list, now);
          if (cleaned.length !== list.length) {
            strokesByStepRef.current.set(curIdx, cleaned);
          }
          for (const risco of cleaned) {
            entries.push({ risco, offsetX: 0, offsetY: 0 });
          }
          if (
            activeStrokeRef.current &&
            activeStrokeRef.current.stepIdx === curIdx
          ) {
            entries.push({
              risco: activeStrokeRef.current.risco,
              offsetX: 0,
              offsetY: 0,
            });
          }
        }
        return entries;
      }),
    );
  }, [frames]);

  useEffect(() => {
    ensureCanetaEffect();
  }, [ensureCanetaEffect, frameIndex, fullBoard]);

  const clearCurrentStepStrokes = useCallback(() => {
    strokesByStepRef.current.delete(frameIndexRef.current);
    activeStrokeRef.current = null;
    ensureCanetaEffect();
  }, [ensureCanetaEffect]);

  const undoCurrentStepStroke = useCallback(() => {
    const curIdx = frameIndexRef.current;
    const list = strokesByStepRef.current.get(curIdx);
    if (!list || list.length === 0) {
      return;
    }
    strokesByStepRef.current.set(curIdx, list.slice(0, -1));
    ensureCanetaEffect();
  }, [ensureCanetaEffect]);

  const pointerToStepLocal = useCallback(
    (clientX: number, clientY: number) => {
      const container = presentationSceneDiv.current;
      if (!excalidrawAPI || !container) {
        return null;
      }
      const rect = container.getBoundingClientRect();
      const st = excalidrawAPI.getAppState();
      const camera = {
        scrollX: st.scrollX,
        scrollY: st.scrollY,
        zoom: st.zoom.value,
      };
      const scenePt = telaParaCena(
        clientX - rect.left,
        clientY - rect.top,
        camera,
      );
      if (!fullBoardRef.current || modoFluxograma) {
        // no quadro inteiro a cena está em coordenadas do quadro; o risco é
        // guardado relativo à moldura do passo (como no modo clássico)
        const origem =
          fullBoardRef.current && modoFluxograma
            ? frames[frameIndexRef.current]
            : null;
        return {
          stepIdx: frameIndexRef.current,
          x: scenePt.x - (origem?.x ?? 0),
          y: scenePt.y - (origem?.y ?? 0),
          zoom: camera.zoom,
        };
      }
      const hitIdx = frames.findIndex(
        (f) =>
          scenePt.x >= f.x &&
          scenePt.x <= f.x + f.width &&
          scenePt.y >= f.y &&
          scenePt.y <= f.y + f.height,
      );
      const stepIdx = hitIdx >= 0 ? hitIdx : frameIndexRef.current;
      const targetFrame = frames[stepIdx];
      return {
        stepIdx,
        x: scenePt.x - (targetFrame?.x ?? 0),
        y: scenePt.y - (targetFrame?.y ?? 0),
        zoom: camera.zoom,
      };
    },
    [excalidrawAPI, frames, modoFluxograma],
  );

  const eraseAt = useCallback(
    (stepIdx: number, x: number, y: number, zoom: number) => {
      const list = strokesByStepRef.current.get(stepIdx);
      if (!list || list.length === 0) {
        return;
      }
      const raio = 18 / Math.max(0.2, zoom);
      const remaining = list.filter((r) => !riscoAcertouPonto(r, x, y, raio));
      if (remaining.length !== list.length) {
        strokesByStepRef.current.set(stepIdx, remaining);
        ensureCanetaEffect();
      }
    },
    [ensureCanetaEffect],
  );

  const handleCanvasPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (ferramenta === "apontar" || e.button !== 0) {
        return;
      }
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      setShowStyleMenu(false);

      const pt = pointerToStepLocal(e.clientX, e.clientY);
      if (!pt) {
        return;
      }
      if (ferramenta === "borracha") {
        isErasingRef.current = true;
        eraseAt(pt.stepIdx, pt.x, pt.y, pt.zoom);
        return;
      }
      if (ferramenta === "texto") {
        const rect = presentationSceneDiv.current?.getBoundingClientRect();
        textoFechadoRef.current = false;
        setTextoLive({
          stepIdx: pt.stepIdx,
          x: pt.x,
          y: pt.y,
          telaX: e.clientX - (rect?.left ?? 0),
          telaY: e.clientY - (rect?.top ?? 0),
        });
        return;
      }
      const risco: RiscoCaneta = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        pontos:
          ferramenta === "retangulo"
            ? [
                { x: pt.x, y: pt.y },
                { x: pt.x, y: pt.y },
              ]
            : [{ x: pt.x, y: pt.y, pressure: e.pressure || undefined }],
        cor: corCaneta,
        estilo: estiloCaneta,
        createdAt: performance.now(),
        forma: ferramenta === "retangulo" ? "retangulo" : "livre",
      };
      activeStrokeRef.current = { stepIdx: pt.stepIdx, risco };
      ensureCanetaEffect();
    },
    [
      corCaneta,
      ensureCanetaEffect,
      eraseAt,
      estiloCaneta,
      ferramenta,
      pointerToStepLocal,
    ],
  );

  const handleCanvasPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (ferramenta === "apontar") {
        return;
      }
      if (ferramenta === "borracha") {
        if (!isErasingRef.current) {
          return;
        }
        e.stopPropagation();
        const pt = pointerToStepLocal(e.clientX, e.clientY);
        if (pt) {
          eraseAt(pt.stepIdx, pt.x, pt.y, pt.zoom);
        }
        return;
      }
      const active = activeStrokeRef.current;
      if (!active) {
        return;
      }
      e.stopPropagation();
      const pt = pointerToStepLocal(e.clientX, e.clientY);
      if (!pt) {
        return;
      }
      if (active.risco.forma === "retangulo") {
        active.risco.pontos[1] = { x: pt.x, y: pt.y };
        return;
      }
      active.risco.pontos.push({
        x: pt.x,
        y: pt.y,
        pressure: e.pressure || undefined,
      });
    },
    [eraseAt, ferramenta, pointerToStepLocal],
  );

  const handleCanvasPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (ferramenta === "apontar") {
        return;
      }
      e.stopPropagation();
      if (ferramenta === "borracha") {
        isErasingRef.current = false;
        return;
      }
      const active = activeStrokeRef.current;
      if (!active) {
        return;
      }
      activeStrokeRef.current = null;
      if (active.risco.forma === "retangulo") {
        const [a, b] = active.risco.pontos;
        if (!b || Math.hypot(b.x - a.x, b.y - a.y) < 6) {
          ensureCanetaEffect();
          return;
        }
      }
      const list = strokesByStepRef.current.get(active.stepIdx) ?? [];
      strokesByStepRef.current.set(active.stepIdx, [...list, active.risco]);
      ensureCanetaEffect();
    },
    [ensureCanetaEffect, ferramenta],
  );

  // Lousa: painel de passos (P), barra de navegação (B), quadro inteiro (F), foco (D), caneta (G/E/L/C/1-5/Esc) e seções
  useEffect(() => {
    const handleToggle = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key === "z") {
        e.preventDefault();
        undoCurrentStepStroke();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }
      if (e.key === "Escape") {
        if (mostrarMaterialRef.current) {
          e.preventDefault();
          e.stopPropagation();
          setMostrarMaterial(false);
          return;
        }
        // Com a caneta (ou o menu de estilos) ativa, o primeiro Esc volta a
        // apontar; o seguinte sai da apresentação.
        if (
          onExitRef.current &&
          ferramentaRef.current === "apontar" &&
          !showStyleMenuRef.current
        ) {
          onExitRef.current?.(modoFluxograma ? 0 : frameIndexRef.current);
          return;
        }
        setFerramenta("apontar");
        setShowStyleMenu(false);
        return;
      }
      if (key === "g") {
        setFerramenta("caneta");
      } else if (key === "r") {
        setFerramenta("retangulo");
        setShowStyleMenu(false);
      } else if (key === "t") {
        setFerramenta("texto");
        setShowStyleMenu(false);
      } else if (key === "e") {
        setFerramenta("borracha");
        setShowStyleMenu(false);
      } else if (key === "l") {
        setFerramenta("caneta");
        setEstiloCaneta("laser");
        setShowStyleMenu(false);
      } else if (key === "c") {
        clearCurrentStepStrokes();
      } else if (key >= "1" && key <= "5") {
        const cor = CORES_CANETA[Number(key) - 1];
        if (cor) {
          setCorCaneta(cor.hex);
        }
      } else if (key === "p") {
        setShowSteps((v) => {
          const next = !v;
          salvarConfigLocal({ painelPassos: next });
          setLousaConfig((prev) => ({ ...prev, painelPassos: next }));
          return next;
        });
      } else if (key === "b") {
        setShowBar((v) => {
          const next = !v;
          salvarConfigLocal({ barraBaixo: next });
          setLousaConfig((prev) => ({ ...prev, barraBaixo: next }));
          return next;
        });
      } else if (key === "f") {
        toggleFullBoard();
      } else if (key === "d") {
        toggleFocus();
      } else if (e.key === "PageDown" || e.key === "]") {
        e.preventDefault();
        nextSection();
      } else if (e.key === "PageUp" || e.key === "[") {
        e.preventDefault();
        prevSection();
      } else if (e.key === "Home") {
        goToSlide(0);
      } else if (e.key === "End") {
        irParaOFim();
      }
    };
    document.addEventListener("keydown", handleToggle, true);
    return () => document.removeEventListener("keydown", handleToggle, true);
  }, [
    clearCurrentStepStrokes,
    goToSlide,
    irParaOFim,
    modoFluxograma,
    nextSection,
    prevSection,
    toggleFocus,
    toggleFullBoard,
    undoCurrentStepStroke,
  ]);

  const currentSection = sections[currentSectionIndex];
  const useLeftStepsCard =
    lousaConfig.posicaoPassos === "esquerda" && !isFlatMode && currentSection;
  const currentLocalStepIndex = currentSection
    ? Math.max(
        0,
        currentSection.passos.findIndex((p) => p.frameIndex === frameIndex),
      )
    : 0;

  const confirmarTextoLive = useCallback(
    (texto: string) => {
      if (textoFechadoRef.current) {
        return;
      }
      textoFechadoRef.current = true;
      const alvo = textoLive;
      setTextoLive(null);
      const limpo = texto.trim();
      if (!alvo || !limpo) {
        return;
      }
      const risco: RiscoCaneta = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        pontos: [{ x: alvo.x, y: alvo.y }],
        cor: corCaneta,
        estilo: "giz",
        createdAt: performance.now(),
        forma: "texto",
        texto: limpo,
      };
      const lista = strokesByStepRef.current.get(alvo.stepIdx) ?? [];
      strokesByStepRef.current.set(alvo.stepIdx, [...lista, risco]);
      ensureCanetaEffect();
    },
    [corCaneta, ensureCanetaEffect, textoLive],
  );

  // --- Navegação livre com o mouse (apontar) ------------------------------
  const navRef = useRef<HTMLDivElement>(null);
  const [isPanning, setIsPanning] = useState(false);
  const navDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
  } | null>(null);
  const LIMITE_CLIQUE_PX = 5;

  const cenaNoPonto = useCallback(
    (clientX: number, clientY: number) => {
      const container = presentationSceneDiv.current;
      if (!excalidrawAPI || !container) {
        return null;
      }
      const rect = container.getBoundingClientRect();
      const st = excalidrawAPI.getAppState();
      return telaParaCena(clientX - rect.left, clientY - rect.top, {
        scrollX: st.scrollX,
        scrollY: st.scrollY,
        zoom: st.zoom.value,
      });
    },
    [excalidrawAPI],
  );

  const handleNavPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 || ferramentaRef.current !== "apontar") {
        return;
      }
      if (stepCamAnimRef.current !== null) {
        cancelAnimationFrame(stepCamAnimRef.current);
        stepCamAnimRef.current = null;
      }
      e.currentTarget.setPointerCapture(e.pointerId);
      navDragRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        moved: false,
      };
    },
    [],
  );

  const handleNavPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = navDragRef.current;
      if (drag && drag.pointerId === e.pointerId && excalidrawAPI) {
        if (
          !drag.moved &&
          Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) <
            LIMITE_CLIQUE_PX
        ) {
          return;
        }
        if (!drag.moved) {
          drag.moved = true;
          setIsPanning(true);
          setIsHoveringNavTarget(false);
        }
        const st = excalidrawAPI.getAppState();
        const zoom = st.zoom.value;
        excalidrawAPI.updateScene({
          appState: {
            scrollX: st.scrollX + (e.clientX - drag.lastX) / zoom,
            scrollY: st.scrollY + (e.clientY - drag.lastY) / zoom,
          },
        });
        drag.lastX = e.clientX;
        drag.lastY = e.clientY;
        return;
      }
      if (ferramenta !== "apontar" || fullBoard || !excalidrawAPI) {
        if (isHoveringNavTarget) {
          setIsHoveringNavTarget(false);
        }
        return;
      }
      const now = performance.now();
      if (now - lastNavMoveTsRef.current < 40) {
        return;
      }
      lastNavMoveTsRef.current = now;
      const scenePt = cenaNoPonto(e.clientX, e.clientY);
      if (!scenePt) {
        return;
      }
      const hit = encontrarAlvoNavegacao(
        excalidrawAPI.getSceneElements(),
        frames,
        scenePt.x,
        scenePt.y,
      );
      setIsHoveringNavTarget(hit !== null);
    },
    [
      cenaNoPonto,
      excalidrawAPI,
      ferramenta,
      frames,
      fullBoard,
      isHoveringNavTarget,
    ],
  );

  const handleNavPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = navDragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) {
        return;
      }
      navDragRef.current = null;
      setIsPanning(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      if (drag.moved || e.type === "pointercancel") {
        return;
      }
      // clique simples: só age em itens clicáveis (`irPara`)
      if (fullBoardRef.current || !excalidrawAPI) {
        return;
      }
      const scenePt = cenaNoPonto(e.clientX, e.clientY);
      if (!scenePt) {
        return;
      }
      const hit = encontrarAlvoNavegacao(
        excalidrawAPI.getSceneElements(),
        frames,
        scenePt.x,
        scenePt.y,
      );
      if (hit) {
        goToSlide(hit.frameIndex);
      }
    },
    [cenaNoPonto, excalidrawAPI, frames, goToSlide],
  );

  // botão direito: próximo passo/subpasso, sem abrir o menu do navegador
  const handleContextMenuAvanca = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      nextSlide();
    },
    [nextSlide],
  );

  // roda do mouse: zoom suave em torno do cursor
  useEffect(() => {
    const raiz = presentationSceneDiv.current;
    if (!raiz || !excalidrawAPI) {
      return;
    }
    const onWheel = (e: WheelEvent) => {
      const alvo = e.target;
      if (
        !(alvo instanceof Element) ||
        !alvo.closest(".lousa-navegacao, .lousa-caneta-overlay")
      ) {
        return;
      }
      e.preventDefault();
      if (stepCamAnimRef.current !== null) {
        cancelAnimationFrame(stepCamAnimRef.current);
        stepCamAnimRef.current = null;
      }
      const st = excalidrawAPI.getAppState();
      const zoomAtual = st.zoom.value as number;
      // normaliza deltaY (linhas -> px) e limita cada evento para evitar saltos longos
      const rawDelta =
        e.deltaMode === 1
          ? e.deltaY * 32
          : e.deltaMode === 2
          ? e.deltaY * 120
          : e.deltaY;
      // pinch no trackpad dispara ctrlKey com deltaY pequeno (~2..15); rodinha dispara ~100..150
      const ehPinch = e.ctrlKey && Math.abs(rawDelta) < 50;
      const delta = Math.max(-100, Math.min(100, rawDelta));
      const sensibilidade = ehPinch ? 0.006 : 0.00075;
      const fator = Math.exp(-delta * sensibilidade);
      const novoZoom = Math.min(4, Math.max(0.1, zoomAtual * fator));
      const rect = raiz.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      // o ponto da cena sob o cursor continua sob o cursor
      const cenaX = px / zoomAtual - st.scrollX;
      const cenaY = py / zoomAtual - st.scrollY;
      excalidrawAPI.updateScene({
        appState: {
          scrollX: px / novoZoom - cenaX,
          scrollY: py / novoZoom - cenaY,
          zoom: { value: novoZoom as NormalizedZoomValue },
        },
      });
    };
    raiz.addEventListener("wheel", onWheel, { passive: false });
    return () => raiz.removeEventListener("wheel", onWheel);
  }, [excalidrawAPI]);

  // Celular: deslizar rápido para os lados troca de passo
  const toqueRef = useRef<{ x: number; y: number; em: number } | null>(null);

  // Controle pelo celular (PeerJS)
  const [mostrarCelular, setMostrarCelular] = useState(false);
  const nomesDosPassos = useMemo(
    () => frames.map((f) => partesDoNome(f.name)),
    [frames],
  );
  // câmera para o espelho do celular: só depois que para de mexer
  const [cameraEspelho, setCameraEspelho] = useState<CameraEspelho | null>(
    null,
  );
  useEffect(() => {
    // antes de a tela ser medida (altura 1) a câmera não vale nada
    if (!excalidrawAPI || presentationHeight <= 1) {
      return;
    }
    let timer = 0;
    const medir = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const st = excalidrawAPI.getAppState();
        const nova = centroDaCamera(
          {
            scrollX: st.scrollX,
            scrollY: st.scrollY,
            zoom: st.zoom.value,
          },
          canvasViewportWidth,
          presentationHeight,
        );
        setCameraEspelho((antes) =>
          JSON.stringify(antes) === JSON.stringify(nova) ? antes : nova,
        );
      }, 200);
    };
    medir();
    const parar = excalidrawAPI.onScrollChange(medir);
    return () => {
      window.clearTimeout(timer);
      parar();
    };
  }, [excalidrawAPI, canvasViewportWidth, presentationHeight]);
  // revelar por clique: peças do passo que ainda não apareceram
  const ocultos = useMemo(() => {
    const tl = timelineRef.current;
    if (!subStep.total || tl?.revelar !== "clique") {
      return [];
    }
    const visiveis = new Set(
      estadoNoInstante(
        tl,
        tl.totalAutoDurationMs + 10_000,
        subStep.current,
      ).elements.map((e) => e.id),
    );
    return getPositionedElementsForFrame(frames[frameIndex], elements)
      .filter((e) => !visiveis.has(e.id))
      .map((e) => e.id);
  }, [elements, frameIndex, frames, subStep]);
  const estadoControle = useMemo(
    () => ({
      tipo: "estado" as const,
      passo: frameIndex,
      total: frames.length,
      nome: nomesDosPassos[frameIndex]?.nome ?? "",
      secao: nomesDosPassos[frameIndex]?.secao ?? "",
      quadroInteiro: fullBoard,
      passos: nomesDosPassos,
      aula: aulaDoSite(currentAula),
      camera: cameraEspelho,
      destaque: focusEnabled,
      ocultos,
    }),
    [
      cameraEspelho,
      currentAula,
      focusEnabled,
      frameIndex,
      frames.length,
      fullBoard,
      nomesDosPassos,
      ocultos,
    ],
  );
  const vinc = useVinculo();
  useEffect(() => {
    vinculo.publicar(estadoControle);
  }, [estadoControle]);
  useEffect(
    () => () => {
      vinculo.publicar({ tipo: "inicio" });
    },
    [],
  );
  // rabisco do celular: entra na mesma camada da caneta (não vai para o arquivo)
  const tracosRecebidosRef = useRef(new Set<string>());
  const receberTraco = (cmd: TracoCelular) => {
    const id = `cel-${cmd.id}-${cmd.parte ?? 0}`;
    // a reserva pode entregar a mesma mensagem duas vezes
    if (tracosRecebidosRef.current.has(id)) {
      return;
    }
    tracosRecebidosRef.current.add(id);
    const stepIdx = frameIndexRef.current;
    // no quadro inteiro o celular manda coordenadas do quadro, e o risco é
    // guardado relativo à moldura do passo (como a caneta do computador)
    const moldura = fullBoardRef.current ? frames[stepIdx] : null;
    const ox = moldura?.x ?? 0;
    const oy = moldura?.y ?? 0;
    const pontos = [];
    for (let i = 0; i < cmd.pontos.length; i += 2) {
      pontos.push({ x: cmd.pontos[i] - ox, y: cmd.pontos[i + 1] - oy });
    }
    strokesByStepRef.current.set(stepIdx, [
      ...(strokesByStepRef.current.get(stepIdx) ?? []),
      {
        id,
        pontos,
        cor: cmd.cor,
        largura: cmd.largura,
        estilo: "giz",
        createdAt: performance.now(),
        forma: "livre",
      },
    ]);
    ensureCanetaEffect();
  };
  const apagarTracosDoCelular = () => {
    for (const [passo, lista] of strokesByStepRef.current) {
      strokesByStepRef.current.set(
        passo,
        lista.filter((r) => !r.id.startsWith("cel-")),
      );
    }
    ensureCanetaEffect();
  };
  const comandoRef = useRef<(cmd: ComandoControle) => void>(() => {});
  useEffect(() => vinculo.tratarComandos((cmd) => comandoRef.current(cmd)), []);
  comandoRef.current = (cmd) => {
    switch (cmd.tipo) {
      case "sair":
        onExitRef.current?.(modoFluxograma ? 0 : frameIndexRef.current);
        break;
      case "abrir":
        onExitRef.current?.(modoFluxograma ? 0 : frameIndexRef.current);
        window.dispatchEvent(
          new CustomEvent("lousa:abrir-aula", { detail: cmd.aula }),
        );
        break;
      case "proximo":
        nextSlide();
        break;
      case "anterior":
        prevSlide();
        break;
      case "ir":
        goToSlide(cmd.passo);
        break;
      case "quadro":
        toggleFullBoard();
        break;
      case "destaque":
        toggleFocus();
        break;
      case "fim":
        irParaOFim();
        break;
      case "traco":
        receberTraco(cmd);
        break;
      case "apagar-tracos":
        apagarTracosDoCelular();
        break;
    }
  };

  // Render
  return (
    <div
      className="presentation-presentation"
      ref={presentationSceneDiv}
      style={{ background: tema.fundo }}
    >
      <div
        className="lousa-pontilhado"
        ref={pontilhadoRef}
        aria-hidden="true"
      />
      {/* Quadro livre: arrastar move, roda dá zoom, clique abre `irPara`,
          botão direito avança. Os dois lados da tela não trocam mais de passo. */}
      <div
        ref={navRef}
        className={`presentation-overlays lousa-navegacao${
          isHoveringNavTarget ? " is-nav-hover" : ""
        }${isPanning ? " is-panning" : ""}`}
        onPointerDown={handleNavPointerDown}
        onPointerMove={handleNavPointerMove}
        onTouchStart={(e) => {
          const t0 = e.touches[0];
          toqueRef.current =
            e.touches.length === 1
              ? { x: t0.clientX, y: t0.clientY, em: Date.now() }
              : null;
        }}
        onTouchEnd={(e) => {
          const ini = toqueRef.current;
          toqueRef.current = null;
          const t1 = e.changedTouches[0];
          if (!ini || !t1 || fullBoard) {
            return;
          }
          const passo = passoDoDeslize(
            t1.clientX - ini.x,
            t1.clientY - ini.y,
            Date.now() - ini.em,
          );
          if (passo === 1) {
            nextSlide();
          } else if (passo === -1) {
            prevSlide();
          }
        }}
        onPointerUp={handleNavPointerUp}
        onPointerCancel={handleNavPointerUp}
        onPointerLeave={() => {
          if (isHoveringNavTarget) {
            setIsHoveringNavTarget(false);
          }
        }}
        onContextMenu={handleContextMenuAvanca}
      />

      <div
        className={`lousa-caneta-overlay${
          ferramenta !== "apontar" ? " is-active" : ""
        }${ferramenta === "borracha" ? " is-eraser" : ""}${
          ferramenta === "texto" ? " is-texto" : ""
        }`}
        onContextMenu={handleContextMenuAvanca}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
      />

      {textoLive && (
        <textarea
          className="lousa-texto-live"
          autoFocus
          rows={1}
          placeholder="texto…"
          style={{
            left: textoLive.telaX,
            top: textoLive.telaY,
            color: corCaneta,
          }}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              confirmarTextoLive(e.currentTarget.value);
            } else if (e.key === "Escape") {
              e.preventDefault();
              textoFechadoRef.current = true;
              setTextoLive(null);
            }
          }}
          onBlur={(e) => confirmarTextoLive(e.currentTarget.value)}
        />
      )}

      {showBar && (
        <div
          className="lousa-caneta-bar"
          role="toolbar"
          aria-label="Caneta ao vivo"
        >
          <button
            type="button"
            className={`lousa-caneta-bar__btn${
              ferramenta === "apontar" ? " is-active" : ""
            }`}
            title="Apontar / navegar (Esc)"
            aria-label="Apontar"
            aria-pressed={ferramenta === "apontar"}
            onClick={() => {
              setFerramenta("apontar");
              setShowStyleMenu(false);
            }}
          >
            <MousePointer2 size={18} />
          </button>

          <div className="lousa-caneta-bar__pen-wrap">
            <button
              type="button"
              className={`lousa-caneta-bar__btn${
                ferramenta === "caneta" ? " is-active" : ""
              }`}
              title="Caneta de giz (G) — clique para estilos"
              aria-label="Caneta"
              aria-pressed={ferramenta === "caneta"}
              onClick={() => {
                if (ferramenta === "caneta") {
                  setShowStyleMenu((v) => !v);
                } else {
                  setFerramenta("caneta");
                  setShowStyleMenu(true);
                }
              }}
            >
              <Pencil size={18} />
            </button>

            {showStyleMenu && (
              <div
                className="lousa-caneta-bar__styles"
                role="menu"
                aria-label="Estilos de giz"
              >
                {(
                  [
                    { id: "giz", label: "giz" },
                    { id: "giz-grosso", label: "giz grosso" },
                    { id: "marca-texto", label: "marca-texto" },
                    { id: "laser", label: "laser (L)" },
                  ] as Array<{ id: EstiloCaneta; label: string }>
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={estiloCaneta === st.id}
                    className={`lousa-caneta-bar__style-item${
                      estiloCaneta === st.id ? " is-active" : ""
                    }`}
                    onClick={() => {
                      setEstiloCaneta(st.id);
                      setFerramenta("caneta");
                      setShowStyleMenu(false);
                    }}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            className={`lousa-caneta-bar__btn${
              ferramenta === "borracha" ? " is-active" : ""
            }`}
            title="Borracha (E)"
            aria-label="Borracha"
            aria-pressed={ferramenta === "borracha"}
            onClick={() => {
              setFerramenta("borracha");
              setShowStyleMenu(false);
            }}
          >
            <Eraser size={18} />
          </button>

          <button
            type="button"
            className={`lousa-caneta-bar__btn${
              ferramenta === "retangulo" ? " is-active" : ""
            }`}
            title="Retângulo ao vivo (R)"
            aria-label="Retângulo"
            aria-pressed={ferramenta === "retangulo"}
            onClick={() => {
              setFerramenta("retangulo");
              setShowStyleMenu(false);
            }}
          >
            <RectangleHorizontal size={18} />
          </button>

          <button
            type="button"
            className={`lousa-caneta-bar__btn${
              ferramenta === "texto" ? " is-active" : ""
            }`}
            title="Texto ao vivo (T)"
            aria-label="Texto"
            aria-pressed={ferramenta === "texto"}
            onClick={() => {
              setFerramenta("texto");
              setShowStyleMenu(false);
            }}
          >
            <Type size={18} />
          </button>

          <button
            type="button"
            className="lousa-caneta-bar__btn"
            title="Limpar riscos do passo (C)"
            aria-label="Limpar passo"
            onClick={clearCurrentStepStrokes}
          >
            <X size={18} />
          </button>

          <div className="lousa-caneta-bar__sep" aria-hidden="true" />

          <div className="lousa-caneta-bar__sep" aria-hidden="true" />

          <button
            type="button"
            className="lousa-caneta-bar__btn lousa-caneta-bar__tema"
            title={`Tema: ${tema.nome} — clique para trocar (Lousa, Estúdio, Readme)`}
            aria-label={`Trocar tema (atual: ${tema.nome})`}
            onClick={() => handleChangeConfig({ tema: proximoTema(tema.id) })}
          >
            <Palette size={18} />
          </button>

          {CORES_CANETA.map((c) => (
            <button
              key={c.hex}
              type="button"
              className={`lousa-caneta-bar__color${
                corCaneta === c.hex ? " is-active" : ""
              }`}
              title={`${c.nome} (${c.tecla})`}
              aria-label={`Cor ${c.nome}`}
              aria-pressed={corCaneta === c.hex}
              style={{ backgroundColor: c.hex }}
              onClick={() => {
                setCorCaneta(c.hex);
                if (ferramenta === "apontar" || ferramenta === "borracha") {
                  setFerramenta("caneta");
                }
              }}
            />
          ))}
        </div>
      )}

      {showBar && onSelectAula && (
        <AulasMenu
          compact
          currentAula={currentAula}
          onSelectAula={onSelectAula}
          config={lousaConfig}
          onChangeConfig={handleChangeConfig}
        />
      )}

      {showSteps && useLeftStepsCard && currentSection && (
        <aside
          className="lousa-section-card"
          aria-label="Passos da seção atual"
        >
          <div className="lousa-section-card__header">
            <span className="lousa-section__badge">{currentSection.icone}</span>
            <span className="lousa-section-card__title">
              {currentSection.titulo}
            </span>
            <span className="lousa-section-card__count">
              {currentLocalStepIndex + 1} de {currentSection.passos.length}
            </span>
          </div>
          <ol className="lousa-section-card__list">
            {currentSection.passos.map((passo, pIdx) => (
              <li
                key={passo.frameIndex}
                className={
                  passo.frameIndex === frameIndex
                    ? "is-current"
                    : passo.frameIndex < frameIndex
                    ? "is-done"
                    : ""
                }
              >
                <button
                  type="button"
                  onClick={() => goToSlide(passo.frameIndex)}
                >
                  <span className="lousa-steps__num">{pIdx + 1}</span>
                  <span className="lousa-steps__name">{passo.nome}</span>
                </button>
              </li>
            ))}
          </ol>
        </aside>
      )}

      {showSteps && (
        <NavegadorPassos
          sections={sections}
          indiceAtual={frameIndex}
          aoEscolher={goToSlide}
          mostrarPassosDaSecao={!useLeftStepsCard}
          cabecalhoExtra={
            <button
              type="button"
              className={`lousa-destaque-btn${
                focusEnabled ? " is-active" : ""
              }`}
              aria-pressed={focusEnabled}
              title="Ligar/desligar foco (D)"
              onClick={toggleFocus}
            >
              destaque
            </button>
          }
        />
      )}

      {showBar && (
        <div
          className="lousa-bar"
          role="toolbar"
          aria-label="Navegação"
          onClick={(e) => {
            // sem foco preso num botão da barra: as teclas (F, setas...)
            // continuam valendo depois do clique
            // o alvo pode ser o desenho (svg) dentro do botão
            if (e.target instanceof Element) {
              e.target.closest("button")?.blur();
            }
          }}
        >
          <button
            type="button"
            className="lousa-bar__arrow"
            onClick={prevSlide}
            disabled={frameIndex === 0}
            aria-label="Passo anterior"
          >
            <ArrowLeft size={22} />
          </button>
          <div className="lousa-bar__groups">
            {sections.map((section, sIdx) => (
              <div
                key={`${section.titulo}-${sIdx}`}
                className="lousa-bar__dots"
              >
                {section.passos.map((passo) => (
                  <button
                    type="button"
                    key={passo.frameIndex}
                    title={passo.nome}
                    aria-label={`Ir para o passo ${passo.frameIndex + 1}`}
                    className={
                      passo.frameIndex === frameIndex
                        ? "lousa-dot is-current"
                        : passo.frameIndex < frameIndex
                        ? "lousa-dot is-done"
                        : "lousa-dot"
                    }
                    style={
                      passo.frameIndex === frameIndex && subStep.total > 0
                        ? ({
                            "--sub-progress": `${Math.round(
                              (subStep.current / subStep.total) * 100,
                            )}%`,
                          } as React.CSSProperties)
                        : undefined
                    }
                    onClick={() => goToSlide(passo.frameIndex)}
                  />
                ))}
              </div>
            ))}
          </div>
          <button
            type="button"
            className="lousa-bar__arrow"
            onClick={nextSlide}
            disabled={frameIndex === frames.length - 1}
            aria-label="Próximo passo"
          >
            <ArrowRight size={22} />
          </button>
          <button
            type="button"
            className="lousa-bar__arrow lousa-bar__fim"
            onClick={irParaOFim}
            disabled={frameIndex === frames.length - 1}
            title="Ir para o fim, com tudo revelado (End)"
            aria-label="Ir para o fim"
          >
            <ArrowRightToLine size={22} />
          </button>
          {!isFlatMode && sections[currentSectionIndex]?.titulo && (
            <span className="lousa-bar__section">
              {sections[currentSectionIndex].titulo}
            </span>
          )}
          <span className="lousa-bar__count">
            {frameIndex + 1} / {frames.length}
          </span>
          <button
            type="button"
            className={`lousa-bar__full${fullBoard ? " is-active" : ""}`}
            aria-pressed={fullBoard}
            title="Quadro inteiro (F)"
            onClick={toggleFullBoard}
          >
            quadro inteiro
          </button>
          <button
            type="button"
            className={`lousa-bar__full${mostrarCelular ? " is-active" : ""}`}
            aria-pressed={mostrarCelular}
            title="Controlar pelo celular"
            onClick={() => {
              setMostrarCelular((v) => !v);
              vinculo.ligar();
            }}
          >
            <Smartphone size={18} />
          </button>
        </div>
      )}

      {mostrarCelular && vinc.sala && (
        <div
          className="lousa-celular"
          role="dialog"
          aria-label="Controle pelo celular"
        >
          <strong>Controlar pelo celular</strong>
          <QrCode texto={linkDoControle(vinc.sala)} tamanho={180} />
          <span>
            {vinc.status === "conectado"
              ? "Celular conectado"
              : vinc.status === "erro"
              ? "Não foi possível abrir a sala"
              : vinc.status === "aguardando"
              ? "Leia o QR code com a câmera do celular"
              : "Abrindo a sala…"}
          </span>
          <a
            href={linkDoControle(vinc.sala)}
            target="_blank"
            rel="noopener noreferrer"
          >
            {linkDoControle(vinc.sala)}
          </a>
          <button
            type="button"
            onClick={() => {
              vinculo.novaSala();
              setMostrarCelular(false);
            }}
          >
            Desvincular (QR novo)
          </button>
        </div>
      )}

      {(material.length > 0 || textoDoMaterial) && (
        <div className="lousa-material">
          {/* com texto, o botão abre o painel de leitura; sem texto, mantém os links */}
          {textoDoMaterial ? (
            <>
              {mostrarMaterial && (
                <div className="lousa-material__painel" tabIndex={-1}>
                  <div className="lousa-material__texto">
                    <MarkdownSimples texto={textoDoMaterial} />
                  </div>
                  {material.length > 0 && (
                    <ul className="lousa-material__lista">
                      {material.map((m) => (
                        <li key={m.url}>
                          <a
                            href={m.url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {m.titulo}
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
              <button
                type="button"
                className="lousa-material__btn"
                aria-expanded={mostrarMaterial}
                onClick={() => setMostrarMaterial((v) => !v)}
              >
                <BookOpen size={15} />
                Material
              </button>
            </>
          ) : (
            <>
              {mostrarMaterial && material.length > 1 && (
                <ul className="lousa-material__lista">
                  {material.map((m) => (
                    <li key={m.url}>
                      <a href={m.url} target="_blank" rel="noopener noreferrer">
                        {m.titulo}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
              {material.length === 1 ? (
                <a
                  className="lousa-material__btn"
                  href={material[0].url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={material[0].url}
                >
                  <BookOpen size={15} />
                  Material
                </a>
              ) : (
                <button
                  type="button"
                  className="lousa-material__btn"
                  aria-expanded={mostrarMaterial}
                  onClick={() => setMostrarMaterial((v) => !v)}
                >
                  <BookOpen size={15} />
                  Material ({material.length})
                </button>
              )}
            </>
          )}
        </div>
      )}

      {onExit && (
        <button
          type="button"
          className="lousa-sair-btn"
          title="Sair da apresentação (Esc)"
          onClick={() => onExit(indiceParaEditor(frameIndexRef.current))}
        >
          Sair (Esc)
        </button>
      )}

      {/* Quadro livre ocupando a janela toda, sem borda de slide */}
      <div
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
        }}
      >
        <Excalidraw
          excalidrawAPI={loadExcalidrawAPI}
          initialData={carregarDadosIniciais}
          onChange={(_els, st) => atualizarPontilhado(st)}
          viewModeEnabled
          presentationModeEnabled
          langCode={langCode}
        />
        <canvas ref={effectsCanvasRef} className="lousa-efeitos-canvas" />
      </div>
    </div>
  );
}

export const ELEMENTS_CHANNEL_NAME = "excalidraw-elements";
export const NEED_DATA_MESSAGE = "NEED_DATA";

export function Presentation({
  onExit,
}: {
  onExit?: (frameIndex: number) => void;
} = {}) {
  const [elements, setElements] = useState<ExcalidrawElement[]>([]);
  const [appState, setAppState] = useState<Readonly<AppState | null>>();
  const [files, setFiles] = useState<BinaryFiles | null>(null);
  const [currentAula, setCurrentAula] = useState<string | null>(null);

  useEffect(() => {
    const channel = new BroadcastChannel(ELEMENTS_CHANNEL_NAME);
    const messageHandler = (
      event: MessageEvent<
        { elements: ExcalidrawElement[]; appState: Readonly<AppState> } | string
      >,
    ) => {
      if (typeof event.data !== "string") {
        setAppState(event.data.appState);
        setElements(event.data.elements);
        setFiles(null);
      }
    };
    channel.addEventListener("message", messageHandler);
    channel.postMessage(NEED_DATA_MESSAGE);
    return () => {
      channel.removeEventListener("message", messageHandler);
    };
  }, []);

  const handleSelectAula = useCallback(async (aula: AulaInfo) => {
    try {
      const data = await loadAulaFromUrl(aula.path);
      setElements((data.elements ?? []) as ExcalidrawElement[]);
      setAppState((prev) =>
        prev
          ? ({ ...prev, ...data.appState } as AppState)
          : (data.appState as AppState),
      );
      setFiles(data.files ?? null);
      setCurrentAula(aula.path);
    } catch (error) {
      window.alert(
        error instanceof Error
          ? error.message
          : "Não foi possível carregar a aula.",
      );
    }
  }, []);

  const frames = useMemo(() => ordenarMolduras(elements), [elements]);
  const semConteudo = frames.length === 0 || !appState;

  // Link #presentation=N aberto a frio (nenhuma guia do editor respondeu e
  // nenhuma aula foi escolhida): em vez da tela em branco, volta ao início.
  useEffect(() => {
    if (!semConteudo || !onExit) {
      return;
    }
    const timer = window.setTimeout(() => onExit(0), 1500);
    return () => window.clearTimeout(timer);
  }, [semConteudo, onExit]);

  if (semConteudo) {
    return (
      <div className="presentation-presentation">
        <AulasMenu
          compact
          currentAula={currentAula}
          onSelectAula={handleSelectAula}
        />
        <div>
          <h1>Blank presentation</h1>
          <p>
            Learn how to make a presentation{" "}
            <a href="https://github.com/excalidraw-smart-presentation/excalidraw-smart-presentation.github.io?tab=readme-ov-file#excalidraw-smart-presentation">
              here
            </a>
          </p>
        </div>
      </div>
    );
  }
  const frameIndex = getFrameIndexFromLink(window.location.href);
  const initialFrameIndex =
    frameIndex < 0 || frameIndex >= frames.length ? 0 : frameIndex;
  return (
    <PresentationScene
      key={currentAula ?? "broadcast"}
      appState={appState}
      elements={elements}
      frames={frames}
      initialFrameIndex={currentAula ? 0 : initialFrameIndex}
      files={files}
      currentAula={currentAula}
      onSelectAula={handleSelectAula}
      onExit={onExit}
    />
  );
}
