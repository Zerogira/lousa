import { ShapeCache } from "@excalidraw/element";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { cenaParaTela } from "./camada";

import type { Drawable } from "roughjs/bin/core";

import type { CameraState, EfeitoAtivo } from "./camada";

export type FluxoSentido = "ida" | "volta" | "ida-e-volta";
export type FluxoModo = "laco" | "uma-vez";

export interface FluxoConfig {
  cor?: string;
  velocidade?: number;
  quantidade?: number;
  sentido?: FluxoSentido;
  tamanho?: number;
  cadeia?: string;
  modo?: FluxoModo;
}

export interface FluxoResolvido {
  cor: string;
  velocidade: number;
  quantidade: number;
  sentido: FluxoSentido;
  tamanho: number;
  cadeia: string | null;
  modo: FluxoModo;
}

const DEFAULT_VELOCIDADE = 160;
const DEFAULT_QUANTIDADE = 1;
const DEFAULT_TAMANHO = 6;
const PULSE_DURATION_MS = 300;

export const resolverFluxoConfig = (
  arrow: ExcalidrawElement,
): FluxoResolvido | null => {
  const raw = arrow.customData?.fluxo;
  if (!raw) {
    return null;
  }
  const cfg = (typeof raw === "object" ? raw : {}) as FluxoConfig;
  const velocidade =
    typeof cfg.velocidade === "number" &&
    Number.isFinite(cfg.velocidade) &&
    cfg.velocidade > 0
      ? cfg.velocidade
      : DEFAULT_VELOCIDADE;
  const quantidade =
    typeof cfg.quantidade === "number" &&
    Number.isFinite(cfg.quantidade) &&
    cfg.quantidade >= 1
      ? Math.floor(cfg.quantidade)
      : DEFAULT_QUANTIDADE;
  const tamanho =
    typeof cfg.tamanho === "number" &&
    Number.isFinite(cfg.tamanho) &&
    cfg.tamanho > 0
      ? cfg.tamanho
      : DEFAULT_TAMANHO;
  const sentido: FluxoSentido =
    cfg.sentido === "volta" || cfg.sentido === "ida-e-volta"
      ? cfg.sentido
      : "ida";
  const modo: FluxoModo = cfg.modo === "uma-vez" ? "uma-vez" : "laco";
  return {
    cor: typeof cfg.cor === "string" && cfg.cor ? cfg.cor : arrow.strokeColor,
    velocidade,
    quantidade,
    sentido,
    tamanho,
    cadeia: typeof cfg.cadeia === "string" && cfg.cadeia ? cfg.cadeia : null,
    modo,
  };
};

interface SegmentoCaminho {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  length: number;
}

export interface TrechoSeta {
  arrow: ExcalidrawElement;
  segments: SegmentoCaminho[];
  totalLength: number;
  startTargetId: string | null;
  endTargetId: string | null;
}

const buildSegments = (el: ExcalidrawElement): TrechoSeta | null => {
  const points = (el as any).points as
    | readonly (readonly [number, number])[]
    | undefined;
  if (!points || points.length < 2) {
    return null;
  }
  const segments: SegmentoCaminho[] = [];
  let totalLength = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const x1 = el.x + points[i][0];
    const y1 = el.y + points[i][1];
    const x2 = el.x + points[i + 1][0];
    const y2 = el.y + points[i + 1][1];
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length > 0) {
      segments.push({ x1, y1, x2, y2, length });
      totalLength += length;
    }
  }
  if (totalLength <= 0) {
    return null;
  }
  return {
    arrow: el,
    segments,
    totalLength,
    startTargetId: (el as any).startBinding?.elementId ?? null,
    endTargetId: (el as any).endBinding?.elementId ?? null,
  };
};

export const amostrarTrecho = (
  trecho: TrechoSeta,
  dist: number,
): { x: number; y: number } => {
  const clamped = Math.max(0, Math.min(trecho.totalLength, dist));
  let acc = 0;
  for (const seg of trecho.segments) {
    if (acc + seg.length >= clamped || seg === trecho.segments.at(-1)) {
      const t = seg.length > 0 ? (clamped - acc) / seg.length : 0;
      return {
        x: seg.x1 + (seg.x2 - seg.x1) * t,
        y: seg.y1 + (seg.y2 - seg.y1) * t,
      };
    }
    acc += seg.length;
  }
  const last = trecho.segments[trecho.segments.length - 1];
  return { x: last.x2, y: last.y2 };
};

/**
 * Ordena setas de uma mesma cadeia seguindo endBinding -> startBinding.
 */
export const ordenarCadeia = (
  arrows: ExcalidrawElement[],
): ExcalidrawElement[] => {
  if (arrows.length <= 1) {
    return arrows;
  }
  const byStart = new Map<string, ExcalidrawElement[]>();
  const endTargets = new Set<string>();

  for (const el of arrows) {
    const startId = (el as any).startBinding?.elementId as string | undefined;
    const endId = (el as any).endBinding?.elementId as string | undefined;
    if (startId) {
      const list = byStart.get(startId) ?? [];
      list.push(el);
      byStart.set(startId, list);
    }
    if (endId) {
      endTargets.add(endId);
    }
  }

  // Cabeça: seta cujo startBinding não é endBinding de outra seta da cadeia
  const heads = arrows.filter((el) => {
    const startId = (el as any).startBinding?.elementId as string | undefined;
    return !startId || !endTargets.has(startId);
  });

  const visited = new Set<string>();
  const ordered: ExcalidrawElement[] = [];

  const walk = (el: ExcalidrawElement) => {
    if (visited.has(el.id)) {
      return;
    }
    visited.add(el.id);
    ordered.push(el);
    const endId = (el as any).endBinding?.elementId as string | undefined;
    if (endId) {
      const nextList = byStart.get(endId) ?? [];
      for (const next of nextList) {
        walk(next);
      }
    }
  };

  for (const head of heads) {
    walk(head);
  }
  for (const el of arrows) {
    walk(el);
  }
  return ordered;
};

interface TrilhaFluxo {
  id: string;
  config: FluxoResolvido;
  trechos: TrechoSeta[];
  cumulativeLengths: number[];
  totalLength: number;
  lastLegByDot: number[];
  lastCycleByDot: number[];
}

const sampleTrack = (
  trilha: TrilhaFluxo,
  distAlongTrack: number,
): { x: number; y: number; legIndex: number } => {
  const clamped = Math.max(0, Math.min(trilha.totalLength, distAlongTrack));
  for (let i = 0; i < trilha.trechos.length; i++) {
    const startDist = i === 0 ? 0 : trilha.cumulativeLengths[i - 1];
    const endDist = trilha.cumulativeLengths[i];
    if (clamped <= endDist || i === trilha.trechos.length - 1) {
      const pt = amostrarTrecho(trilha.trechos[i], clamped - startDist);
      return { ...pt, legIndex: i };
    }
  }
  const lastIdx = trilha.trechos.length - 1;
  const pt = amostrarTrecho(
    trilha.trechos[lastIdx],
    trilha.trechos[lastIdx].totalLength,
  );
  return { ...pt, legIndex: lastIdx };
};

/**
 * Onde e como o pulso de chegada é desenhado: exatamente a caixa do próprio
 * elemento (sem expandir), girada como ele, com a cor e a espessura do traço
 * dele. Exportado para teste.
 */
export const geometriaDoPulso = (
  el: ExcalidrawElement,
  camera: CameraState,
) => {
  const topoEsq = cenaParaTela(el.x, el.y, camera);
  return {
    centroX: topoEsq.x + (el.width * camera.zoom) / 2,
    centroY: topoEsq.y + (el.height * camera.zoom) / 2,
    largura: el.width,
    altura: el.height,
    angulo: el.angle,
    zoom: camera.zoom,
    cor: el.strokeColor,
    // um pouco mais grosso que o traço original, em unidades da cena
    espessura: el.strokeWidth + 1,
  };
};

const FORMAS_COM_CONTORNO = new Set(["rectangle", "diamond", "ellipse"]);

/** Traços (sem preenchimento) do desenho à mão do Excalidraw para o elemento. */
const contornoDoElemento = (el: ExcalidrawElement) => {
  if (!FORMAS_COM_CONTORNO.has(el.type)) {
    return null;
  }
  try {
    const forma = ShapeCache.generateElementShape(
      el as any,
      null,
    ) as Drawable | null;
    return forma?.sets.filter((set) => set.type === "path") ?? null;
  } catch {
    return null;
  }
};

const drawElementPulse = (
  ctx: CanvasRenderingContext2D,
  el: ExcalidrawElement,
  camera: CameraState,
  alpha: number,
) => {
  const g = geometriaDoPulso(el, camera);
  const contorno = contornoDoElemento(el);

  ctx.save();
  ctx.globalAlpha = alpha;
  // mesmo sistema de coordenadas que o Excalidraw usa para desenhar o elemento
  ctx.translate(g.centroX, g.centroY);
  ctx.rotate(g.angulo);
  ctx.scale(g.zoom, g.zoom);
  ctx.translate(-g.largura / 2, -g.altura / 2);
  ctx.strokeStyle = g.cor;
  ctx.lineWidth = g.espessura;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.shadowColor = g.cor;
  ctx.shadowBlur = 10;
  ctx.beginPath();
  if (contorno && contorno.length > 0) {
    // o mesmo traço de giz (mesma seed/roughness) da borda original
    for (const set of contorno) {
      for (const { op, data } of set.ops) {
        if (op === "move") {
          ctx.moveTo(data[0], data[1]);
        } else if (op === "bcurveTo") {
          ctx.bezierCurveTo(
            data[0],
            data[1],
            data[2],
            data[3],
            data[4],
            data[5],
          );
        } else if (op === "lineTo") {
          ctx.lineTo(data[0], data[1]);
        }
      }
    }
  } else {
    ctx.rect(0, 0, g.largura, g.altura);
  }
  ctx.stroke();
  ctx.restore();
};

/**
 * Cria o efeito contínuo de fluxo (bolinhas percorrendo setas e pulsando os destinos).
 * Retorna null se não houver nenhuma seta acesa com `customData.fluxo`.
 */
export const criarEfeitoFluxo = (
  elements: readonly ExcalidrawElement[],
): EfeitoAtivo | null => {
  const byId = new Map<string, ExcalidrawElement>();
  const flowArrows: ExcalidrawElement[] = [];

  for (const el of elements) {
    if (el.isDeleted) {
      continue;
    }
    byId.set(el.id, el);
    // No modo foco, setas escurecidas (opacity < 50) não têm fluxo
    if (
      (el.type === "arrow" || el.type === "line") &&
      el.opacity >= 50 &&
      el.customData?.fluxo
    ) {
      flowArrows.push(el);
    }
  }

  if (flowArrows.length === 0) {
    return null;
  }

  const chains = new Map<string, ExcalidrawElement[]>();
  const singles: ExcalidrawElement[] = [];

  for (const arrow of flowArrows) {
    const cfg = resolverFluxoConfig(arrow);
    if (!cfg) {
      continue;
    }
    if (cfg.cadeia) {
      const list = chains.get(cfg.cadeia) ?? [];
      list.push(arrow);
      chains.set(cfg.cadeia, list);
    } else {
      singles.push(arrow);
    }
  }

  const trilhas: TrilhaFluxo[] = [];

  const addTrack = (id: string, arrows: ExcalidrawElement[]) => {
    const config = resolverFluxoConfig(arrows[0]);
    if (!config) {
      return;
    }
    const trechos = arrows
      .map(buildSegments)
      .filter((t): t is TrechoSeta => t !== null);
    if (trechos.length === 0) {
      return;
    }
    const cumulativeLengths: number[] = [];
    let totalLength = 0;
    for (const t of trechos) {
      totalLength += t.totalLength;
      cumulativeLengths.push(totalLength);
    }
    trilhas.push({
      id,
      config,
      trechos,
      cumulativeLengths,
      totalLength,
      lastLegByDot: new Array(config.quantidade).fill(-1),
      lastCycleByDot: new Array(config.quantidade).fill(0),
    });
  };

  for (const [chainName, chainArrows] of chains.entries()) {
    addTrack(`chain:${chainName}`, ordenarCadeia(chainArrows));
  }
  for (const arrow of singles) {
    addTrack(`single:${arrow.id}`, [arrow]);
  }

  if (trilhas.length === 0) {
    return null;
  }

  let startTs: number | null = null;
  const activePulses = new Map<string, { startTs: number }>();

  return {
    id: "lousa-fluxo",
    continuous: true,
    render: (ctx, camera, timestamp) => {
      if (startTs === null) {
        startTs = timestamp;
      }
      const elapsedSec = Math.max(0, (timestamp - startTs) / 1000);
      let anyActiveTrack = false;

      for (const trilha of trilhas) {
        const { cor, velocidade, quantidade, sentido, tamanho, modo } =
          trilha.config;
        const len = trilha.totalLength;
        const durationSec = len / velocidade;
        if (durationSec <= 0) {
          continue;
        }

        for (let q = 0; q < quantidade; q++) {
          const offsetFrac = q / quantidade;
          let progress: number;
          let cycleIndex = 0;
          let movingForward = true;

          if (sentido === "ida-e-volta") {
            const rawPhase = elapsedSec / (durationSec * 2) + offsetFrac;
            if (modo === "uma-vez" && rawPhase >= 1) {
              continue;
            }
            anyActiveTrack = true;
            cycleIndex = Math.floor(rawPhase);
            const frac = rawPhase - cycleIndex;
            if (frac <= 0.5) {
              progress = frac * 2;
              movingForward = true;
            } else {
              progress = (1 - frac) * 2;
              movingForward = false;
            }
          } else {
            const rawPhase = elapsedSec / durationSec + offsetFrac;
            if (modo === "uma-vez" && rawPhase >= 1) {
              continue;
            }
            anyActiveTrack = true;
            cycleIndex = Math.floor(rawPhase);
            const frac = rawPhase - cycleIndex;
            movingForward = sentido === "ida";
            progress = movingForward ? frac : 1 - frac;
          }

          const dist = progress * len;
          const pt = sampleTrack(trilha, dist);

          // Detecta chegada no destino do trecho para disparar pulso de 300ms
          const prevLeg = trilha.lastLegByDot[q];
          const prevCycle = trilha.lastCycleByDot[q];
          if (
            prevLeg !== -1 &&
            (pt.legIndex !== prevLeg || cycleIndex !== prevCycle)
          ) {
            const completedTrecho = trilha.trechos[prevLeg];
            const targetId = movingForward
              ? completedTrecho?.endTargetId
              : completedTrecho?.startTargetId;
            if (targetId && byId.has(targetId)) {
              activePulses.set(targetId, { startTs: timestamp });
            }
          }
          trilha.lastLegByDot[q] = pt.legIndex;
          trilha.lastCycleByDot[q] = cycleIndex;

          // Desenha leve rastro atrás da bolinha
          const dirSign = movingForward ? -1 : 1;
          const trailSteps = [24, 16, 8];
          for (let tIdx = 0; tIdx < trailSteps.length; tIdx++) {
            const trailDist = dist + dirSign * trailSteps[tIdx];
            if (trailDist < 0 || trailDist > len) {
              continue;
            }
            const tPt = sampleTrack(trilha, trailDist);
            const tScreen = cenaParaTela(tPt.x, tPt.y, camera);
            const alpha = 0.16 + tIdx * 0.12;
            const r = Math.max(2, tamanho * (0.45 + tIdx * 0.15) * camera.zoom);
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.fillStyle = cor;
            ctx.beginPath();
            ctx.arc(tScreen.x, tScreen.y, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          // Bolinha principal
          const screenPt = cenaParaTela(pt.x, pt.y, camera);
          const radius = Math.max(3, tamanho * camera.zoom);
          ctx.save();
          ctx.fillStyle = cor;
          ctx.shadowColor = cor;
          ctx.shadowBlur = 8 * camera.zoom;
          ctx.beginPath();
          ctx.arc(screenPt.x, screenPt.y, radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Desenha pulsos ativos (300 ms) nos cartões de destino
      for (const [targetId, pulse] of Array.from(activePulses.entries())) {
        const age = timestamp - pulse.startTs;
        if (age >= PULSE_DURATION_MS) {
          activePulses.delete(targetId);
          continue;
        }
        const targetEl = byId.get(targetId);
        if (targetEl) {
          const alpha = 1 - age / PULSE_DURATION_MS;
          drawElementPulse(ctx, targetEl, camera, alpha);
        }
      }

      return anyActiveTrack || activePulses.size > 0;
    },
  };
};
