import { exportToSvg } from "@excalidraw/excalidraw";
import { newElement } from "@excalidraw/element";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { AppState, BinaryFiles } from "@excalidraw/excalidraw/types";

export interface ChalkOverlayController {
  update: (progress: number) => void;
  cleanup: () => void;
}

/**
 * Gera uma camada SVG sobreposta para os elementos novos do passo e anima
 * o traço com `stroke-dasharray` / `stroke-dashoffset`.
 */
export const prepareChalkOverlay = async (opts: {
  addedElements: ExcalidrawElement[];
  appState: Readonly<AppState>;
  files?: BinaryFiles | null;
  frameWidth: number;
  frameHeight: number;
  overlayRect?: { left: number; top: number; width: number; height: number };
  container: HTMLElement;
}): Promise<ChalkOverlayController> => {
  const {
    addedElements,
    appState,
    files,
    frameWidth,
    frameHeight,
    overlayRect,
    container,
  } = opts;

  // Âncora invisível para manter o viewBox exatamente igual ao tamanho da moldura
  const anchor = newElement({
    type: "rectangle",
    x: 0,
    y: 0,
    width: frameWidth,
    height: frameHeight,
    strokeColor: "transparent",
    backgroundColor: "transparent",
    opacity: 0,
  });

  const svg = await exportToSvg({
    elements: [anchor, ...addedElements],
    appState: {
      ...appState,
      exportBackground: false,
      viewBackgroundColor: "transparent",
      theme: "dark",
    },
    files: files ?? null,
    exportPadding: 0,
  });

  svg.removeAttribute("width");
  svg.removeAttribute("height");
  svg.setAttribute("viewBox", `0 0 ${frameWidth} ${frameHeight}`);

  const paths: Array<{ el: SVGPathElement; length: number }> = [];
  for (const path of Array.from(svg.querySelectorAll("path"))) {
    if (typeof path.getTotalLength === "function") {
      const length = path.getTotalLength();
      if (length > 0) {
        path.style.strokeDasharray = `${length}`;
        path.style.strokeDashoffset = `${length}`;
        paths.push({ el: path, length });
      }
    }
  }

  const texts = Array.from(svg.querySelectorAll("text"));
  for (const textEl of texts) {
    textEl.style.opacity = "0";
  }

  if (overlayRect) {
    container.style.left = `${overlayRect.left}px`;
    container.style.top = `${overlayRect.top}px`;
    container.style.width = `${overlayRect.width}px`;
    container.style.height = `${overlayRect.height}px`;
  }

  container.innerHTML = "";
  container.appendChild(svg);

  return {
    update: (progress: number) => {
      const clamped = Math.max(0, Math.min(1, progress));
      for (const { el, length } of paths) {
        el.style.strokeDashoffset = `${length * (1 - clamped)}`;
      }
      const textOpacity = clamped <= 0.35 ? 0 : (clamped - 0.35) / 0.65;
      for (const textEl of texts) {
        textEl.style.opacity = `${textOpacity}`;
      }
    },
    cleanup: () => {
      container.innerHTML = "";
    },
  };
};
