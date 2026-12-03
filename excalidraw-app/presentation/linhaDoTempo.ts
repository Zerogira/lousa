import type { ExcalidrawElement } from "@excalidraw/element/types";

import { easeInOutCubic, progressAnimation } from "./animation";
import { prefersReducedMotion } from "./efeitos/camada";

export type EntradaTipo = "fade" | "surgir" | "crescer" | "giz" | "tracar";
export type ModoRevelar = "auto" | "clique";

export interface AnimConfig {
  entrada?: EntradaTipo;
  ordem?: number;
  atraso?: number;
  duracao?: number;
  intervalo?: number;
  revelar?: ModoRevelar;
}

export interface GrupoItem {
  key: string;
  element: ExcalidrawElement;
  entrada: EntradaTipo;
  duracao: number;
  atraso: number;
}

export interface GrupoEntrada {
  ordem: number;
  items: GrupoItem[];
  startMs: number;
  endMs: number;
}

export interface LinhaDoTempo {
  continuing: Array<{
    key: string;
    oldEl?: ExcalidrawElement;
    newEl?: ExcalidrawElement;
  }>;
  moveDurationMs: number;
  groups: GrupoEntrada[];
  revelar: ModoRevelar;
  totalAutoDurationMs: number;
}

const DEFAULT_MOVE_MS = 350;
const DEFAULT_INTERVALO_MS = 180;
const DEFAULT_DURACAO_MS = 400;

const isLinearElement = (el: ExcalidrawElement): boolean =>
  el.type === "arrow" || el.type === "line";

const cardPrefixFromName = (name: unknown): string | null => {
  if (typeof name !== "string") {
    return null;
  }
  const match = name.match(/^(.+?)-(box|t|s|txt|sub)$/);
  return match ? match[1] : null;
};

export const resolverVelocidade = (val: unknown): number => {
  if (typeof val === "number" && Number.isFinite(val) && val > 0) {
    return val;
  }
  // multiplica as durações (entrada, intervalo, movimento e câmera);
  // a bolinha do fluxo tem velocidade própria e não usa isto
  if (val === "lenta") {
    return 2.5;
  }
  if (val === "rapida" || val === "rápida") {
    return 0.6;
  }
  return 1;
};

export interface CriarLinhaDoTempoOpts {
  entradaPadrao?: EntradaTipo;
  intervalo?: number;
  duracao?: number;
  velocidade?: number;
  revelar?: ModoRevelar;
  reducedMotion?: boolean;
  /**
   * Junta as peças sem `ordem` (cabeçalho da seção, título) num grupo só que
   * entra primeiro. Usado ao chegar numa seção nova, quando nada é herdado
   * do passo anterior.
   */
  semOrdemPrimeiro?: boolean;
}

export const criarLinhaDoTempo = (
  oldElements: Map<string, ExcalidrawElement>,
  newElements: Map<string, ExcalidrawElement>,
  opts: CriarLinhaDoTempoOpts = {},
): LinhaDoTempo => {
  const reduced = opts.reducedMotion ?? prefersReducedMotion();
  const mult = reduced ? 0.3 : opts.velocidade ?? 1;
  const entradaPadrao: EntradaTipo = reduced
    ? "fade"
    : opts.entradaPadrao ?? "surgir";
  const intervalo = reduced
    ? 0
    : (opts.intervalo ?? DEFAULT_INTERVALO_MS) * mult;
  const duracaoPadrao = reduced
    ? 120
    : (opts.duracao ?? DEFAULT_DURACAO_MS) * mult;
  const revelar: ModoRevelar = opts.revelar ?? "auto";

  const continuing: LinhaDoTempo["continuing"] = [];
  let hasMovingOrRemoved = false;

  for (const [key, oldEl] of oldElements.entries()) {
    const newEl = newElements.get(key);
    continuing.push({ key, oldEl, newEl });
    if (
      !newEl ||
      oldEl.x !== newEl.x ||
      oldEl.y !== newEl.y ||
      oldEl.strokeColor !== newEl.strokeColor ||
      oldEl.backgroundColor !== newEl.backgroundColor ||
      oldEl.opacity !== newEl.opacity
    ) {
      hasMovingOrRemoved = true;
    }
  }

  const moveDurationMs = hasMovingOrRemoved
    ? reduced
      ? 120
      : DEFAULT_MOVE_MS * mult
    : 0;

  // Agrupa peças novas
  const groupBuckets = new Map<
    string,
    {
      explicitOrdem: number | null;
      primeiro: boolean;
      fileIndex: number;
      minY: number;
      minX: number;
      items: GrupoItem[];
    }
  >();

  let fileIndex = 0;
  for (const [key, newEl] of newElements.entries()) {
    if (oldElements.has(key)) {
      fileIndex++;
      continue;
    }

    const anim = (newEl.customData?.anim ?? {}) as AnimConfig;
    const explicitOrdem =
      typeof anim.ordem === "number" && Number.isFinite(anim.ordem)
        ? anim.ordem
        : null;

    let bucketKey: string;
    if (explicitOrdem === null && opts.semOrdemPrimeiro) {
      bucketKey = "semOrdem";
    } else if (explicitOrdem !== null) {
      bucketKey = `ordem:${explicitOrdem}`;
    } else if (newEl.groupIds && newEl.groupIds.length > 0) {
      bucketKey = `grp:${newEl.groupIds[0]}`;
    } else {
      const prefix = cardPrefixFromName(newEl.customData?.name);
      bucketKey = prefix ? `card:${prefix}` : `el:${key}`;
    }

    const entrada: EntradaTipo = reduced
      ? "fade"
      : anim.entrada ?? (isLinearElement(newEl) ? "tracar" : entradaPadrao);
    const duracao = reduced ? 120 : (anim.duracao ?? DEFAULT_DURACAO_MS) * mult;
    const atraso = reduced ? 0 : (anim.atraso ?? 0) * mult;

    const existing = groupBuckets.get(bucketKey);
    const item: GrupoItem = { key, element: newEl, entrada, duracao, atraso };

    if (existing) {
      existing.items.push(item);
      existing.minY = Math.min(existing.minY, newEl.y);
      existing.minX = Math.min(existing.minX, newEl.x);
    } else {
      groupBuckets.set(bucketKey, {
        explicitOrdem,
        primeiro: bucketKey === "semOrdem",
        fileIndex,
        minY: newEl.y,
        minX: newEl.x,
        items: [item],
      });
    }
    fileIndex++;
  }

  const sortedBuckets = Array.from(groupBuckets.values()).sort((a, b) => {
    if (a.primeiro !== b.primeiro) {
      return a.primeiro ? -1 : 1;
    }
    if (a.explicitOrdem !== null && b.explicitOrdem !== null) {
      if (a.explicitOrdem !== b.explicitOrdem) {
        return a.explicitOrdem - b.explicitOrdem;
      }
    } else if (a.explicitOrdem !== null) {
      return -1;
    } else if (b.explicitOrdem !== null) {
      return 1;
    }
    if (a.fileIndex !== b.fileIndex) {
      return a.fileIndex - b.fileIndex;
    }
    if (a.minY !== b.minY) {
      return a.minY - b.minY;
    }
    return a.minX - b.minX;
  });

  const groups: GrupoEntrada[] = [];
  let maxEnd = moveDurationMs;

  sortedBuckets.forEach((bucket, idx) => {
    const startMs = revelar === "clique" ? 0 : moveDurationMs + idx * intervalo;
    let groupEnd = startMs;
    for (const item of bucket.items) {
      const itemDur = item.duracao || duracaoPadrao;
      groupEnd = Math.max(groupEnd, startMs + item.atraso + itemDur);
    }
    maxEnd = Math.max(maxEnd, groupEnd);
    groups.push({
      ordem: bucket.explicitOrdem ?? idx + 1,
      items: bucket.items,
      startMs,
      endMs: groupEnd,
    });
  });

  // Setas/linhas ligadas a uma peça de origem só começam após a origem terminar de entrar
  const originById = new Map<
    string,
    { group: GrupoEntrada; idx: number; item: GrupoItem }
  >();
  groups.forEach((group, idx) => {
    for (const item of group.items) {
      originById.set(item.element.id, { group, idx, item });
    }
  });

  for (let pass = 0; pass < groups.length; pass++) {
    let changed = false;
    groups.forEach((group, idx) => {
      for (const item of group.items) {
        const startId = (item.element as any).startBinding?.elementId as
          | string
          | undefined;
        if (!startId) {
          continue;
        }
        const origin = originById.get(startId);
        if (!origin) {
          continue;
        }
        const itemDur = item.duracao || duracaoPadrao;
        if (revelar === "clique") {
          if (origin.idx === idx) {
            const originDur = origin.item.duracao || duracaoPadrao;
            const originLocalEnd = origin.item.atraso + originDur;
            if (item.atraso < originLocalEnd) {
              item.atraso = originLocalEnd;
              group.endMs = Math.max(
                group.endMs,
                group.startMs + item.atraso + itemDur,
              );
              changed = true;
            }
          }
        } else {
          const originDur = origin.item.duracao || duracaoPadrao;
          const requiredStart =
            origin.idx === idx
              ? origin.group.startMs + origin.item.atraso + originDur
              : origin.group.endMs;
          const currentStart = group.startMs + item.atraso;
          if (currentStart < requiredStart) {
            item.atraso += requiredStart - currentStart;
            group.endMs = Math.max(
              group.endMs,
              group.startMs + item.atraso + itemDur,
            );
            changed = true;
          }
        }
      }
    });
    if (!changed) {
      break;
    }
  }

  for (const group of groups) {
    maxEnd = Math.max(maxEnd, group.endMs);
  }

  return {
    continuing,
    moveDurationMs,
    groups,
    revelar,
    totalAutoDurationMs: maxEnd,
  };
};

export const sliceLinearPoints = (
  points: readonly (readonly [number, number])[],
  progress: number,
): [number, number][] => {
  if (points.length < 2) {
    return points.map(([x, y]) => [x, y]);
  }
  const clamped = Math.max(0, Math.min(1, progress));
  if (clamped >= 1) {
    return points.map(([x, y]) => [x, y]);
  }
  const segLengths: number[] = [];
  let totalLength = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const dx = points[i + 1][0] - points[i][0];
    const dy = points[i + 1][1] - points[i][1];
    const len = Math.hypot(dx, dy);
    segLengths.push(len);
    totalLength += len;
  }
  if (totalLength <= 0) {
    return points.map(([x, y]) => [x, y]);
  }
  const targetLength = totalLength * clamped;
  const sliced: [number, number][] = [[points[0][0], points[0][1]]];
  let accumulated = 0;
  for (let i = 0; i < segLengths.length; i++) {
    const segLen = segLengths[i];
    if (accumulated + segLen < targetLength && i < segLengths.length - 1) {
      sliced.push([points[i + 1][0], points[i + 1][1]]);
      accumulated += segLen;
    } else {
      const t = segLen > 0 ? (targetLength - accumulated) / segLen : 0;
      const clampedT = Math.max(0, Math.min(1, t));
      sliced.push([
        points[i][0] + (points[i + 1][0] - points[i][0]) * clampedT,
        points[i][1] + (points[i + 1][1] - points[i][1]) * clampedT,
      ]);
      break;
    }
  }
  return sliced;
};

const applyEntrance = (
  el: ExcalidrawElement,
  entrada: EntradaTipo,
  p: number,
): ExcalidrawElement => {
  if (p >= 1) {
    return el;
  }
  if (entrada === "giz") {
    return { ...el, opacity: 0 };
  }
  if (p <= 0) {
    return { ...el, opacity: 0 };
  }
  if (entrada === "fade") {
    return { ...el, opacity: Math.round(el.opacity * p) };
  }
  if (entrada === "surgir") {
    return {
      ...el,
      y: el.y + 12 * (1 - p),
      opacity: Math.round(el.opacity * p),
    };
  }
  if (entrada === "tracar") {
    const points = (el as any).points as
      | readonly (readonly [number, number])[]
      | undefined;
    if (!points || points.length < 2) {
      return { ...el, opacity: Math.round(el.opacity * p) };
    }
    const sliced = sliceLinearPoints(points, p);
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [px, py] of sliced) {
      if (px < minX) {
        minX = px;
      }
      if (px > maxX) {
        maxX = px;
      }
      if (py < minY) {
        minY = py;
      }
      if (py > maxY) {
        maxY = py;
      }
    }
    return {
      ...el,
      points: sliced as any,
      width: Math.max(1, maxX - minX),
      height: Math.max(1, maxY - minY),
    } as ExcalidrawElement;
  }
  // crescer: 90% -> 100% a partir do centro
  const scale = 0.9 + 0.1 * p;
  const newW = el.width * scale;
  const newH = el.height * scale;
  const out: any = {
    ...el,
    x: el.x + (el.width - newW) / 2,
    y: el.y + (el.height - newH) / 2,
    width: newW,
    height: newH,
    opacity: Math.round(el.opacity * p),
  };
  if (el.type === "text" && "fontSize" in el) {
    out.fontSize = el.fontSize * scale;
  }
  return out;
};

export interface EstadoLinhaDoTempo {
  elements: ExcalidrawElement[];
  done: boolean;
  gizProgress: number;
}

/**
 * Avalia o estado de todas as peças num instante `elapsedMs`.
 * No modo `clique`, `revealedCount` indica quantos grupos já foram disparados (o último anima com `elapsedMs`).
 */
export const estadoNoInstante = (
  timeline: LinhaDoTempo,
  elapsedMs: number,
  revealedCount?: number,
): EstadoLinhaDoTempo => {
  const result: ExcalidrawElement[] = [];

  const moveP =
    timeline.moveDurationMs <= 0
      ? 1
      : easeInOutCubic(Math.min(elapsedMs / timeline.moveDurationMs, 1));

  for (const { oldEl, newEl } of timeline.continuing) {
    const intermediate = progressAnimation(oldEl, newEl, moveP);
    if (intermediate) {
      result.push(intermediate);
    }
  }

  let allDone = moveP >= 1;
  let gizProgress = 1;

  timeline.groups.forEach((group, idx) => {
    if (timeline.revelar === "clique") {
      const count = revealedCount ?? 0;
      if (idx >= count) {
        return;
      }
      if (idx < count - 1) {
        for (const item of group.items) {
          result.push(item.element);
        }
        return;
      }
    }

    for (const item of group.items) {
      const localElapsed =
        timeline.revelar === "clique"
          ? elapsedMs - item.atraso
          : elapsedMs - group.startMs - item.atraso;
      const p =
        item.duracao <= 0
          ? localElapsed >= 0
            ? 1
            : 0
          : easeInOutCubic(
              Math.max(0, Math.min(localElapsed / item.duracao, 1)),
            );

      if (p < 1) {
        allDone = false;
      }
      if (item.entrada === "giz" && p < 1) {
        gizProgress = Math.min(gizProgress, p);
      }

      if (p > 0 || item.entrada === "giz") {
        result.push(applyEntrance(item.element, item.entrada, p));
      }
    }
  });

  // Mantém a invariante de fractional indices do Excalidraw quando a ordem de entrada difere da ordem do arquivo
  result.sort((a, b) => {
    const ia = a.index ?? "";
    const ib = b.index ?? "";
    return ia < ib ? -1 : ia > ib ? 1 : 0;
  });

  return {
    elements: result,
    done: allDone,
    gizProgress,
  };
};

export const aplicarFocoNoPasso = (
  frame: { customData?: Record<string, any> },
  frameElements: ExcalidrawElement[],
  focusEnabled: boolean,
): ExcalidrawElement[] => {
  if (!focusEnabled) {
    return frameElements;
  }
  const frameFoco = frame.customData?.foco;
  const focusNames = Array.isArray(frameFoco)
    ? new Set(frameFoco.map((v) => String(v)))
    : null;
  const hasFocus =
    frameFoco === true ||
    (focusNames !== null && focusNames.size > 0) ||
    frameElements.some((el) => Boolean(el.customData?.foco));

  if (!hasFocus) {
    return frameElements;
  }

  return frameElements.map((el) => {
    const name = el.customData?.name;
    const isFocused =
      Boolean(el.customData?.foco) ||
      (focusNames !== null &&
        typeof name === "string" &&
        (focusNames.has(name) ||
          Array.from(focusNames).some((fid) => name.startsWith(`${fid}-`))));
    if (isFocused) {
      return el;
    }
    return {
      ...el,
      opacity: Math.min(el.opacity, 15),
    };
  });
};

export interface CaixaCamera {
  minX: number;
  minY: number;
  width: number;
  height: number;
}

/**
 * Calcula a caixa de câmera para um passo.
 * Aceita `frame.customData.camera`:
 * - `{ x, y, width, height }` em coordenadas locais do passo
 * - `{ foco: true, padding? }` para aproximar nas peças em foco
 * - `{ peca: "id" }` ou `{ pecas: ["id1", ...], padding? }`
 */
export const calcularCaixaCameraPasso = (
  frame: { width: number; height: number; customData?: Record<string, any> },
  frameElements: readonly ExcalidrawElement[],
): CaixaCamera => {
  const fallback: CaixaCamera = {
    minX: 0,
    minY: 0,
    width: Math.max(frame.width, 1),
    height: Math.max(frame.height, 1),
  };
  const cam = frame.customData?.camera as Record<string, any> | undefined;
  if (!cam || typeof cam !== "object") {
    return fallback;
  }
  if (
    typeof cam.x === "number" &&
    typeof cam.y === "number" &&
    typeof cam.width === "number" &&
    typeof cam.height === "number"
  ) {
    return {
      minX: cam.x,
      minY: cam.y,
      width: Math.max(cam.width, 1),
      height: Math.max(cam.height, 1),
    };
  }

  const padding =
    typeof cam.padding === "number" && Number.isFinite(cam.padding)
      ? cam.padding
      : 80;

  let targets: readonly ExcalidrawElement[] = [];
  if (cam.foco) {
    const frameFoco = frame.customData?.foco;
    const focusNames = Array.isArray(frameFoco)
      ? new Set(frameFoco.map((v) => String(v)))
      : null;
    targets = frameElements.filter((el) => {
      const name = el.customData?.name;
      return (
        Boolean(el.customData?.foco) ||
        (focusNames !== null &&
          typeof name === "string" &&
          (focusNames.has(name) ||
            Array.from(focusNames).some((fid) => name.startsWith(`${fid}-`))))
      );
    });
  } else {
    const ids = Array.isArray(cam.pecas)
      ? cam.pecas.map((v) => String(v))
      : typeof cam.peca === "string"
      ? [cam.peca]
      : [];
    if (ids.length > 0) {
      targets = frameElements.filter((el) => {
        const name = el.customData?.name;
        return (
          typeof name === "string" &&
          ids.some((id) => name === id || name.startsWith(`${id}-`))
        );
      });
    }
  }

  if (targets.length === 0) {
    return fallback;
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
    minX: minX - padding,
    minY: minY - padding,
    width: Math.max(maxX - minX + padding * 2, 1),
    height: Math.max(maxY - minY + padding * 2, 1),
  };
};
