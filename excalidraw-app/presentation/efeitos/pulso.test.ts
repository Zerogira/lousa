import { newElement } from "@excalidraw/element";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { criarEfeitoPulso } from "./pulso";

describe("efeitos/pulso", () => {
  it("retorna null quando nenhuma peça tem anim.pulso", () => {
    const el = newElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 60,
    }) as ExcalidrawElement;
    expect(criarEfeitoPulso([el])).toBeNull();
  });

  it("ignora peças escurecidas e renderiza aura contínua nas peças com anim.pulso", () => {
    const dimmed = newElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 60,
      opacity: 15,
      customData: { anim: { pulso: true } },
    }) as ExcalidrawElement;
    expect(criarEfeitoPulso([dimmed])).toBeNull();

    const active = newElement({
      type: "rectangle",
      x: 20,
      y: 30,
      width: 120,
      height: 80,
      opacity: 100,
      customData: { anim: { pulso: { cor: "#69db7c", velocidade: 1 } } },
    }) as ExcalidrawElement;

    const efeito = criarEfeitoPulso([active]);
    expect(efeito).not.toBeNull();
    expect(efeito!.continuous).toBe(true);

    const ctx = {
      save: () => {},
      restore: () => {},
      beginPath: () => {},
      rect: () => {},
      roundRect: () => {},
      stroke: () => {},
      globalAlpha: 1,
      strokeStyle: "",
      lineWidth: 1,
    } as unknown as CanvasRenderingContext2D;

    expect(efeito!.render(ctx, { scrollX: 0, scrollY: 0, zoom: 1 }, 0)).toBe(
      true,
    );
  });
});
