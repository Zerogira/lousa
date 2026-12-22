import { getStroke } from "perfect-freehand";

import { cenaParaTela } from "./camada";

import type { CameraState, EfeitoAtivo } from "./camada";

export type FerramentaCaneta =
  | "apontar"
  | "caneta"
  | "borracha"
  | "retangulo"
  | "texto";
export type EstiloCaneta = "giz" | "giz-grosso" | "marca-texto" | "laser";

export interface PontoCaneta {
  x: number;
  y: number;
  pressure?: number;
}

/** Forma do risco ao vivo: traço livre, retângulo (2 pontos) ou texto (1 ponto). */
export type FormaRisco = "livre" | "retangulo" | "texto";

export interface RiscoCaneta {
  id: string;
  pontos: PontoCaneta[];
  cor: string;
  estilo: EstiloCaneta;
  createdAt: number;
  forma?: FormaRisco;
  texto?: string;
  /** espessura própria (rabisco do celular); senão vale a do estilo */
  largura?: number;
}

/** Tamanho (na cena) do texto escrito ao vivo. */
export const TAMANHO_TEXTO_AO_VIVO = 30;
const LARGURA_MEDIA_CARACTERE = 0.55;

/** Retângulo normalizado (canto superior esquerdo + tamanho) de um risco `retangulo`. */
export const retanguloDoRisco = (
  risco: RiscoCaneta,
): { x: number; y: number; w: number; h: number } | null => {
  if (risco.pontos.length < 2) {
    return null;
  }
  const [a, b] = [risco.pontos[0], risco.pontos[risco.pontos.length - 1]];
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(b.x - a.x),
    h: Math.abs(b.y - a.y),
  };
};

/** Caixa (na cena) ocupada por um texto ao vivo, para a borracha acertar. */
export const caixaDoTexto = (
  risco: RiscoCaneta,
): { x: number; y: number; w: number; h: number } | null => {
  const p = risco.pontos[0];
  if (!p || !risco.texto) {
    return null;
  }
  const linhas = risco.texto.split("\n");
  const maior = Math.max(...linhas.map((l) => l.length));
  return {
    x: p.x,
    y: p.y,
    w: maior * TAMANHO_TEXTO_AO_VIVO * LARGURA_MEDIA_CARACTERE,
    h: linhas.length * TAMANHO_TEXTO_AO_VIVO * 1.25,
  };
};

export const CORES_CANETA: Array<{ nome: string; hex: string; tecla: string }> =
  [
    { nome: "Giz", hex: "#e9ecef", tecla: "1" },
    { nome: "Amarelo", hex: "#ffd43b", tecla: "2" },
    { nome: "Verde", hex: "#69db7c", tecla: "3" },
    { nome: "Azul", hex: "#74c0fc", tecla: "4" },
    { nome: "Vermelho", hex: "#ff6b6b", tecla: "5" },
  ];

export const LASER_TTL_MS = 1500;

const STROKE_OPTIONS: Record<
  EstiloCaneta,
  { size: number; thinning: number; smoothing: number; streamline: number }
> = {
  giz: { size: 7, thinning: 0.45, smoothing: 0.5, streamline: 0.45 },
  "giz-grosso": { size: 15, thinning: 0.35, smoothing: 0.45, streamline: 0.4 },
  "marca-texto": { size: 22, thinning: 0.1, smoothing: 0.65, streamline: 0.6 },
  laser: { size: 6, thinning: 0.3, smoothing: 0.6, streamline: 0.5 },
};

const hashSeed = (str: string): number => {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

const nextRand = (seed: number): number => {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
};

export const distanciaPontoSegmento = (
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number => {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    return Math.hypot(px - x1, py - y1);
  }
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
};

export const riscoAcertouPonto = (
  risco: RiscoCaneta,
  x: number,
  y: number,
  raio: number,
): boolean => {
  const pts = risco.pontos;
  if (pts.length === 0) {
    return false;
  }
  if (risco.forma === "texto") {
    const c = caixaDoTexto(risco);
    return (
      !!c &&
      x >= c.x - raio &&
      x <= c.x + c.w + raio &&
      y >= c.y - raio &&
      y <= c.y + c.h + raio
    );
  }
  if (risco.forma === "retangulo") {
    const r = retanguloDoRisco(risco);
    if (!r) {
      return false;
    }
    const cantos: Array<[number, number]> = [
      [r.x, r.y],
      [r.x + r.w, r.y],
      [r.x + r.w, r.y + r.h],
      [r.x, r.y + r.h],
    ];
    return cantos.some(([x1, y1], i) => {
      const [x2, y2] = cantos[(i + 1) % 4];
      return distanciaPontoSegmento(x, y, x1, y1, x2, y2) <= raio;
    });
  }
  if (pts.length === 1) {
    return Math.hypot(x - pts[0].x, y - pts[0].y) <= raio;
  }
  for (let i = 0; i < pts.length - 1; i++) {
    if (
      distanciaPontoSegmento(
        x,
        y,
        pts[i].x,
        pts[i].y,
        pts[i + 1].x,
        pts[i + 1].y,
      ) <= raio
    ) {
      return true;
    }
  }
  return false;
};

export const filtrarLasersExpirados = (
  riscos: RiscoCaneta[],
  now: number,
): RiscoCaneta[] =>
  riscos.filter(
    (r) => r.estilo !== "laser" || now - r.createdAt < LASER_TTL_MS,
  );

const drawStrokePolygon = (
  ctx: CanvasRenderingContext2D,
  screenPoints: number[][],
  risco: RiscoCaneta,
  camera: CameraState,
  now: number,
) => {
  const opts = STROKE_OPTIONS[risco.estilo];
  const outline = getStroke(screenPoints, {
    size: Math.max(2, (risco.largura ?? opts.size) * camera.zoom),
    thinning: opts.thinning,
    smoothing: opts.smoothing,
    streamline: opts.streamline,
    simulatePressure: screenPoints.every((p) => p[2] === undefined),
  });
  if (outline.length < 2) {
    return;
  }

  ctx.save();

  if (risco.estilo === "marca-texto") {
    ctx.globalAlpha = 0.32;
  } else if (risco.estilo === "laser") {
    const age = Math.max(0, now - risco.createdAt);
    const alpha = Math.max(0, 1 - age / LASER_TTL_MS);
    ctx.globalAlpha = alpha;
    ctx.shadowColor = risco.cor;
    ctx.shadowBlur = 12 * camera.zoom;
  } else if (risco.estilo === "giz-grosso") {
    ctx.globalAlpha = 0.86;
  } else {
    ctx.globalAlpha = 0.92;
  }

  ctx.fillStyle = risco.cor;
  ctx.beginPath();
  ctx.moveTo(outline[0][0], outline[0][1]);
  for (let i = 1; i < outline.length; i++) {
    const prev = outline[i - 1];
    const curr = outline[i];
    const midX = (prev[0] + curr[0]) / 2;
    const midY = (prev[1] + curr[1]) / 2;
    ctx.quadraticCurveTo(prev[0], prev[1], midX, midY);
  }
  ctx.closePath();
  ctx.fill();

  // Textura granulada para giz e giz-grosso (falhas sutis determinísticas)
  if (risco.estilo === "giz" || risco.estilo === "giz-grosso") {
    const baseSeed = hashSeed(risco.id);
    const speckleCount = risco.estilo === "giz-grosso" ? 18 : 10;
    const step = Math.max(1, Math.floor(outline.length / speckleCount));
    ctx.globalCompositeOperation = "destination-out";
    ctx.globalAlpha = risco.estilo === "giz-grosso" ? 0.38 : 0.24;
    for (let i = 0; i < outline.length; i += step) {
      const [ox, oy] = outline[i];
      const rx = (nextRand(baseSeed + i * 3) - 0.5) * 4 * camera.zoom;
      const ry = (nextRand(baseSeed + i * 7) - 0.5) * 4 * camera.zoom;
      const r =
        (risco.estilo === "giz-grosso" ? 2.2 : 1.4) *
        Math.max(0.5, nextRand(baseSeed + i * 11)) *
        camera.zoom;
      ctx.beginPath();
      ctx.arc(ox + rx, oy + ry, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
};

const desenharRetangulo = (
  ctx: CanvasRenderingContext2D,
  risco: RiscoCaneta,
  camera: CameraState,
  offsetX: number,
  offsetY: number,
) => {
  const r = retanguloDoRisco(risco);
  if (!r) {
    return;
  }
  const topo = cenaParaTela(r.x + offsetX, r.y + offsetY, camera);
  ctx.save();
  ctx.globalAlpha = 0.92;
  ctx.strokeStyle = risco.cor;
  ctx.lineWidth = Math.max(2, 5 * camera.zoom);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeRect(topo.x, topo.y, r.w * camera.zoom, r.h * camera.zoom);
  ctx.restore();
};

const desenharTexto = (
  ctx: CanvasRenderingContext2D,
  risco: RiscoCaneta,
  camera: CameraState,
  offsetX: number,
  offsetY: number,
) => {
  const p = risco.pontos[0];
  if (!p || !risco.texto) {
    return;
  }
  const tela = cenaParaTela(p.x + offsetX, p.y + offsetY, camera);
  const tamanho = TAMANHO_TEXTO_AO_VIVO * camera.zoom;
  ctx.save();
  ctx.globalAlpha = 0.95;
  ctx.fillStyle = risco.cor;
  ctx.font = `${tamanho}px Excalifont, Virgil, "Segoe Print", cursive`;
  ctx.textBaseline = "top";
  risco.texto.split("\n").forEach((linha, i) => {
    ctx.fillText(linha, tela.x, tela.y + i * tamanho * 1.25);
  });
  ctx.restore();
};

export interface CanetaRenderEntry {
  risco: RiscoCaneta;
  offsetX: number;
  offsetY: number;
}

export const criarEfeitoCaneta = (
  getEntries: (now: number) => CanetaRenderEntry[],
): EfeitoAtivo => ({
  id: "lousa-caneta",
  render: (ctx, camera, timestamp) => {
    const now = performance.now();
    const entries = getEntries(now);
    if (entries.length === 0) {
      return false;
    }

    for (const { risco, offsetX, offsetY } of entries) {
      if (risco.pontos.length === 0) {
        continue;
      }
      if (risco.forma === "retangulo") {
        desenharRetangulo(ctx, risco, camera, offsetX, offsetY);
        continue;
      }
      if (risco.forma === "texto") {
        desenharTexto(ctx, risco, camera, offsetX, offsetY);
        continue;
      }
      const screenPoints = risco.pontos.map((p) => {
        const sc = cenaParaTela(p.x + offsetX, p.y + offsetY, camera);
        return p.pressure !== undefined
          ? [sc.x, sc.y, p.pressure]
          : [sc.x, sc.y];
      });
      drawStrokePolygon(ctx, screenPoints, risco, camera, now || timestamp);
    }

    return true;
  },
});
