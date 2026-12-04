import { newElement } from "@excalidraw/element";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { criarEfeitoPulso } from "./pulso";

const criarCtx = () => {
  const chamadas = { rect: 0, roundRect: 0, ellipse: 0, rotate: 0 };
  const ctx = {
    save: () => {},
    restore: () => {},
    beginPath: () => {},
    translate: () => {},
    rotate: () => {
      chamadas.rotate++;
    },
    rect: () => {
      chamadas.rect++;
    },
    roundRect: () => {
      chamadas.roundRect++;
    },
    ellipse: () => {
      chamadas.ellipse++;
    },
    stroke: () => {},
    globalAlpha: 1,
    strokeStyle: "",
    lineWidth: 1,
  } as unknown as CanvasRenderingContext2D;
  return { ctx, chamadas };
};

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

    const { ctx } = criarCtx();

    expect(efeito!.render(ctx, { scrollX: 0, scrollY: 0, zoom: 1 }, 0)).toBe(
      true,
    );
  });

  it("elipse ganha um único halo oval; textos da peça não ganham retângulo", () => {
    const anim = { pulso: true };
    const elipse = newElement({
      type: "ellipse",
      x: 0,
      y: 0,
      width: 300,
      height: 120,
      customData: { name: "tese-box", anim },
    }) as ExcalidrawElement;
    const texto = newElement({
      type: "text",
      x: 40,
      y: 40,
      width: 200,
      height: 30,
      customData: { name: "tese-txt", anim },
    } as any) as ExcalidrawElement;
    const { ctx, chamadas } = criarCtx();
    criarEfeitoPulso([elipse, texto])!.render(
      ctx,
      { scrollX: 0, scrollY: 0, zoom: 1 },
      0,
    );
    expect(chamadas.ellipse).toBe(1);
    expect(chamadas.rect + chamadas.roundRect).toBe(0);
  });

  it("cartão usa roundRect e peça inclinada gira o halo", () => {
    const cartao = newElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 200,
      height: 100,
      angle: 0.3 as any,
      roundness: { type: 3 },
      customData: { name: "c-box", anim: { pulso: true } },
    }) as ExcalidrawElement;
    const { ctx, chamadas } = criarCtx();
    criarEfeitoPulso([cartao])!.render(
      ctx,
      { scrollX: 0, scrollY: 0, zoom: 1 },
      0,
    );
    expect(chamadas.roundRect).toBe(1);
    expect(chamadas.rotate).toBe(1);
  });

  it("texto isolado (peça só de texto) ainda pulsa", () => {
    const texto = newElement({
      type: "text",
      x: 0,
      y: 0,
      width: 100,
      height: 30,
      customData: { name: "so-texto", anim: { pulso: true } },
    } as any) as ExcalidrawElement;
    expect(criarEfeitoPulso([texto])).not.toBeNull();
  });
});
