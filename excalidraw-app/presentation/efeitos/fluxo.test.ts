import { newElement, newLinearElement } from "@excalidraw/element";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { criarEfeitoFluxo, ordenarCadeia, resolverFluxoConfig } from "./fluxo";

const makeArrow = (
  id: string,
  x: number,
  y: number,
  dx: number,
  startId?: string,
  endId?: string,
  fluxo?: any,
  opacity = 100,
): ExcalidrawElement =>
  ({
    ...newLinearElement({
      type: "arrow",
      x,
      y,
      points: [
        [0, 0],
        [dx, 0],
      ] as any,
      strokeColor: "#40c057",
      opacity,
      customData: fluxo !== undefined ? { name: id, fluxo } : { name: id },
    }),
    id,
    startBinding: startId ? { elementId: startId, focus: 0, gap: 14 } : null,
    endBinding: endId ? { elementId: endId, focus: 0, gap: 14 } : null,
  } as ExcalidrawElement);

describe("fluxo", () => {
  it("resolve opções padrão e personalizadas com resolverFluxoConfig", () => {
    const semFluxo = makeArrow("a0", 0, 0, 100);
    expect(resolverFluxoConfig(semFluxo)).toBeNull();

    const padrao = makeArrow("a1", 0, 0, 100, undefined, undefined, true);
    expect(resolverFluxoConfig(padrao)).toEqual({
      cor: "#40c057",
      velocidade: 160,
      quantidade: 1,
      sentido: "ida",
      tamanho: 6,
      cadeia: null,
      modo: "laco",
    });

    const custom = makeArrow("a2", 0, 0, 100, undefined, undefined, {
      cor: "#ffd43b",
      velocidade: 220,
      quantidade: 2,
      sentido: "ida-e-volta",
      tamanho: 8,
      cadeia: "pipeline",
      modo: "uma-vez",
    });
    expect(resolverFluxoConfig(custom)).toEqual({
      cor: "#ffd43b",
      velocidade: 220,
      quantidade: 2,
      sentido: "ida-e-volta",
      tamanho: 8,
      cadeia: "pipeline",
      modo: "uma-vez",
    });
  });

  it("ordena setas encadeadas por startBinding/endBinding", () => {
    const a2 = makeArrow("a2", 200, 0, 100, "job", "ia", { cadeia: "p" });
    const a3 = makeArrow("a3", 400, 0, 100, "ia", "rel", { cadeia: "p" });
    const a1 = makeArrow("a1", 0, 0, 100, "pend", "job", { cadeia: "p" });

    const ordered = ordenarCadeia([a2, a3, a1]);
    expect(ordered.map((e) => e.id)).toEqual(["a1", "a2", "a3"]);
  });

  it("ignora setas escurecidas e encerra efeito no modo uma-vez", () => {
    const dimmed = makeArrow("dim", 0, 0, 100, undefined, undefined, true, 15);
    expect(criarEfeitoFluxo([dimmed])).toBeNull();

    const target = {
      ...newElement({ type: "rectangle", x: 100, y: 0, width: 80, height: 60 }),
      id: "dest",
    } as ExcalidrawElement;
    const active = makeArrow("act", 0, 30, 100, "orig", "dest", {
      velocidade: 100,
      modo: "uma-vez",
    });

    const efeito = criarEfeitoFluxo([target, active]);
    expect(efeito).not.toBeNull();
    expect(efeito!.continuous).toBe(true);

    const ctx = {
      save: () => {},
      restore: () => {},
      beginPath: () => {},
      arc: () => {},
      fill: () => {},
      rect: () => {},
      roundRect: () => {},
      stroke: () => {},
      globalAlpha: 1,
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      shadowColor: "",
      shadowBlur: 0,
    } as unknown as CanvasRenderingContext2D;

    const camera = { scrollX: 0, scrollY: 0, zoom: 1 };
    expect(efeito!.render(ctx, camera, 0)).toBe(true);
    expect(efeito!.render(ctx, camera, 500)).toBe(true);
    expect(efeito!.render(ctx, camera, 1500)).toBe(false);
  });
});
