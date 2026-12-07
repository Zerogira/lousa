export interface AguasVivas {
  resize(): void;
  redraw(): void;
  setPointer(x: number, y: number): void;
  setPlaying(playing: boolean): void;
  destroy(): void;
}

export function criarAguasVivas(
  host: HTMLElement,
  canvas: HTMLCanvasElement,
): AguasVivas;
