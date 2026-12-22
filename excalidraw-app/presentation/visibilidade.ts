/**
 * O que aparece em cada passo. Usado pela apresentação e pelo espelho do
 * celular, para os dois mostrarem a mesma coisa.
 */
import type {
  ExcalidrawElement,
  ExcalidrawFrameElement,
} from "@excalidraw/element/types";

import { aplicarFocoDoPasso } from "./fluxograma";

/** Peças da moldura, em coordenadas locais dela. */
export const getPositionedElementsForFrame = (
  frame: ExcalidrawFrameElement,
  allElements: readonly ExcalidrawElement[],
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
export const buildElementMap = (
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

/**
 * A cena da apresentação num passo parado. Recebe a cena já passada por
 * `expandirFluxograma`. No passo: coordenadas locais da moldura; no quadro
 * inteiro: coordenadas do quadro.
 */
export const cenaDoPasso = (
  cena: {
    elements: readonly ExcalidrawElement[];
    frames: ExcalidrawFrameElement[];
    fluxo: boolean;
  },
  opts: {
    passo: number;
    quadroInteiro: boolean;
    destaque: boolean;
    ocultos?: readonly string[];
  },
): ExcalidrawElement[] => {
  const { elements, frames, fluxo } = cena;
  if (opts.quadroInteiro) {
    // fluxograma: as cópias do último passo já são o mural completo
    return fluxo
      ? elements.filter(
          (el) =>
            !el.isDeleted &&
            el.type !== "frame" &&
            el.frameId === frames[frames.length - 1].id,
        )
      : elements.filter((el) => !el.isDeleted);
  }
  const frame = frames[opts.passo];
  if (!frame) {
    return [];
  }
  const ocultos = new Set(opts.ocultos);
  return aplicarFocoDoPasso(
    frame,
    getPositionedElementsForFrame(frame, elements),
    opts.destaque,
  ).filter((e) => !ocultos.has(e.id));
};
