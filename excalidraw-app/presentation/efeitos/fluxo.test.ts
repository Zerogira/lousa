import { newElement, newLinearElement } from "@excalidraw/element";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import {
  criarEfeitoFluxo,
  geometriaDoPulso,
  ordenarCadeia,
  resolverFluxoConfig,
} from "./fluxo";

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
      translate: () => {},
      rotate: () => {},
      scale: () => {},
      moveTo: () => {},
      lineTo: () => {},
      bezierCurveTo: () => {},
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

  it("o pulso de chegada usa a caixa, o ângulo e a cor do próprio card", () => {
    const card = {
      ...newElement({
        type: "rectangle",
        x: 100,
        y: 50,
        width: 200,
        height: 80,
        angle: 0.3 as any,
        strokeColor: "#1971c2",
        strokeWidth: 2,
        roundness: { type: 3 },
      }),
      id: "card",
    } as ExcalidrawElement;
    const camera = { scrollX: 10, scrollY: -20, zoom: 2 };
    const g = geometriaDoPulso(card, camera);
    // centro do card na tela: ((x + scrollX) * zoom + w*zoom/2, ...)
    expect(g.centroX).toBe((100 + 10) * 2 + 200);
    expect(g.centroY).toBe((50 - 20) * 2 + 80);
    expect(g.largura).toBe(200);
    expect(g.altura).toBe(80);
    expect(g.angulo).toBe(0.3);
    expect(g.zoom).toBe(2);
    expect(g.cor).toBe("#1971c2");

    // desenha o contorno à mão do card (curvas), na cor dele, sem roundRect
    const chamadas: string[] = [];
    const estilos: string[] = [];
    const registra =
      (nome: string) =>
      (..._args: unknown[]) => {
        chamadas.push(nome);
      };
    const ctx = new Proxy(
      { globalAlpha: 1, fillStyle: "", lineWidth: 1, shadowBlur: 0 } as any,
      {
        get: (alvo, prop: string) =>
          prop in alvo ? alvo[prop] : registra(prop),
        set: (alvo, prop: string, valor) => {
          if (prop === "strokeStyle") {
            estilos.push(valor);
          }
          alvo[prop] = valor;
          return true;
        },
      },
    ) as CanvasRenderingContext2D;
    const seta = makeArrow("s", 0, 90, 100, "orig", "card", {
      cor: "#ff0000",
      velocidade: 1000,
      modo: "laco",
    });
    const efeito = criarEfeitoFluxo([card, seta])!;
    efeito.render(ctx, { scrollX: 0, scrollY: 0, zoom: 1 }, 0);
    efeito.render(ctx, { scrollX: 0, scrollY: 0, zoom: 1 }, 150);
    expect(chamadas).toContain("bezierCurveTo");
    expect(chamadas).not.toContain("roundRect");
    expect(estilos).toContain("#1971c2");
    expect(estilos).not.toContain("#ff0000");
  });
});
