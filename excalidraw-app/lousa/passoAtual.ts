import type {
  ExcalidrawElement,
  ExcalidrawFrameElement,
} from "@excalidraw/element/types";

const ordemExplicita = (frame: ExcalidrawFrameElement): number | null => {
  const val = frame.customData?.ordem;
  return typeof val === "number" && Number.isFinite(val) ? val : null;
};

const prefixoNumerico = (frame: ExcalidrawFrameElement): number | null => {
  const m = (frame.name ?? "").match(/^\s*(\d+)\s*[-.:)]/);
  return m ? Number(m[1]) : null;
};

/**
 * Molduras da cena na ordem da apresentação (caminho mapeado):
 * 1. `customData.ordem`
 * 2. prefixo numérico do nome (`01 - ...`)
 * 3. posição `y` crescente, depois `x` crescente (legado)
 */
export const ordenarMolduras = (
  elements: readonly ExcalidrawElement[],
): ExcalidrawFrameElement[] =>
  elements
    .filter(
      (e): e is ExcalidrawFrameElement => e.type === "frame" && !e.isDeleted,
    )
    .sort((a, b) => {
      const oa = ordemExplicita(a);
      const ob = ordemExplicita(b);
      if (oa !== null && ob !== null && oa !== ob) {
        return oa - ob;
      }
      if (oa !== null && ob === null) {
        return -1;
      }
      if (oa === null && ob !== null) {
        return 1;
      }

      const pa = prefixoNumerico(a);
      const pb = prefixoNumerico(b);
      if (pa !== null && pb !== null && pa !== pb) {
        return pa - pb;
      }

      return a.y - b.y || a.x - b.x;
    });

/**
 * Garante `customData.ordem` sequencial (`1..N`) em todas as molduras ativas,
 * preservando a ordem atual de `ordenarMolduras`.
 */
export const normalizarOrdens = (
  elements: readonly ExcalidrawElement[],
): ExcalidrawElement[] => {
  const ordenadas = ordenarMolduras(elements);
  const ordemPorId = new Map<string, number>();
  ordenadas.forEach((f, idx) => ordemPorId.set(f.id, idx + 1));

  return elements.map((el) => {
    const novaOrdem = ordemPorId.get(el.id);
    if (novaOrdem === undefined) {
      return el;
    }
    if (el.customData?.ordem === novaOrdem) {
      return el;
    }
    return {
      ...el,
      customData: {
        ...(el.customData ?? {}),
        ordem: novaOrdem,
      },
    } as ExcalidrawElement;
  });
};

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
