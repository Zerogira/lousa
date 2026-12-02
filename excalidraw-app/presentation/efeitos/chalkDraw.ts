import { exportToSvg } from "@excalidraw/excalidraw";
import { newElement } from "@excalidraw/element";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { AppState, BinaryFiles } from "@excalidraw/excalidraw/types";

import { prefersReducedMotion } from "./camada";

import type { CameraState, EfeitoAtivo } from "./camada";

interface PathItem {
  path2d: Path2D;
  length: number;
  transform: string;
  stroke: string;
  strokeWidth: number;
  lineCap: CanvasLineCap;
  lineJoin: CanvasLineJoin;
  fill: string;
  opacity: number;
}

interface TextItem {
  text: string;
  x: number;
  y: number;
  font: string;
  fill: string;
  textAlign: CanvasTextAlign;
  transform: string;
  opacity: number;
}

export interface ChalkEffectController {
  effect: EfeitoAtivo;
  setProgress: (progress: number) => void;
  finish: () => void;
}

const collectTransformChain = (el: Element, root: Element): string => {
  const parts: string[] = [];
  let cur: Element | null = el;
  while (cur && cur !== root) {
    const t = cur.getAttribute("transform");
    if (t) {
      parts.unshift(t);
    }
    cur = cur.parentElement;
  }
  return parts.join(" ");
};

const applyTransform = (
  ctx: CanvasRenderingContext2D,
  transform: string,
): void => {
  if (!transform) {
    return;
  }
  const fnRe = /(translate|rotate|scale)\(([^)]+)\)/g;
  for (const match of transform.matchAll(fnRe)) {
    const fn = match[1];
    const args = match[2]
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (fn === "translate") {
      ctx.translate(args[0] || 0, args[1] || 0);
    } else if (fn === "rotate") {
      const deg = args[0] || 0;
      if (deg !== 0) {
        const cx = args[1] || 0;
        const cy = args[2] || 0;
        ctx.translate(cx, cy);
        ctx.rotate((deg * Math.PI) / 180);
        ctx.translate(-cx, -cy);
      }
    } else if (fn === "scale") {
      const sx = args[0] ?? 1;
      const sy = args[1] ?? sx;
      ctx.scale(sx, sy);
    }
  }
};

/**
 * Prepara o efeito de giz sendo traçado na camada de efeitos (`<canvas>`),
 * acompanhando `scrollX`, `scrollY` e `zoom` da câmera atual.
 */
export const prepareChalkEffect = async (opts: {
  addedElements: ExcalidrawElement[];
  appState: Readonly<AppState>;
  files?: BinaryFiles | null;
  frameWidth: number;
  frameHeight: number;
}): Promise<ChalkEffectController | null> => {
  if (prefersReducedMotion()) {
    return null;
  }

  const { addedElements, appState, files, frameWidth, frameHeight } = opts;

  // Âncora invisível para manter a origem (0, 0) da moldura alinhada à cena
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

  const paths: PathItem[] = [];
  for (const path of Array.from(svg.querySelectorAll("path"))) {
    const d = path.getAttribute("d");
    if (!d || typeof path.getTotalLength !== "function") {
      continue;
    }
    const length = path.getTotalLength();
    if (length <= 0) {
      continue;
    }
    const stroke = path.getAttribute("stroke") || "none";
    const fill = path.getAttribute("fill") || "none";
    if (stroke === "transparent" && fill === "transparent") {
      continue;
    }
    const opacityAttr = Number(
      path.getAttribute("stroke-opacity") ??
        path.getAttribute("opacity") ??
        path.parentElement?.getAttribute("stroke-opacity") ??
        1,
    );
    paths.push({
      path2d: new Path2D(d),
      length,
      transform: collectTransformChain(path, svg),
      stroke,
      strokeWidth: Number(path.getAttribute("stroke-width") || 2),
      lineCap: (path.getAttribute("stroke-linecap") ||
        "round") as CanvasLineCap,
      lineJoin: (path.getAttribute("stroke-linejoin") ||
        "round") as CanvasLineJoin,
      fill,
      opacity: Number.isFinite(opacityAttr) ? opacityAttr : 1,
    });
  }

  const texts: TextItem[] = [];
  for (const textEl of Array.from(svg.querySelectorAll("text"))) {
    const content = textEl.textContent ?? "";
    if (!content) {
      continue;
    }
    const fontSize = textEl.getAttribute("font-size") || "24px";
    const fontFamily =
      textEl.getAttribute("font-family") || "Excalifont, Virgil, sans-serif";
    const anchorAttr = textEl.getAttribute("text-anchor");
    const textAlign: CanvasTextAlign =
      anchorAttr === "middle"
        ? "center"
        : anchorAttr === "end"
        ? "right"
        : "left";
    const opacityAttr = Number(textEl.getAttribute("opacity") ?? 1);
    texts.push({
      text: content,
      x: Number(textEl.getAttribute("x") || 0),
      y: Number(textEl.getAttribute("y") || 0),
      font: `${fontSize} ${fontFamily}`,
      fill: textEl.getAttribute("fill") || "#e9ecef",
      textAlign,
      transform: collectTransformChain(textEl, svg),
      opacity: Number.isFinite(opacityAttr) ? opacityAttr : 1,
    });
  }

  let progress = 0;
  let done = false;

  const effect: EfeitoAtivo = {
    id: "lousa-chalk",
    render: (ctx: CanvasRenderingContext2D, camera: CameraState) => {
      if (done) {
        return false;
      }

      const clamped = Math.max(0, Math.min(1, progress));
      // Aplica a mesma transformação de cenaParaTela(x, y, camera)
      ctx.scale(camera.zoom, camera.zoom);
      ctx.translate(camera.scrollX, camera.scrollY);

      for (const item of paths) {
        ctx.save();
        applyTransform(ctx, item.transform);
        ctx.globalAlpha = item.opacity;
        if (item.stroke !== "none" && item.stroke !== "transparent") {
          ctx.strokeStyle = item.stroke;
          ctx.lineWidth = item.strokeWidth;
          ctx.lineCap = item.lineCap;
          ctx.lineJoin = item.lineJoin;
          ctx.setLineDash([item.length, item.length]);
          ctx.lineDashOffset = item.length * (1 - clamped);
          ctx.stroke(item.path2d);
        }
        ctx.restore();
      }

      const textOpacity = clamped <= 0.35 ? 0 : (clamped - 0.35) / 0.65;
      if (textOpacity > 0) {
        for (const item of texts) {
          ctx.save();
          applyTransform(ctx, item.transform);
          ctx.globalAlpha = item.opacity * textOpacity;
          ctx.font = item.font;
          ctx.fillStyle = item.fill;
          ctx.textAlign = item.textAlign;
          ctx.fillText(item.text, item.x, item.y);
          ctx.restore();
        }
      }

      return !done;
    },
  };

  return {
    effect,
    setProgress: (p: number) => {
      progress = p;
    },
    finish: () => {
      done = true;
    },
  };
};
