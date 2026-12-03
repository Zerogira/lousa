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
import { resolverLousaConfig, salvarConfigLocal } from "../lousa/config";
import { loadAulaFromUrl } from "../lousa/loadAula";
import { buildSections } from "../lousa/sections";
import { NavegadorPassos } from "../lousa/NavegadorPassos";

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
import { baixarVideoBlob, iniciarGravacaoAula } from "./gravarAula";
import {
  aplicarFocoNoPasso,
  calcularCaixaCameraPasso,
  criarLinhaDoTempo,
  estadoNoInstante,
  resolverVelocidade,
} from "./linhaDoTempo";
import { encontrarAlvoNavegacao } from "./navegadorSlide";
import { ehChromeApresentacao } from "./chromeApresentacao";

import "./Presentation.scss";

import type {
  CanetaRenderEntry,
  EstiloCaneta,
  FerramentaCaneta,
  RiscoCaneta,
} from "./efeitos/caneta";
import type { ChalkEffectController } from "./efeitos/chalkDraw";
import type { GravacaoController } from "./gravarAula";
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
) => {
  const zoom = Math.min(
    (vpW * paddingFactor) / box.width,
    (vpH * paddingFactor) / box.height,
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

const getPositionedElementsForFrame = (
  frame: ExcalidrawFrameElement,
  allElements: ExcalidrawElement[],
) =>
  allElements
    .filter((e) => e.frameId === frame.id)
    .map((e) => ({
      ...e,
      x: e.x - frame.x,
      y: e.y - frame.y,
    }));

const getBaseKey = (e: ExcalidrawElement) =>
  `${e.type}-${e.customData?.name ?? e.id}`;

// Build map of element name to element, if element name is repeated within the same frame
// give it a _N suffix where N starts from 1
const buildElementMap = (
  frameElements: ExcalidrawElement[],
): Map<string, ExcalidrawElement> => {
  const map = new Map<string, ExcalidrawElement>();
  const counts = new Map<string, number>();
  for (const element of frameElements) {
    const baseKey = getBaseKey(element);
    let key = baseKey;
    // If this key is already used, append a suffix.
    if (map.has(key)) {
      const count = (counts.get(baseKey) ?? 0) + 1;
      counts.set(baseKey, count);
      key = `${baseKey}-${count}`;
    } else {
      counts.set(baseKey, 0);
    }
    map.set(key, element);
  }
  return map;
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
    elements,
    frames,
    initialFrameIndex = 0,
    files,
    currentAula,
    onSelectAula,
    onExit,
    onFrameChange,
  } = props;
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
  const frameIndexRef = useRef(frameIndex);
  frameIndexRef.current = frameIndex;
  useEffect(() => {
    onFrameChange?.(frameIndex);
  }, [frameIndex, onFrameChange]);
  const fullBoardRef = useRef(fullBoard);
  fullBoardRef.current = fullBoard;
  const [isRecording, setIsRecording] = useState(false);
  const recorderRef = useRef<GravacaoController | null>(null);
  const prevStepCamRef = useRef<{
    scrollX: number;
    scrollY: number;
    zoom: number;
  } | null>(null);
  const stepCamAnimRef = useRef<number | null>(null);
  const isSectionSlidingRef = useRef(false);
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
    const box = calcularCaixaCameraPasso(currentFrame, frameEls);
    return cameraForBox(box, canvasViewportWidth, presentationHeight, 0.92);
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

      const oldFrameElements = aplicarFocoNoPasso(
        currentFrame,
        getPositionedElementsForFrame(currentFrame, elements),
        focusEnabled,
      );
      const newFrameElements = aplicarFocoNoPasso(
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
      const deslizaEntreSecoes =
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
        const fromBox = calcularCaixaCameraPasso(
          currentFrame,
          getPositionedElementsForFrame(currentFrame, elements),
        );
        const toBox = calcularCaixaCameraPasso(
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
        await new Promise<void>((resolve) => {
          let slideStart: number | null = null;
          const slideTick = (ts: number) => {
            if (slideStart === null) {
              slideStart = ts;
            }
            const raw = Math.min(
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
      }

      setFrameIndex(newFrameIndex);

      if (tl.revelar === "clique" && tl.groups.length > 0) {
        revealedCountRef.current = 0;
        setSubStep({ current: 0, total: tl.groups.length });
        await runTimelineLoop(tl, 0);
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
      presentationHeight,
      runTimelineLoop,
      stopActiveTimeline,
      syncFlowEffects,
    ],
  );

  const toggleRecording = useCallback(async () => {
    if (isRecording) {
      const ctrl = recorderRef.current;
      recorderRef.current = null;
      setIsRecording(false);
      if (ctrl) {
        const blob = await ctrl.stop();
        if (blob) {
          baixarVideoBlob(blob);
        }
      }
      return;
    }
    const container = presentationSceneDiv.current;
    if (!container) {
      return;
    }
    try {
      const ctrl = iniciarGravacaoAula(
        container,
        appState.viewBackgroundColor || "#121417",
      );
      recorderRef.current = ctrl;
      setIsRecording(true);
    } catch {
      setIsRecording(false);
    }
  }, [appState.viewBackgroundColor, isRecording]);

  useEffect(() => {
    return () => {
      recorderRef.current?.stop().catch(() => {});
    };
  }, []);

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
      const oldEls = aplicarFocoNoPasso(
        currentFrame,
        getPositionedElementsForFrame(currentFrame, elements),
        focusEnabled,
      );
      const newEls = aplicarFocoNoPasso(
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
    if (!lousaConfig.bordaApresentacao || fullBoard) {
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
  }, [frameIndex, frames, fullBoard, lousaConfig.bordaApresentacao]);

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
            viewBackgroundColor: appState.viewBackgroundColor,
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
    const prev = prevStepCamRef.current;
    prevStepCamRef.current = stepCamera;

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
    const stepCam = cameraForBox(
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
    const boardCam = cameraForBox(
      computeBoardBounds(frames, elements),
      canvasViewportWidth,
      presentationHeight,
      0.92,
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

    const visibleElements = elements.filter((el) => !el.isDeleted);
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
          excalidrawAPI.updateScene({
            elements: getPositionedElementsForFrame(currentFrame, elements),
            appState: {
              scrollX: stepCamera.scrollX,
              scrollY: stepCamera.scrollY,
              zoom: { value: stepCamera.zoom as NormalizedZoomValue },
            },
          });
        }
      }
    };

    boardAnimRef.current = requestAnimationFrame(step);
  }, [
    canvasViewportWidth,
    elements,
    excalidrawAPI,
    frameIndex,
    frames,
    fullBoard,
    isTransitioningBoard,
    lousaConfig.velocidade,
    presentationHeight,
    stepCamera,
  ]);

  useEffect(() => {
    return () => {
      if (boardAnimRef.current !== null) {
        cancelAnimationFrame(boardAnimRef.current);
      }
    };
  }, []);

  const nextSlide = useCallback(() => {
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
    if (fullBoard || isTransitioningBoard) {
      return;
    }
    if (isAnimatingRef.current) {
      finishCurrentAnimation();
      return;
    }
    const tl = timelineRef.current;
    if (tl && tl.revelar === "clique" && revealedCountRef.current > 0) {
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
      if (!fullBoardRef.current) {
        return {
          stepIdx: frameIndexRef.current,
          x: scenePt.x,
          y: scenePt.y,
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
    [excalidrawAPI, frames],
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
      const risco: RiscoCaneta = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        pontos: [{ x: pt.x, y: pt.y, pressure: e.pressure || undefined }],
        cor: corCaneta,
        estilo: estiloCaneta,
        createdAt: performance.now(),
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
        e.target instanceof HTMLTextAreaElement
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
        // Com a caneta (ou o menu de estilos) ativa, o primeiro Esc volta a
        // apontar; o seguinte sai da apresentação.
        if (
          onExitRef.current &&
          ferramentaRef.current === "apontar" &&
          !showStyleMenuRef.current
        ) {
          onExitRef.current(frameIndexRef.current);
          return;
        }
        setFerramenta("apontar");
        setShowStyleMenu(false);
        return;
      }
      if (key === "g") {
        setFerramenta("caneta");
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
        goToSlide(frames.length - 1);
      }
    };
    document.addEventListener("keydown", handleToggle, true);
    return () => document.removeEventListener("keydown", handleToggle, true);
  }, [
    clearCurrentStepStrokes,
    frames.length,
    goToSlide,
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

  // Render
  return (
    <div
      className="presentation-presentation"
      ref={presentationSceneDiv}
      style={{ background: appState.viewBackgroundColor }}
    >
      {/* Used for navigating slides using the mouse */}
      <div
        className={`presentation-overlays${
          isHoveringNavTarget ? " is-nav-hover" : ""
        }`}
        onPointerMove={(e) => {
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
          const container = presentationSceneDiv.current;
          if (!container) {
            return;
          }
          const rect = container.getBoundingClientRect();
          const st = excalidrawAPI.getAppState();
          const scenePt = telaParaCena(
            e.clientX - rect.left,
            e.clientY - rect.top,
            {
              scrollX: st.scrollX,
              scrollY: st.scrollY,
              zoom: st.zoom.value,
            },
          );
          const hit = encontrarAlvoNavegacao(
            excalidrawAPI.getSceneElements(),
            frames,
            scenePt.x,
            scenePt.y,
          );
          setIsHoveringNavTarget(hit !== null);
        }}
        onPointerLeave={() => {
          if (isHoveringNavTarget) {
            setIsHoveringNavTarget(false);
          }
        }}
      >
        <div
          className="presentation-overlay"
          onClick={(e) => {
            if (!fullBoard && excalidrawAPI && presentationSceneDiv.current) {
              const rect = presentationSceneDiv.current.getBoundingClientRect();
              const st = excalidrawAPI.getAppState();
              const scenePt = telaParaCena(
                e.clientX - rect.left,
                e.clientY - rect.top,
                {
                  scrollX: st.scrollX,
                  scrollY: st.scrollY,
                  zoom: st.zoom.value,
                },
              );
              const hit = encontrarAlvoNavegacao(
                excalidrawAPI.getSceneElements(),
                frames,
                scenePt.x,
                scenePt.y,
              );
              if (hit) {
                goToSlide(hit.frameIndex);
                return;
              }
            }
            prevSlide();
          }}
        ></div>
        <div
          className="presentation-overlay"
          onClick={(e) => {
            if (!fullBoard && excalidrawAPI && presentationSceneDiv.current) {
              const rect = presentationSceneDiv.current.getBoundingClientRect();
              const st = excalidrawAPI.getAppState();
              const scenePt = telaParaCena(
                e.clientX - rect.left,
                e.clientY - rect.top,
                {
                  scrollX: st.scrollX,
                  scrollY: st.scrollY,
                  zoom: st.zoom.value,
                },
              );
              const hit = encontrarAlvoNavegacao(
                excalidrawAPI.getSceneElements(),
                frames,
                scenePt.x,
                scenePt.y,
              );
              if (hit) {
                goToSlide(hit.frameIndex);
                return;
              }
            }
            nextSlide();
          }}
        ></div>
      </div>

      <div
        className={`lousa-caneta-overlay${
          ferramenta !== "apontar" ? " is-active" : ""
        }${ferramenta === "borracha" ? " is-eraser" : ""}`}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
      />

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
            ↖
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
              ✎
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
            ⌫
          </button>

          <button
            type="button"
            className="lousa-caneta-bar__btn"
            title="Limpar riscos do passo (C)"
            aria-label="Limpar passo"
            onClick={clearCurrentStepStrokes}
          >
            ✕
          </button>

          <div className="lousa-caneta-bar__sep" aria-hidden="true" />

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
          style={showSteps ? { left: "calc(50% - 130px)" } : undefined}
        >
          <button
            type="button"
            className="lousa-bar__arrow"
            onClick={prevSlide}
            disabled={frameIndex === 0}
            aria-label="Passo anterior"
          >
            ←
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
            →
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
            className={`lousa-rec-btn${isRecording ? " is-recording" : ""}`}
            aria-pressed={isRecording}
            title={
              isRecording
                ? "Parar gravação e baixar vídeo"
                : "Gravar aula em vídeo (WebM)"
            }
            onClick={toggleRecording}
          >
            <span className="lousa-rec-btn__dot" aria-hidden="true" />
            <span>{isRecording ? "Parar" : "Gravar"}</span>
          </button>
        </div>
      )}

      {onExit && (
        <button
          type="button"
          className="lousa-sair-btn"
          title="Sair da apresentação (Esc)"
          onClick={() => onExit(frameIndexRef.current)}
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

  const frames = useMemo(() => {
    const res = elements.filter(
      (e): e is ExcalidrawFrameElement => e.type === "frame",
    );
    res.sort((e1, e2) => e1.y - e2.y);
    return res;
  }, [elements]);
  if (frames.length === 0 || !appState) {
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
