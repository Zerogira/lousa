import {
  newElement,
  newFrameElement,
  newTextElement,
} from "@excalidraw/element";

import type {
  ExcalidrawElement,
  ExcalidrawFrameElement,
  FontFamilyValues,
} from "@excalidraw/element/types";

import { buildSections } from "./sections";

export const FRAME_WIDTH = 1600;
export const FRAME_HEIGHT = 900;
export const FRAME_GAP = 400;

const LOUSA_CHALK = "#e9ecef";
const LOUSA_GREEN = "#69db7c";
const LOUSA_DARK = "#121417";
const EXCALIFONT = 5 as FontFamilyValues;

const genId = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID().replace(/-/g, "").slice(0, 16)
    : Math.random().toString(36).slice(2, 14);

export const getOrderedFrames = (
  elements: readonly ExcalidrawElement[],
): ExcalidrawFrameElement[] =>
  elements
    .filter(
      (el): el is ExcalidrawFrameElement =>
        el.type === "frame" && !el.isDeleted,
    )
    .sort((a, b) => a.y - b.y);

const stripPrefix = (name: string) =>
  name.replace(/^\s*\d+\s*[-.:)]\s*/, "").trim();

const nextStepNameForSource = (
  sourceFrame: ExcalidrawFrameElement,
  frames: readonly ExcalidrawFrameElement[],
): string => {
  const sourceIdx = frames.indexOf(sourceFrame);
  const cleaned = stripPrefix(sourceFrame.name ?? "");
  const sepIdx = cleaned.indexOf(">");
  if (sepIdx !== -1 && sourceIdx !== -1) {
    const secao = cleaned.slice(0, sepIdx).trim();
    const sections = buildSections(frames);
    const sec = sections.find((s) =>
      s.passos.some((p) => p.frameIndex === sourceIdx),
    );
    const countInSection = sec ? sec.passos.length : 1;
    return `${secao} > Passo ${countInSection + 1}`;
  }
  return `Passo ${frames.length + 1}`;
};

export interface BlocoResult {
  elements: ExcalidrawElement[];
  newFrame: ExcalidrawFrameElement;
}

/**
 * Cria uma nova seção (moldura vazia com cabeçalho numerado) abaixo das existentes.
 */
export const criarNovaSecao = (
  elements: readonly ExcalidrawElement[],
): BlocoResult => {
  const frames = getOrderedFrames(elements);
  const sections = buildSections(frames);
  const nextSectionNum =
    frames.length === 0
      ? 1
      : sections.length === 1 && sections[0].isLoose
      ? frames.length + 1
      : sections.length + 1;

  const lastFrame = frames[frames.length - 1];
  const x = lastFrame ? lastFrame.x : 0;
  const y = lastFrame ? lastFrame.y + lastFrame.height + FRAME_GAP : 0;
  const width = lastFrame ? lastFrame.width : FRAME_WIDTH;
  const height = lastFrame ? lastFrame.height : FRAME_HEIGHT;

  const newFrame = newFrameElement({
    x,
    y,
    width,
    height,
    name: "Nova seção > Passo 1",
    customData: {
      chalkDraw: true,
      icone: String(nextSectionNum),
    },
  });

  const circleSize = 56;
  const headerX = x + 80;
  const headerY = y + 72;

  const iconEl = newElement({
    type: "ellipse",
    x: headerX,
    y: headerY,
    width: circleSize,
    height: circleSize,
    strokeColor: LOUSA_GREEN,
    backgroundColor: LOUSA_GREEN,
    fillStyle: "solid",
    strokeWidth: 2,
    frameId: newFrame.id,
    customData: { name: "sec-icone" },
  });

  const numText = String(nextSectionNum);
  const numEl = newTextElement({
    text: numText,
    x: headerX + circleSize / 2 - 8,
    y: headerY + 11,
    fontSize: 28,
    fontFamily: EXCALIFONT,
    strokeColor: LOUSA_DARK,
    textAlign: "center",
    frameId: newFrame.id,
    customData: { name: "sec-num" },
  });

  const titleEl = newTextElement({
    text: "Nova seção",
    x: headerX + circleSize + 20,
    y: headerY - 2,
    fontSize: 46,
    fontFamily: EXCALIFONT,
    strokeColor: LOUSA_CHALK,
    frameId: newFrame.id,
    customData: { name: "sec-titulo" },
  });

  return {
    elements: [...elements, newFrame, iconEl, numEl, titleEl],
    newFrame,
  };
};

/**
 * Duplica a moldura selecionada (ou a última) abaixo com GAP = 400,
 * mantendo `customData.name` das peças para continuidade da animação.
 */
export const criarNovoPasso = (
  elements: readonly ExcalidrawElement[],
  selectedElementIds: Readonly<Record<string, boolean>> = {},
): BlocoResult => {
  const frames = getOrderedFrames(elements);
  if (frames.length === 0) {
    return criarNovaSecao(elements);
  }

  let sourceFrame = frames.find((f) => selectedElementIds[f.id]);
  if (!sourceFrame) {
    const selectedEl = elements.find(
      (el) => !el.isDeleted && selectedElementIds[el.id] && el.frameId,
    );
    if (selectedEl?.frameId) {
      sourceFrame = frames.find((f) => f.id === selectedEl.frameId);
    }
  }
  if (!sourceFrame) {
    sourceFrame = frames[frames.length - 1];
  }

  const lastFrame = frames[frames.length - 1];
  const newY = lastFrame.y + lastFrame.height + FRAME_GAP;
  const dy = newY - sourceFrame.y;

  const { icone: _ignoredIcone, ...restCustomData } =
    sourceFrame.customData ?? {};
  const newFrame = newFrameElement({
    x: sourceFrame.x,
    y: newY,
    width: sourceFrame.width,
    height: sourceFrame.height,
    name: nextStepNameForSource(sourceFrame, frames),
    customData: {
      chalkDraw: true,
      ...restCustomData,
    },
  });

  const children = elements.filter(
    (el) => !el.isDeleted && el.frameId === sourceFrame!.id,
  );
  const idMap = new Map<string, string>();
  for (const child of children) {
    idMap.set(child.id, genId());
  }

  const copiedChildren = children.map((child) => {
    const newId = idMap.get(child.id)!;
    const copy: any = {
      ...child,
      id: newId,
      y: child.y + dy,
      frameId: newFrame.id,
      seed: Math.floor(Math.random() * 1_000_000),
      version: 1,
      versionNonce: Math.floor(Math.random() * 1_000_000),
      customData: {
        ...child.customData,
        name: child.customData?.name ?? child.id,
      },
    };
    if (Array.isArray(child.boundElements)) {
      copy.boundElements = child.boundElements.map((b) => ({
        ...b,
        id: idMap.get(b.id) ?? b.id,
      }));
    }
    if ("containerId" in child && child.containerId) {
      copy.containerId = idMap.get(child.containerId) ?? child.containerId;
    }
    if ("startBinding" in child && child.startBinding) {
      copy.startBinding = {
        ...child.startBinding,
        elementId:
          idMap.get(child.startBinding.elementId) ??
          child.startBinding.elementId,
      };
    }
    if ("endBinding" in child && child.endBinding) {
      copy.endBinding = {
        ...child.endBinding,
        elementId:
          idMap.get(child.endBinding.elementId) ?? child.endBinding.elementId,
      };
    }
    return copy as ExcalidrawElement;
  });

  return {
    elements: [...elements, newFrame, ...copiedChildren],
    newFrame,
  };
};
