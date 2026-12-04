import {
  newElement,
  newFrameElement,
  newLinearElement,
  newTextElement,
} from "@excalidraw/element";

import type {
  ExcalidrawElement,
  ExcalidrawFrameElement,
  FontFamilyValues,
} from "@excalidraw/element/types";
import type { LocalPoint } from "@excalidraw/math";

import { normalizarOrdens, ordenarMolduras } from "./passoAtual";
import { buildSections } from "./sections";

export const FRAME_WIDTH = 1600;
export const FRAME_HEIGHT = 900;
export const FRAME_GAP = 400;
export const STEP_X = FRAME_WIDTH + FRAME_GAP;
export const STEP_Y = FRAME_HEIGHT + FRAME_GAP;

export type DirecaoBloco = "baixo" | "direita" | "esquerda" | "cima";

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
): ExcalidrawFrameElement[] => ordenarMolduras(elements);

const colideComMoldura = (
  x: number,
  y: number,
  w: number,
  h: number,
  frames: readonly ExcalidrawFrameElement[],
): boolean => {
  const margin = 40;
  return frames.some(
    (f) =>
      x < f.x + f.width + margin &&
      x + w + margin > f.x &&
      y < f.y + f.height + margin &&
      y + h + margin > f.y,
  );
};

/**
 * Encontra a primeira célula livre na malha 2D a partir de `origem` na `direcao` dada,
 * evitando sobreposição com molduras existentes.
 */
export const proximaCelulaLivre = (
  frames: readonly ExcalidrawFrameElement[],
  origem: ExcalidrawFrameElement | undefined,
  direcao: DirecaoBloco = "baixo",
): { x: number; y: number; col: number; lin: number } => {
  if (!origem || frames.length === 0) {
    return { x: 0, y: 0, col: 0, lin: 0 };
  }
  const w = origem.width || FRAME_WIDTH;
  const h = origem.height || FRAME_HEIGHT;
  const stepX = w + FRAME_GAP;
  const stepY = h + FRAME_GAP;
  const [dx, dy] =
    direcao === "direita"
      ? [1, 0]
      : direcao === "esquerda"
      ? [-1, 0]
      : direcao === "cima"
      ? [0, -1]
      : [0, 1];

  for (let k = 1; k <= frames.length + 5; k++) {
    const cx = origem.x + stepX * k * dx;
    const cy = origem.y + stepY * k * dy;
    if (!colideComMoldura(cx, cy, w, h, frames)) {
      return {
        x: cx,
        y: cy,
        col: Math.round(cx / stepX),
        lin: Math.round(cy / stepY),
      };
    }
  }
  const fallbackX = origem.x + stepX * dx;
  const fallbackY = origem.y + stepY * dy;
  return {
    x: fallbackX,
    y: fallbackY,
    col: Math.round(fallbackX / stepX),
    lin: Math.round(fallbackY / stepY),
  };
};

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
  opts?: {
    origemFrameId?: string;
    direcao?: DirecaoBloco;
    titulo?: string;
  },
): BlocoResult => {
  const baseElements = normalizarOrdens(elements);
  const frames = getOrderedFrames(baseElements);
  const sections = buildSections(frames);
  const nextSectionNum =
    frames.length === 0
      ? 1
      : sections.length === 1 && sections[0].isLoose
      ? frames.length + 1
      : sections.length + 1;

  const origem =
    (opts?.origemFrameId
      ? frames.find((f) => f.id === opts.origemFrameId)
      : undefined) ?? frames[frames.length - 1];
  const direcao = opts?.direcao ?? "baixo";
  const pos = proximaCelulaLivre(frames, origem, direcao);
  const x = pos.x;
  const y = pos.y;
  const width = origem ? origem.width : FRAME_WIDTH;
  const height = origem ? origem.height : FRAME_HEIGHT;
  const tituloSecao = opts?.titulo?.trim() || "Nova seção";

  const newFrame = newFrameElement({
    x,
    y,
    width,
    height,
    name: `${tituloSecao} > Passo 1`,
    customData: {
      chalkDraw: true,
      icone: String(nextSectionNum),
      ordem: frames.length + 1,
      pos: [pos.col, pos.lin],
    },
  });

  const iconSize = 52;
  const headerX = x + 80;
  const headerY = y + 72;

  const iconEl = newElement({
    type: "rectangle",
    x: headerX,
    y: headerY,
    width: iconSize,
    height: iconSize,
    strokeColor: LOUSA_GREEN,
    backgroundColor: LOUSA_GREEN,
    fillStyle: "solid",
    strokeWidth: 2,
    roundness: { type: 3 },
    frameId: newFrame.id,
    customData: { name: "sec-icone" },
  });

  const numText = String(nextSectionNum);
  const numEl = newTextElement({
    text: numText,
    x: headerX + iconSize / 2 - 8,
    y: headerY + 8.5,
    fontSize: 28,
    fontFamily: EXCALIFONT,
    strokeColor: LOUSA_DARK,
    textAlign: "center",
    frameId: newFrame.id,
    customData: { name: "sec-num" },
  });

  const titleX = headerX + iconSize + 22;
  const titleY = headerY - 11.5;
  const titleEl = newTextElement({
    text: tituloSecao.toUpperCase(),
    x: titleX,
    y: titleY,
    fontSize: 60,
    fontFamily: EXCALIFONT,
    strokeColor: LOUSA_CHALK,
    frameId: newFrame.id,
    customData: { name: "sec-titulo" },
  });

  const segments = 9;
  const underlineW = titleEl.width * 1.4;
  const underlineY = titleY + titleEl.height + 6;
  const segW = underlineW / segments;
  const underlineEls = Array.from({ length: segments }, (_, i) =>
    newLinearElement({
      type: "line",
      x: titleX + i * segW,
      y: underlineY,
      width: segW,
      height: 0,
      points: [[0, 0] as LocalPoint, [segW, 0] as LocalPoint],
      strokeColor: LOUSA_GREEN,
      strokeWidth: 3,
      opacity: Math.round(100 - i * (95 / (segments - 1))),
      frameId: newFrame.id,
      customData: { name: `sec-linha-${i + 1}` },
    }),
  );

  return {
    elements: [
      ...baseElements,
      newFrame,
      iconEl,
      numEl,
      titleEl,
      ...underlineEls,
    ],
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
  opts?: { focusSelected?: boolean; direcao?: DirecaoBloco },
): BlocoResult => {
  const baseElements = normalizarOrdens(elements);
  const frames = getOrderedFrames(baseElements);
  if (frames.length === 0) {
    return criarNovaSecao(baseElements, { direcao: opts?.direcao });
  }

  let sourceFrame = frames.find((f) => selectedElementIds[f.id]);
  if (!sourceFrame) {
    const selectedEl = baseElements.find(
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
  const anchor = opts?.direcao ? sourceFrame : lastFrame;
  const pos = proximaCelulaLivre(frames, anchor, opts?.direcao ?? "baixo");
  const dx = pos.x - sourceFrame.x;
  const dy = pos.y - sourceFrame.y;

  const focusSelected = Boolean(opts?.focusSelected);
  const { icone: _ignoredIcone, ...restCustomData } =
    sourceFrame.customData ?? {};
  const newFrame = newFrameElement({
    x: pos.x,
    y: pos.y,
    width: sourceFrame.width,
    height: sourceFrame.height,
    name: nextStepNameForSource(sourceFrame, frames),
    customData: {
      chalkDraw: true,
      ...restCustomData,
      ordem: frames.length + 1,
      pos: [pos.col, pos.lin],
      ...(focusSelected ? { foco: true } : {}),
    },
  });

  const children = baseElements.filter(
    (el) => !el.isDeleted && el.frameId === sourceFrame!.id,
  );
  const idMap = new Map<string, string>();
  for (const child of children) {
    idMap.set(child.id, genId());
  }

  const focusedIds = new Set<string>();
  const focusedPrefixes = new Set<string>();
  const focusedGroups = new Set<string>();
  if (focusSelected) {
    for (const child of children) {
      if (!selectedElementIds[child.id]) {
        continue;
      }
      focusedIds.add(child.id);
      for (const gid of child.groupIds ?? []) {
        focusedGroups.add(gid);
      }
      const name = child.customData?.name;
      if (typeof name === "string") {
        const m = name.match(/^(.+?)-(box|t|s|txt|sub)$/);
        if (m) {
          focusedPrefixes.add(m[1]);
        }
      }
    }
  }

  const isChildFocused = (child: ExcalidrawElement): boolean => {
    if (focusedIds.has(child.id)) {
      return true;
    }
    if ((child.groupIds ?? []).some((gid) => focusedGroups.has(gid))) {
      return true;
    }
    if (
      "containerId" in child &&
      child.containerId &&
      focusedIds.has(child.containerId)
    ) {
      return true;
    }
    const name = child.customData?.name;
    if (typeof name === "string") {
      const m = name.match(/^(.+?)-(box|t|s|txt|sub)$/);
      if (m && focusedPrefixes.has(m[1])) {
        return true;
      }
    }
    return false;
  };

  const copiedChildren = children.map((child) => {
    const newId = idMap.get(child.id)!;
    const nextCustomData: Record<string, any> = {
      ...child.customData,
      name: child.customData?.name ?? child.id,
    };
    if (focusSelected) {
      if (isChildFocused(child)) {
        nextCustomData.foco = true;
      } else {
        delete nextCustomData.foco;
      }
    }
    const copy: any = {
      ...child,
      id: newId,
      x: child.x + dx,
      y: child.y + dy,
      frameId: newFrame.id,
      seed: Math.floor(Math.random() * 1_000_000),
      version: 1,
      versionNonce: Math.floor(Math.random() * 1_000_000),
      customData: nextCustomData,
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
    elements: [...baseElements, newFrame, ...copiedChildren],
    newFrame,
  };
};

/**
 * Duplica o passo atual (como `criarNovoPasso`) e marca como foco as peças selecionadas.
 */
export const criarNovoPassoComFoco = (
  elements: readonly ExcalidrawElement[],
  selectedElementIds: Readonly<Record<string, boolean>> = {},
): BlocoResult =>
  criarNovoPasso(elements, selectedElementIds, { focusSelected: true });

/**
 * Liga ou desliga `customData.fluxo` nas setas/linhas selecionadas.
 * Se ao menos uma já tiver fluxo, desliga em todas; senão liga em todas.
 */
export const alternarFluxoNasSetas = (
  elements: readonly ExcalidrawElement[],
  selectedElementIds: Record<string, boolean>,
): { elements: ExcalidrawElement[]; changed: number; enabled: boolean } => {
  const selectedArrows = elements.filter(
    (el) =>
      !el.isDeleted &&
      Boolean(selectedElementIds[el.id]) &&
      (el.type === "arrow" || el.type === "line"),
  );

  if (selectedArrows.length === 0) {
    return { elements: [...elements], changed: 0, enabled: false };
  }

  const anyEnabled = selectedArrows.some((el) => Boolean(el.customData?.fluxo));
  const nextEnabled = !anyEnabled;
  const targetIds = new Set(selectedArrows.map((el) => el.id));

  const nextElements = elements.map((el) => {
    if (!targetIds.has(el.id)) {
      return el;
    }
    const nextCustomData = { ...(el.customData ?? {}) };
    if (nextEnabled) {
      nextCustomData.fluxo = true;
    } else {
      delete nextCustomData.fluxo;
    }
    return {
      ...el,
      customData: nextCustomData,
    } as ExcalidrawElement;
  });

  return {
    elements: nextElements,
    changed: selectedArrows.length,
    enabled: nextEnabled,
  };
};

/**
 * Move uma moldura para antes (`-1`) ou depois (`+1`) no caminho mapeado (`customData.ordem`),
 * sem alterar sua posição física `(x, y)` no quadro.
 */
export const reordenarMoldura = (
  elements: readonly ExcalidrawElement[],
  frameId: string,
  delta: -1 | 1,
): ExcalidrawElement[] => {
  const normalizadas = normalizarOrdens(elements);
  const frames = getOrderedFrames(normalizadas);
  const idx = frames.findIndex((f) => f.id === frameId);
  if (idx === -1) {
    return normalizadas;
  }
  const targetIdx = idx + delta;
  if (targetIdx < 0 || targetIdx >= frames.length) {
    return normalizadas;
  }
  const aId = frames[idx].id;
  const bId = frames[targetIdx].id;
  const aOrdem = idx + 1;
  const bOrdem = targetIdx + 1;

  return normalizadas.map((el) => {
    if (el.id === aId) {
      return {
        ...el,
        customData: { ...(el.customData ?? {}), ordem: bOrdem },
      } as ExcalidrawElement;
    }
    if (el.id === bId) {
      return {
        ...el,
        customData: { ...(el.customData ?? {}), ordem: aOrdem },
      } as ExcalidrawElement;
    }
    return el;
  });
};

/**
 * Cria uma moldura de tela inicial (capa) antes do primeiro passo.
 */
export const criarTelaInicial = (
  elements: readonly ExcalidrawElement[],
  titulo = "Título da aula",
  subtitulo = "Subtítulo ou resumo da aula",
): BlocoResult => {
  const norm = normalizarOrdens(elements).map((el) =>
    el.type === "frame" && !el.isDeleted
      ? ({
          ...el,
          customData: {
            ...(el.customData ?? {}),
            ordem: ((el.customData?.ordem as number) ?? 1) + 1,
          },
        } as ExcalidrawElement)
      : el,
  );
  const frames = getOrderedFrames(norm);
  const firstFrame = frames[0];
  const pos = proximaCelulaLivre(frames, firstFrame, "cima");
  const x = pos.x;
  const y = pos.y;

  const newFrame = newFrameElement({
    x,
    y,
    width: FRAME_WIDTH,
    height: FRAME_HEIGHT,
    name: "Início > Capa",
    customData: { icone: "▶", ordem: 1, pos: [pos.col, pos.lin] },
  });

  const titleEl = newTextElement({
    x: x + FRAME_WIDTH / 2 - 260,
    y: y + 250,
    text: titulo,
    fontSize: 56,
    fontFamily: EXCALIFONT,
    textAlign: "center",
    strokeColor: LOUSA_CHALK,
    frameId: newFrame.id,
    customData: { name: "capa-titulo" },
  });
  const subEl = newTextElement({
    x: x + FRAME_WIDTH / 2 - 220,
    y: y + 345,
    text: subtitulo,
    fontSize: 24,
    fontFamily: EXCALIFONT,
    textAlign: "center",
    strokeColor: "#adb5bd",
    frameId: newFrame.id,
    customData: { name: "capa-subtitulo" },
  });

  const lineW = 520;
  const lineX = x + (FRAME_WIDTH - lineW) / 2;
  const lineY = y + 425;
  const segCount = 9;
  const segW = lineW / segCount;
  const lines = Array.from({ length: segCount }, (_, i) =>
    newLinearElement({
      type: "line",
      x: lineX + i * segW,
      y: lineY,
      points: [[0, 0] as LocalPoint, [segW, 0] as LocalPoint],
      strokeColor: LOUSA_GREEN,
      strokeWidth: 4,
      opacity: Math.max(5, Math.round(100 - (95 * i) / (segCount - 1))),
      frameId: newFrame.id,
      customData: { name: `capa-linha-${i + 1}` },
    }),
  );

  const hintEl = newTextElement({
    x: x + FRAME_WIDTH / 2 - 90,
    y: y + 760,
    text: "→ para começar",
    fontSize: 18,
    fontFamily: EXCALIFONT,
    textAlign: "center",
    strokeColor: "#adb5bd",
    frameId: newFrame.id,
    customData: { name: "capa-dica" },
  });

  return {
    elements: [newFrame, titleEl, subEl, ...lines, hintEl, ...norm],
    newFrame,
  };
};

/**
 * Cria uma moldura de slide final (encerramento) após o último passo.
 */
export const criarSlideFinal = (
  elements: readonly ExcalidrawElement[],
  titulo = "Obrigado!",
  mensagem = "Fim da apresentação",
): BlocoResult => {
  const norm = normalizarOrdens(elements);
  const frames = getOrderedFrames(norm);
  const lastFrame = frames[frames.length - 1];
  const pos = proximaCelulaLivre(frames, lastFrame, "baixo");
  const x = pos.x;
  const y = pos.y;

  const newFrame = newFrameElement({
    x,
    y,
    width: FRAME_WIDTH,
    height: FRAME_HEIGHT,
    name: "Encerramento > Fim",
    customData: {
      icone: "✓",
      ordem: frames.length + 1,
      pos: [pos.col, pos.lin],
    },
  });

  const titleEl = newTextElement({
    x: x + FRAME_WIDTH / 2 - 160,
    y: y + 290,
    text: titulo,
    fontSize: 64,
    fontFamily: EXCALIFONT,
    textAlign: "center",
    strokeColor: LOUSA_GREEN,
    frameId: newFrame.id,
    customData: { name: "fim-titulo" },
  });
  const msgEl = newTextElement({
    x: x + FRAME_WIDTH / 2 - 150,
    y: y + 410,
    text: mensagem,
    fontSize: 26,
    fontFamily: EXCALIFONT,
    textAlign: "center",
    strokeColor: LOUSA_CHALK,
    frameId: newFrame.id,
    customData: { name: "fim-msg" },
  });
  const hintEl = newTextElement({
    x: x + FRAME_WIDTH / 2 - 180,
    y: y + 760,
    text: "← para voltar · Home para reiniciar",
    fontSize: 18,
    fontFamily: EXCALIFONT,
    textAlign: "center",
    strokeColor: "#adb5bd",
    frameId: newFrame.id,
    customData: { name: "fim-dica" },
  });

  return {
    elements: [...norm, newFrame, titleEl, msgEl, hintEl],
    newFrame,
  };
};
