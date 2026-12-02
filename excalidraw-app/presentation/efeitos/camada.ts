import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

export interface CameraState {
  scrollX: number;
  scrollY: number;
  zoom: number;
}

export interface EfeitoAtivo {
  id: string;
  continuous?: boolean;
  render: (
    ctx: CanvasRenderingContext2D,
    camera: CameraState,
    timestamp: number,
  ) => boolean;
}

/**
 * Converte coordenadas da cena do Excalidraw para pixels na tela.
 */
export const cenaParaTela = (
  x: number,
  y: number,
  camera: CameraState,
): { x: number; y: number } => ({
  x: (x + camera.scrollX) * camera.zoom,
  y: (y + camera.scrollY) * camera.zoom,
});

/**
 * Converte pixels da tela para coordenadas da cena do Excalidraw.
 */
export const telaParaCena = (
  screenX: number,
  screenY: number,
  camera: CameraState,
): { x: number; y: number } => ({
  x: screenX / camera.zoom - camera.scrollX,
  y: screenY / camera.zoom - camera.scrollY,
});

export const prefersReducedMotion = (): boolean =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Gerencia um único `<canvas>` de efeitos e um único laço `requestAnimationFrame`
 * que para sozinho quando não há efeitos ativos.
 */
export class CamadaEfeitos {
  private canvas: HTMLCanvasElement;
  private getCamera: () => CameraState;
  private effects = new Map<string, EfeitoAtivo>();
  private rafId: number | null = null;
  private width = 0;
  private height = 0;

  constructor(canvas: HTMLCanvasElement, getCamera: () => CameraState) {
    this.canvas = canvas;
    this.getCamera = getCamera;
  }

  static fromExcalidrawAPI(
    canvas: HTMLCanvasElement,
    excalidrawAPI: ExcalidrawImperativeAPI,
  ): CamadaEfeitos {
    return new CamadaEfeitos(canvas, () => {
      const appState = excalidrawAPI.getAppState();
      return {
        scrollX: appState.scrollX,
        scrollY: appState.scrollY,
        zoom: appState.zoom.value,
      };
    });
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    const dpr =
      typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
  }

  add(effect: EfeitoAtivo): void {
    if (effect.continuous && prefersReducedMotion()) {
      return;
    }
    this.effects.set(effect.id, effect);
    this.ensureLoop();
  }

  remove(id: string): void {
    this.effects.delete(id);
    if (this.effects.size === 0) {
      this.stopAndClear();
    }
  }

  clear(): void {
    this.effects.clear();
    this.stopAndClear();
  }

  get activeCount(): number {
    return this.effects.size;
  }

  get isRunning(): boolean {
    return this.rafId !== null;
  }

  private ensureLoop(): void {
    if (this.rafId !== null || this.effects.size === 0) {
      return;
    }
    const tick = (timestamp: number) => {
      this.rafId = null;
      this.drawFrame(timestamp);
      if (this.effects.size > 0) {
        this.rafId = requestAnimationFrame(tick);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stopAndClear(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    const ctx = this.canvas.getContext("2d");
    if (ctx) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }

  private drawFrame(timestamp: number): void {
    const ctx = this.canvas.getContext("2d");
    if (!ctx) {
      return;
    }
    const dpr =
      typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    const camera = this.getCamera();
    for (const [id, effect] of Array.from(this.effects.entries())) {
      ctx.save();
      const keep = effect.render(ctx, camera, timestamp);
      ctx.restore();
      if (!keep) {
        this.effects.delete(id);
      }
    }

    if (this.effects.size === 0) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }
}
