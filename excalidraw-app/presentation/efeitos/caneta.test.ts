import {
  CORES_CANETA,
  caixaDoTexto,
  criarEfeitoCaneta,
  filtrarLasersExpirados,
  LASER_TTL_MS,
  retanguloDoRisco,
  riscoAcertouPonto,
} from "./caneta";

import type { RiscoCaneta } from "./caneta";

const makeStroke = (
  id: string,
  estilo: RiscoCaneta["estilo"],
  createdAt: number,
  pontos = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
  ],
): RiscoCaneta => ({
  id,
  pontos,
  cor: CORES_CANETA[0].hex,
  estilo,
  createdAt,
});

describe("efeitos/caneta", () => {
  it("expira apenas riscos laser após 1500 ms e preserva giz", () => {
    const giz = makeStroke("s1", "giz", 100);
    const laser = makeStroke("s2", "laser", 100);

    expect(filtrarLasersExpirados([giz, laser], 1000)).toHaveLength(2);
    const after = filtrarLasersExpirados([giz, laser], 100 + LASER_TTL_MS);
    expect(after).toHaveLength(1);
    expect(after[0].id).toBe("s1");
  });

  it("detecta colisão da borracha com riscoAcertouPonto", () => {
    const risco = makeStroke("s1", "giz", 0, [
      { x: 10, y: 20 },
      { x: 110, y: 20 },
    ]);
    expect(riscoAcertouPonto(risco, 60, 25, 12)).toBe(true);
    expect(riscoAcertouPonto(risco, 60, 60, 12)).toBe(false);
  });

  it("renderiza traços na CamadaEfeitos e retorna false quando vazio", () => {
    let items: RiscoCaneta[] = [makeStroke("s1", "giz", 0)];
    const efeito = criarEfeitoCaneta(() =>
      items.map((risco) => ({ risco, offsetX: 0, offsetY: 0 })),
    );

    const ctx = {
      save: () => {},
      restore: () => {},
      beginPath: () => {},
      moveTo: () => {},
      quadraticCurveTo: () => {},
      closePath: () => {},
      fill: () => {},
      arc: () => {},
      globalAlpha: 1,
      fillStyle: "",
      shadowColor: "",
      shadowBlur: 0,
      globalCompositeOperation: "source-over",
    } as unknown as CanvasRenderingContext2D;

    const camera = { scrollX: 0, scrollY: 0, zoom: 1 };
    expect(efeito.render(ctx, camera, 100)).toBe(true);

    items = [];
    expect(efeito.render(ctx, camera, 200)).toBe(false);
  });

  it("retângulo ao vivo: normaliza os cantos e a borracha acerta só a borda", () => {
    const risco: RiscoCaneta = {
      ...makeStroke("r1", "giz", 0, [
        { x: 200, y: 150 },
        { x: 100, y: 50 },
      ]),
      forma: "retangulo",
    };
    expect(retanguloDoRisco(risco)).toEqual({ x: 100, y: 50, w: 100, h: 100 });
    expect(riscoAcertouPonto(risco, 150, 50, 10)).toBe(true); // borda de cima
    expect(riscoAcertouPonto(risco, 200, 100, 10)).toBe(true); // borda direita
    expect(riscoAcertouPonto(risco, 150, 100, 10)).toBe(false); // dentro, longe da borda
  });

  it("texto ao vivo: a borracha acerta dentro da caixa do texto", () => {
    const risco: RiscoCaneta = {
      ...makeStroke("t1", "giz", 0, [{ x: 50, y: 50 }]),
      forma: "texto",
      texto: "olá mundo",
    };
    const caixa = caixaDoTexto(risco)!;
    expect(caixa.w).toBeGreaterThan(100);
    expect(riscoAcertouPonto(risco, 60, 60, 5)).toBe(true);
    expect(riscoAcertouPonto(risco, 60, 400, 5)).toBe(false);
  });

  it("desenha retângulo e texto na camada de efeitos", () => {
    const itens: RiscoCaneta[] = [
      {
        ...makeStroke("r1", "giz", 0, [
          { x: 0, y: 0 },
          { x: 100, y: 60 },
        ]),
        forma: "retangulo",
      },
      {
        ...makeStroke("t1", "giz", 0, [{ x: 10, y: 10 }]),
        forma: "texto",
        texto: "oi",
      },
    ];
    const efeito = criarEfeitoCaneta(() =>
      itens.map((risco) => ({ risco, offsetX: 0, offsetY: 0 })),
    );
    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      strokeRect: vi.fn(),
      fillText: vi.fn(),
    } as any;
    const desenhou = efeito.render(ctx, { scrollX: 0, scrollY: 0, zoom: 1 }, 0);
    expect(desenhou).toBe(true);
    expect(ctx.strokeRect).toHaveBeenCalledTimes(1);
    expect(ctx.fillText).toHaveBeenCalledWith("oi", 10, 10);
  });
});
