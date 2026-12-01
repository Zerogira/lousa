import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Excalidraw } from "@excalidraw/excalidraw";
import {
  animate,
  animationStartTime,
} from "excalidraw-app/presentation/animation";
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
import { updateStaleImageStatuses } from "../data/FileManager";
import { AulasMenu } from "../lousa/AulasMenu";
import { loadAulaFromUrl } from "../lousa/loadAula";

import { prepareChalkOverlay } from "./chalkDraw";

import "./Presentation.scss";

import type { AulaInfo } from "../lousa/loadAula";

const RE_PRESENTATION_LINK = /^#presentation=(\d+)$/;
const BOARD_TRANSITION_MS = 550;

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
}) {
  const {
    appState,
    elements,
    frames,
    initialFrameIndex = 0,
    files,
    currentAula,
    onSelectAula,
  } = props;
  const [loadedInitialFrame, setLoadedInitialFrame] = useState(false);
  const [frameIndex, setFrameIndex] = useState(initialFrameIndex);
  const [fullBoard, setFullBoard] = useState(false);
  const [isTransitioningBoard, setIsTransitioningBoard] = useState(false);
  const boardAnimRef = useRef<number | null>(null);
  const chalkOverlayRef = useRef<HTMLDivElement>(null);

  const [excalidrawAPI, setExcalidrawAPI] =
    useState<ExcalidrawImperativeAPI | null>(null);

  const renderFrame = useCallback(
    async (newFrameIndex: number) => {
      if (!excalidrawAPI) {
        return;
      }
      const newFrame = frames[newFrameIndex];
      const currentFrame = frames[frameIndex];

      const oldFrameElements = getPositionedElementsForFrame(
        currentFrame,
        elements,
      );
      const newFrameElements = getPositionedElementsForFrame(
        newFrame,
        elements,
      );

      const oldElementsMap = buildElementMap(oldFrameElements);
      const newElementsMap = buildElementMap(newFrameElements);

      const useChalkDraw = Boolean(
        newFrame.customData?.chalkDraw ??
          (appState as Record<string, any>).chalkDraw,
      );

      let animateOptions:
        | {
            hiddenNewKeys?: Set<string>;
            onProgress?: (progress: number) => void;
            onComplete?: () => void;
          }
        | undefined;

      if (
        useChalkDraw &&
        chalkOverlayRef.current &&
        newFrameIndex !== frameIndex
      ) {
        const addedElements: ExcalidrawElement[] = [];
        const hiddenNewKeys = new Set<string>();
        for (const [key, el] of newElementsMap.entries()) {
          if (!oldElementsMap.has(key)) {
            addedElements.push(el);
            hiddenNewKeys.add(key);
          }
        }
        if (addedElements.length > 0) {
          const controller = await prepareChalkOverlay({
            addedElements,
            appState,
            files,
            frameWidth: newFrame.width,
            frameHeight: newFrame.height,
            container: chalkOverlayRef.current,
          });
          animateOptions = {
            hiddenNewKeys,
            onProgress: controller.update,
            onComplete: controller.cleanup,
          };
        }
      }

      setFrameIndex(newFrameIndex);
      requestAnimationFrame((timestamp) =>
        animate(
          timestamp,
          excalidrawAPI,
          oldElementsMap,
          newElementsMap,
          animateOptions,
        ),
      );
    },
    [appState, elements, excalidrawAPI, files, frameIndex, frames],
  );

  // Render initial frame and initial state
  useEffect(() => {
    if (loadedInitialFrame || !excalidrawAPI) {
      return;
    }
    // Disable rAF throttle since we handle our own rAF
    window.EXCALIDRAW_THROTTLE_RENDER = false;
    renderFrame(initialFrameIndex);
    setTimeout(
      () =>
        excalidrawAPI.updateScene({
          appState: {
            theme: appState.theme,
            viewBackgroundColor: appState.viewBackgroundColor,
          },
        }),
      0,
    );
    setLoadedInitialFrame(true);
  }, [
    appState,
    excalidrawAPI,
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

  // Presentation div observer to know by how much we need to zoom in
  const presentationSceneDiv = useRef<HTMLDivElement>(null);
  const [presentationWidth, setPresentationWidth] = useState(1);
  const [presentationHeight, setPresentationHeight] = useState(1);
  // We want the height, the width, or both to exactly fit the screen
  const scale = Math.min(
    presentationWidth / frames[frameIndex].width,
    presentationHeight / frames[frameIndex].height,
  );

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

  // Update zoom whenever scale changes
  useEffect(() => {
    if (!excalidrawAPI || fullBoard || isTransitioningBoard) {
      return;
    }
    setTimeout(
      () =>
        excalidrawAPI.updateScene({
          appState: { zoom: { value: scale as NormalizedZoomValue } },
        }),
      0,
    );
  }, [excalidrawAPI, scale, fullBoard, isTransitioningBoard]);

  const toggleFullBoard = useCallback(() => {
    if (!excalidrawAPI || isTransitioningBoard || animationStartTime !== null) {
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
      presentationWidth,
      presentationHeight,
      1,
    );
    const boardCam = cameraForBox(
      computeBoardBounds(frames, elements),
      presentationWidth,
      presentationHeight,
      0.92,
    );

    const entering = !fullBoard;
    const fromCam = entering ? stepCam : boardCam;
    const toCam = entering ? boardCam : stepCam;

    const fromCenterX =
      -fromCam.scrollX + presentationWidth / (2 * fromCam.zoom);
    const fromCenterY =
      -fromCam.scrollY + presentationHeight / (2 * fromCam.zoom);
    const toCenterX = -toCam.scrollX + presentationWidth / (2 * toCam.zoom);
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
        Math.min((ts - startTime) / BOARD_TRANSITION_MS, 1),
      );
      const cx = fromCenterX + (toCenterX - fromCenterX) * p;
      const cy = fromCenterY + (toCenterY - fromCenterY) * p;
      const z = fromCam.zoom + (toCam.zoom - fromCam.zoom) * p;
      const scrollX = presentationWidth / (2 * z) - cx;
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
              scrollX: 0,
              scrollY: 0,
              zoom: { value: scale as NormalizedZoomValue },
            },
          });
          setTimeout(() => excalidrawAPI.refresh(), 0);
        }
      }
    };

    boardAnimRef.current = requestAnimationFrame(step);
  }, [
    elements,
    excalidrawAPI,
    frameIndex,
    frames,
    fullBoard,
    isTransitioningBoard,
    presentationHeight,
    presentationWidth,
    scale,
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
    if (animationStartTime === null && frameIndex !== frames.length - 1) {
      renderFrame(frameIndex + 1);
    }
  }, [frameIndex, frames.length, fullBoard, isTransitioningBoard, renderFrame]);

  const prevSlide = useCallback(() => {
    if (fullBoard || isTransitioningBoard) {
      return;
    }
    if (animationStartTime === null && frameIndex !== 0) {
      renderFrame(frameIndex - 1);
    }
  }, [frameIndex, fullBoard, isTransitioningBoard, renderFrame]);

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
        animationStartTime === null &&
        index !== frameIndex &&
        index >= 0 &&
        index < frames.length
      ) {
        renderFrame(index);
      }
    },
    [frameIndex, frames.length, fullBoard, isTransitioningBoard, renderFrame],
  );

  // Lousa: painel de passos (P), barra de navegação (B) e quadro inteiro (F)
  const [showSteps, setShowSteps] = useState(true);
  const [showBar, setShowBar] = useState(true);
  useEffect(() => {
    const handleToggle = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === "p") {
        setShowSteps((v) => !v);
      } else if (key === "b") {
        setShowBar((v) => !v);
      } else if (key === "f") {
        toggleFullBoard();
      } else if (e.key === "Home") {
        goToSlide(0);
      } else if (e.key === "End") {
        goToSlide(frames.length - 1);
      }
    };
    document.addEventListener("keydown", handleToggle, true);
    return () => document.removeEventListener("keydown", handleToggle, true);
  }, [frames.length, goToSlide, toggleFullBoard]);

  const stepName = (frame: ExcalidrawFrameElement, index: number) =>
    (frame.name || `Passo ${index + 1}`).replace(/^\s*\d+\s*[-.:)]\s*/, "");

  // Render
  return (
    <div className="presentation-presentation" ref={presentationSceneDiv}>
      {/* Used for navigating slides using the mouse */}
      <div className="presentation-overlays">
        <div className="presentation-overlay" onClick={prevSlide}></div>
        <div className="presentation-overlay" onClick={nextSlide}></div>
      </div>

      {showBar && onSelectAula && (
        <AulasMenu
          compact
          currentAula={currentAula}
          onSelectAula={onSelectAula}
        />
      )}

      {showSteps && (
        <nav className="lousa-steps" aria-label="Passos">
          <div className="lousa-steps__title">passos</div>
          <ol>
            {frames.map((frame, index) => (
              <li
                key={frame.id}
                className={
                  index === frameIndex
                    ? "is-current"
                    : index < frameIndex
                    ? "is-done"
                    : ""
                }
              >
                <button type="button" onClick={() => goToSlide(index)}>
                  <span className="lousa-steps__num">{index + 1}</span>
                  <span className="lousa-steps__name">
                    {stepName(frame, index)}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
      )}

      {showBar && (
        <div className="lousa-bar" role="toolbar" aria-label="Navegação">
          <button
            type="button"
            className="lousa-bar__arrow"
            onClick={prevSlide}
            disabled={frameIndex === 0}
            aria-label="Passo anterior"
          >
            ←
          </button>
          <div className="lousa-bar__dots">
            {frames.map((frame, index) => (
              <button
                type="button"
                key={frame.id}
                title={stepName(frame, index)}
                aria-label={`Ir para o passo ${index + 1}`}
                className={
                  index === frameIndex
                    ? "lousa-dot is-current"
                    : index < frameIndex
                    ? "lousa-dot is-done"
                    : "lousa-dot"
                }
                onClick={() => goToSlide(index)}
              />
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
          <span className="lousa-bar__count">
            {frameIndex + 1} / {frames.length}
          </span>
        </div>
      )}

      {/* We want the canvas to be in a div that has the exact same size as the scaled (zoomed in) frame */}
      {/* The rest is going to be black through the outer div */}
      <div
        style={
          fullBoard || isTransitioningBoard
            ? { position: "relative", width: "100%", height: "100%" }
            : {
                position: "relative",
                width: `${frames[frameIndex].width * scale}px`,
                height: `${frames[frameIndex].height * scale}px`,
              }
        }
      >
        <Excalidraw
          excalidrawAPI={loadExcalidrawAPI}
          viewModeEnabled
          presentationModeEnabled
        />
        <div ref={chalkOverlayRef} className="lousa-chalk-overlay" />
      </div>
    </div>
  );
}

export const ELEMENTS_CHANNEL_NAME = "excalidraw-elements";
export const NEED_DATA_MESSAGE = "NEED_DATA";

export function Presentation() {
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
    />
  );
}
