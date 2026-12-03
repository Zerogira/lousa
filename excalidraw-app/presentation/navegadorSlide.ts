import type {
  ExcalidrawElement,
  ExcalidrawFrameElement,
} from "@excalidraw/element/types";

export interface AlvoNavegacao {
  element: ExcalidrawElement;
  frameIndex: number;
}

const pointInElementBox = (
  el: ExcalidrawElement,
  sceneX: number,
  sceneY: number,
): boolean =>
  sceneX >= el.x &&
  sceneX <= el.x + el.width &&
  sceneY >= el.y &&
  sceneY <= el.y + el.height;

/**
 * Encontra o primeiro elemento clicável (`customData.irPara`) cujo retângulo contém `(sceneX, sceneY)`
 * e resolve o índice da moldura de destino (por `id` ou por `name`).
 */
export const encontrarAlvoNavegacao = (
  elements: readonly ExcalidrawElement[],
  frames: readonly ExcalidrawFrameElement[],
  sceneX: number,
  sceneY: number,
): AlvoNavegacao | null => {
  for (let i = elements.length - 1; i >= 0; i--) {
    const el = elements[i];
    if (el.isDeleted || el.opacity <= 0) {
      continue;
    }
    const irPara = el.customData?.irPara;
    if (typeof irPara !== "string" || !irPara) {
      continue;
    }
    if (!pointInElementBox(el, sceneX, sceneY)) {
      continue;
    }
    const byId = frames.findIndex((f) => f.id === irPara);
    if (byId !== -1) {
      return { element: el, frameIndex: byId };
    }
    const byName = frames.findIndex((f) => f.name === irPara);
    if (byName !== -1) {
      return { element: el, frameIndex: byName };
    }
  }
  return null;
};
