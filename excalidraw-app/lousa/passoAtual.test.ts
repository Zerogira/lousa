import { newElement, newFrameElement } from "@excalidraw/element";

import {
  centroDaTela,
  indicePassoAtual,
  normalizarOrdens,
  ordenarMolduras,
  passoDoHash,
} from "./passoAtual";

const f1 = newFrameElement({ x: 0, y: 0, width: 1600, height: 900 });
const f2 = newFrameElement({ x: 0, y: 1300, width: 1600, height: 900 });
const f3 = newFrameElement({ x: 0, y: 2600, width: 1600, height: 900 });
const dentroDeF2 = {
  ...newElement({ type: "rectangle", x: 10, y: 1310, width: 10, height: 10 }),
  frameId: f2.id,
};

describe("lousa/passoAtual", () => {
  it("ordena as molduras por y e x no fallback legado", () => {
    expect(ordenarMolduras([f3, dentroDeF2, f1, f2]).map((f) => f.id)).toEqual([
      f1.id,
      f2.id,
      f3.id,
    ]);
    const dir = newFrameElement({ x: 2000, y: 0, width: 1600, height: 900 });
    expect(ordenarMolduras([dir, f1]).map((f) => f.id)).toEqual([
      f1.id,
      dir.id,
    ]);
  });

  it("prioriza customData.ordem em layout 2D (direita, baixo, esquerda, cima)", () => {
    const a = newFrameElement({
      x: 0,
      y: 0,
      width: 1600,
      height: 900,
      customData: { ordem: 1 },
    });
    const b = newFrameElement({
      x: 2000,
      y: 0,
      width: 1600,
      height: 900,
      customData: { ordem: 2 },
    });
    const c = newFrameElement({
      x: 2000,
      y: 1300,
      width: 1600,
      height: 900,
      customData: { ordem: 3 },
    });
    const d = newFrameElement({
      x: 0,
      y: -1300,
      width: 1600,
      height: 900,
      customData: { ordem: 4 },
    });

    expect(ordenarMolduras([d, b, c, a]).map((f) => f.id)).toEqual([
      a.id,
      b.id,
      c.id,
      d.id,
    ]);

    const norm = normalizarOrdens([d, a]);
    expect(norm.find((e) => e.id === a.id)?.customData?.ordem).toBe(1);
    expect(norm.find((e) => e.id === d.id)?.customData?.ordem).toBe(2);
  });

  it("usa a moldura selecionada ou a do elemento selecionado", () => {
    const frames = [f1, f2, f3];
    const els = [f1, f2, f3, dentroDeF2];
    expect(indicePassoAtual(frames, els, { [f3.id]: true })).toBe(2);
    expect(indicePassoAtual(frames, els, { [dentroDeF2.id]: true })).toBe(1);
  });

  it("sem seleção, usa a moldura mais perto do centro da tela", () => {
    const frames = [f1, f2, f3];
    const centro = centroDaTela({
      scrollX: 0,
      scrollY: -2500,
      width: 1000,
      height: 800,
      zoom: { value: 1 },
    });
    expect(indicePassoAtual(frames, frames, {}, centro)).toBe(2);
    expect(indicePassoAtual(frames, frames, {})).toBe(0);
  });

  it("lê o passo do hash", () => {
    expect(passoDoHash("#presentation=3")).toBe(3);
    expect(passoDoHash("#json=a,b")).toBeNull();
    expect(passoDoHash("")).toBeNull();
  });
});
