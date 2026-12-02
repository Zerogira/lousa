import type {
  ExcalidrawElement,
  ExcalidrawFrameElement,
} from "@excalidraw/element/types";

/** Molduras da cena na ordem da apresentação (de cima para baixo). */
export const ordenarMolduras = (
  elements: readonly ExcalidrawElement[],
): ExcalidrawFrameElement[] =>
  elements
    .filter(
      (e): e is ExcalidrawFrameElement => e.type === "frame" && !e.isDeleted,
    )
    .sort((a, b) => a.y - b.y);

export interface Viewport {
  scrollX: number;
  scrollY: number;
  width: number;
  height: number;
  zoom: { value: number };
}

/** Ponto da cena que está no centro da tela. */
export const centroDaTela = (v: Viewport) => ({
  x: -v.scrollX + v.width / 2 / v.zoom.value,
  y: -v.scrollY + v.height / 2 / v.zoom.value,
});

/**
 * Índice do passo atual no editor: a moldura selecionada (ou a moldura do
 * elemento selecionado); sem seleção, a moldura mais perto do centro da tela.
 */
export const indicePassoAtual = (
  frames: readonly ExcalidrawFrameElement[],
  elements: readonly ExcalidrawElement[],
  selectedElementIds: Readonly<Record<string, true | boolean>>,
  centro?: { x: number; y: number },
): number => {
  if (frames.length === 0) {
    return 0;
  }
  const indexById = new Map(frames.map((f, i) => [f.id, i]));
  let melhorSelecionado = -1;
  for (const el of elements) {
    if (!selectedElementIds[el.id] || el.isDeleted) {
      continue;
    }
    const idx = indexById.get(el.id) ?? indexById.get(el.frameId ?? "") ?? -1;
    if (idx !== -1 && (melhorSelecionado === -1 || idx < melhorSelecionado)) {
      melhorSelecionado = idx;
    }
  }
  if (melhorSelecionado !== -1) {
    return melhorSelecionado;
  }
  if (!centro) {
    return 0;
  }
  let melhor = 0;
  let melhorDist = Infinity;
  frames.forEach((f, i) => {
    const dx = Math.max(f.x - centro.x, 0, centro.x - (f.x + f.width));
    const dy = Math.max(f.y - centro.y, 0, centro.y - (f.y + f.height));
    const dist = dx * dx + dy * dy;
    if (dist < melhorDist) {
      melhorDist = dist;
      melhor = i;
    }
  });
  return melhor;
};

const RE_PRESENTATION_HASH = /^#presentation=(\d+)$/;

/** Número do passo no hash `#presentation=N`, ou `null` se não for apresentação. */
export const passoDoHash = (hash: string): number | null => {
  const m = hash.match(RE_PRESENTATION_HASH);
  return m ? Number(m[1]) : null;
};
