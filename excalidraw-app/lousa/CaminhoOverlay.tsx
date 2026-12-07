import { useEffect, useRef } from "react";

import type { ExcalidrawFrameElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { cenaParaTela } from "../presentation/efeitos/camada";

import { ordenarMolduras } from "./passoAtual";

import type { CameraState } from "../presentation/efeitos/camada";

const bordaEntreMolduras = (
  a: ExcalidrawFrameElement,
  b: ExcalidrawFrameElement,
): { x1: number; y1: number; x2: number; y2: number } => {
  const acx = a.x + a.width / 2;
  const acy = a.y + a.height / 2;
  const bcx = b.x + b.width / 2;
  const bcy = b.y + b.height / 2;
  const dx = bcx - acx;
  const dy = bcy - acy;

  if (Math.abs(dx) >= Math.abs(dy)) {
    const sign = dx >= 0 ? 1 : -1;
    return {
      x1: acx + (sign * a.width) / 2,
      y1: acy,
      x2: bcx - (sign * b.width) / 2,
      y2: bcy,
    };
  }
  const sign = dy >= 0 ? 1 : -1;
  return {
    x1: acx,
    y1: acy + (sign * a.height) / 2,
    x2: bcx,
    y2: bcy - (sign * b.height) / 2,
  };
};

/**
 * Desenha no canvas as setas tracejadas e numeradas (`1 → 2 → 3...`) do caminho mapeado.
 */
export const desenharCaminhoNoCanvas = (
  ctx: CanvasRenderingContext2D,
  frames: readonly ExcalidrawFrameElement[],
  camera: CameraState,
): void => {
  if (frames.length < 2) {
    return;
  }

  ctx.save();
  for (let i = 0; i < frames.length - 1; i++) {
    const a = frames[i];
    const b = frames[i + 1];
    const seg = bordaEntreMolduras(a, b);
    const p1 = cenaParaTela(seg.x1, seg.y1, camera);
    const p2 = cenaParaTela(seg.x2, seg.y2, camera);

    const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    if (dist < 12) {
      continue;
    }

    ctx.strokeStyle = "rgba(124, 232, 242, 0.55)";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    // Ponta da seta
    const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
    const headLen = 9;
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(124, 232, 242, 0.75)";
    ctx.beginPath();
    ctx.moveTo(p2.x, p2.y);
    ctx.lineTo(
      p2.x - headLen * Math.cos(angle - Math.PI / 6),
      p2.y - headLen * Math.sin(angle - Math.PI / 6),
    );
    ctx.lineTo(
      p2.x - headLen * Math.cos(angle + Math.PI / 6),
      p2.y - headLen * Math.sin(angle + Math.PI / 6),
    );
    ctx.closePath();
    ctx.fill();

    // Etiqueta numérica no meio
    const mx = (p1.x + p2.x) / 2;
    const my = (p1.y + p2.y) / 2;
    ctx.fillStyle = "rgba(11, 15, 22, 0.88)";
    ctx.beginPath();
    ctx.arc(mx, my, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(124, 232, 242, 0.65)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#7ce8f2";
    ctx.font = "600 11px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(i + 1), mx, my + 0.5);
  }
  ctx.restore();
};

export const CaminhoOverlay = ({
  excalidrawAPI,
  enabled,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI;
  enabled: boolean;
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const clear = () => {
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    };

    if (!enabled) {
      clear();
      return;
    }

    let raf: number | null = null;
    const render = () => {
      raf = null;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const dpr = window.devicePixelRatio || 1;
      if (
        canvas.width !== Math.round(w * dpr) ||
        canvas.height !== Math.round(h * dpr)
      ) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        return;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const elements = excalidrawAPI.getSceneElements();
      const appState = excalidrawAPI.getAppState();
      const frames = ordenarMolduras(elements);
      desenharCaminhoNoCanvas(ctx, frames, {
        scrollX: appState.scrollX,
        scrollY: appState.scrollY,
        zoom: appState.zoom.value,
      });
    };

    const schedule = () => {
      if (raf === null) {
        raf = window.requestAnimationFrame(render);
      }
    };

    const unsub = excalidrawAPI.onChange(schedule);
    window.addEventListener("resize", schedule);
    schedule();

    return () => {
      unsub();
      window.removeEventListener("resize", schedule);
      if (raf !== null) {
        window.cancelAnimationFrame(raf);
      }
      clear();
    };
  }, [enabled, excalidrawAPI]);

  if (!enabled) {
    return null;
  }

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: "fixed",
        inset: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        zIndex: 3,
      }}
      aria-hidden="true"
    />
  );
};
