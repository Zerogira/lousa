import {
  CORES_CANETA,
  criarEfeitoCaneta,
  filtrarLasersExpirados,
  LASER_TTL_MS,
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
});
