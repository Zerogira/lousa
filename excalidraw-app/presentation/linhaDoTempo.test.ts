import { newElement, newLinearElement } from "@excalidraw/element";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import {
  aplicarFocoNoPasso,
  calcularCaixaCameraPasso,
  criarLinhaDoTempo,
  estadoNoInstante,
  resolverVelocidade,
  sliceLinearPoints,
} from "./linhaDoTempo";

const makeRect = (
  id: string,
  name: string,
  x: number,
  y: number,
  anim?: Record<string, any>,
): ExcalidrawElement =>
  newElement({
    type: "rectangle",
    x,
    y,
    width: 200,
    height: 100,
    customData: anim ? { name, anim } : { name },
  }) as ExcalidrawElement;

describe("linhaDoTempo", () => {
  it("entra em sequência no modo auto e agrupa peças do mesmo cartão", () => {
    const oldMap = new Map<string, ExcalidrawElement>();
    const newMap = new Map<string, ExcalidrawElement>([
      ["rect-c1-box", makeRect("1", "c1-box", 0, 0)],
      ["text-c1-t", makeRect("2", "c1-t", 20, 20)],
      ["rect-c2-box", makeRect("3", "c2-box", 300, 0)],
    ]);

    const tl = criarLinhaDoTempo(oldMap, newMap, {
      entradaPadrao: "surgir",
      intervalo: 200,
      duracao: 400,
      reducedMotion: false,
    });

    expect(tl.groups).toHaveLength(2);
    expect(tl.groups[0].items).toHaveLength(2); // c1-box e c1-t juntos
    expect(tl.groups[1].startMs).toBe(200);

    // Em t=100ms, só o grupo 1 começou a surgir
    const mid = estadoNoInstante(tl, 100);
    expect(mid.done).toBe(false);
    expect(mid.elements.map((e) => e.customData?.name)).toEqual([
      "c1-box",
      "c1-t",
    ]);
    expect(mid.elements[0].opacity).toBeLessThan(100);

    // No fim, tudo visível com opacidade 100
    const end = estadoNoInstante(tl, tl.totalAutoDurationMs);
    expect(end.done).toBe(true);
    expect(end.elements).toHaveLength(3);
    expect(end.elements.every((e) => e.opacity === 100)).toBe(true);
  });

  it("revela um grupo por clique no modo clique usando anim.ordem", () => {
    const oldMap = new Map<string, ExcalidrawElement>();
    const newMap = new Map<string, ExcalidrawElement>([
      ["c3", makeRect("3", "c3", 600, 0, { ordem: 3 })],
      ["c1", makeRect("1", "c1", 0, 0, { ordem: 1 })],
      ["c2", makeRect("2", "c2", 300, 0, { ordem: 2 })],
    ]);

    const tl = criarLinhaDoTempo(oldMap, newMap, {
      revelar: "clique",
      duracao: 300,
      reducedMotion: false,
    });

    expect(tl.groups.map((g) => g.ordem)).toEqual([1, 2, 3]);

    expect(estadoNoInstante(tl, 0, 0).elements).toHaveLength(0);
    expect(
      estadoNoInstante(tl, 300, 1).elements.map((e) => e.customData?.name),
    ).toEqual(["c1"]);
    expect(
      estadoNoInstante(tl, 300, 2).elements.map((e) => e.customData?.name),
    ).toEqual(["c1", "c2"]);
    expect(
      estadoNoInstante(tl, 300, 3).elements.map((e) => e.customData?.name),
    ).toEqual(["c1", "c2", "c3"]);
  });

  it("respeita resolverVelocidade para lenta, normal e rápida", () => {
    expect(resolverVelocidade("lenta")).toBe(2.5);
    expect(resolverVelocidade("normal")).toBe(1);
    expect(resolverVelocidade("rapida")).toBe(0.6);
    expect(resolverVelocidade(2)).toBe(2);
  });

  it("lenta multiplica as durações da entrada e do intervalo", () => {
    const newMap = new Map<string, ExcalidrawElement>([
      ["rect-c1-box", makeRect("1", "c1-box", 0, 0)],
      ["rect-c2-box", makeRect("2", "c2-box", 300, 0)],
    ]);
    const tempos = (velocidade: number) => {
      const tl = criarLinhaDoTempo(new Map(), newMap, {
        entradaPadrao: "surgir",
        velocidade,
        reducedMotion: false,
      });
      return tl.groups.map((g) => [g.startMs, g.endMs - g.startMs]);
    };
    // normal: entrada de 400 ms, intervalo de 180 ms
    expect(tempos(1)).toEqual([
      [0, 400],
      [180, 400],
    ]);
    // lenta (2,5x): 1000 ms e 450 ms
    expect(tempos(resolverVelocidade("lenta"))).toEqual([
      [0, 1000],
      [450, 1000],
    ]);
  });

  it("corta points proporcionalmente ao progresso em sliceLinearPoints", () => {
    // Caminho com dois segmentos iguais: (0,0) -> (100,0) -> (100,100), total = 200
    const pts: [number, number][] = [
      [0, 0],
      [100, 0],
      [100, 100],
    ];
    expect(sliceLinearPoints(pts, 0)).toEqual([
      [0, 0],
      [0, 0],
    ]);
    expect(sliceLinearPoints(pts, 0.25)).toEqual([
      [0, 0],
      [50, 0],
    ]);
    expect(sliceLinearPoints(pts, 0.75)).toEqual([
      [0, 0],
      [100, 0],
      [100, 50],
    ]);
    expect(sliceLinearPoints(pts, 1)).toEqual(pts);
  });

  it("traça setas novas por padrão e só começa após a peça de origem terminar", () => {
    const src = makeRect("src-1", "pend-box", 0, 0);
    const arrow = {
      ...newLinearElement({
        type: "arrow",
        x: 200,
        y: 50,
        points: [
          [0, 0],
          [100, 0],
        ] as any,
        customData: { name: "a1" },
      }),
      startBinding: { elementId: src.id, focus: 0, gap: 14 },
      endBinding: null,
    } as ExcalidrawElement;

    const tl = criarLinhaDoTempo(
      new Map(),
      new Map<string, ExcalidrawElement>([
        ["pend-box", src],
        ["a1", arrow],
      ]),
      {
        entradaPadrao: "giz",
        intervalo: 100,
        duracao: 400,
        reducedMotion: false,
      },
    );

    expect(tl.groups[1].items[0].entrada).toBe("tracar");

    // Em t=300ms, pend-box (0..400ms) ainda está entrando, então a1 ainda não começou
    const beforeOriginDone = estadoNoInstante(tl, 300);
    expect(
      beforeOriginDone.elements.find((e) => e.customData?.name === "a1"),
    ).toBeUndefined();

    // Em t=600ms (metade da seta, 400..800ms), a1 está traçada pela metade
    const midArrow = estadoNoInstante(tl, 600);
    const partial = midArrow.elements.find(
      (e) => e.customData?.name === "a1",
    ) as any;
    expect(partial).toBeDefined();
    expect(partial.points).toEqual([
      [0, 0],
      [50, 0],
    ]);

    // No fim, a1 tem todos os pontos originais
    const end = estadoNoInstante(tl, tl.totalAutoDurationMs);
    expect(end.done).toBe(true);
    const full = end.elements.find((e) => e.customData?.name === "a1") as any;
    expect(full.points).toEqual([
      [0, 0],
      [100, 0],
    ]);
  });

  it("aplicarFocoNoPasso escurece peças sem foco para 15% quando ligado", () => {
    const focado = {
      ...makeRect("1", "ia-box", 0, 0),
      customData: { name: "ia-box", foco: true },
    } as ExcalidrawElement;
    const outro = makeRect("2", "pend-box", 300, 0);

    const comFoco = aplicarFocoNoPasso(
      { customData: { foco: true } },
      [focado, outro],
      true,
    );
    expect(comFoco[0].opacity).toBe(100);
    expect(comFoco[1].opacity).toBe(15);

    const semFoco = aplicarFocoNoPasso(
      { customData: { foco: true } },
      [focado, outro],
      false,
    );
    expect(semFoco[0].opacity).toBe(100);
    expect(semFoco[1].opacity).toBe(100);
  });

  it("calcularCaixaCameraPasso aproxima em região explícita ou nas peças alvo", () => {
    const frame = { width: 1600, height: 900 };
    expect(calcularCaixaCameraPasso(frame, [])).toEqual({
      minX: 0,
      minY: 0,
      width: 1600,
      height: 900,
    });

    const box = makeRect("1", "ia-box", 500, 250);
    expect(
      calcularCaixaCameraPasso(
        {
          width: 1600,
          height: 900,
          customData: { camera: { peca: "ia", padding: 50 } },
        },
        [box],
      ),
    ).toEqual({
      minX: 450,
      minY: 200,
      width: 300,
      height: 200,
    });
  });

  it("no instante 0 as peças novas ainda não aparecem", () => {
    const tl = criarLinhaDoTempo(
      new Map(),
      new Map<string, ExcalidrawElement>([
        ["a", makeRect("1", "a", 0, 0, { ordem: 1, entrada: "fade" })],
        ["b", makeRect("2", "b", 300, 0, { ordem: 2, entrada: "giz" })],
        ["c", makeRect("3", "c", 600, 0)],
      ]),
      { entradaPadrao: "surgir", reducedMotion: false },
    );
    const visiveis = estadoNoInstante(tl, 0).elements.filter(
      (e) => e.opacity > 0,
    );
    expect(visiveis).toHaveLength(0);
  });

  it("com semOrdemPrimeiro, o cabeçalho (peças sem ordem) entra antes", () => {
    const tl = criarLinhaDoTempo(
      new Map(),
      new Map<string, ExcalidrawElement>([
        ["card", makeRect("1", "card", 0, 300, { ordem: 1 })],
        ["sec-num", makeRect("2", "sec-num", 0, 0)],
        ["sec-titulo", makeRect("3", "sec-titulo", 100, 0)],
      ]),
      { entradaPadrao: "surgir", reducedMotion: false, semOrdemPrimeiro: true },
    );
    expect(tl.groups).toHaveLength(2);
    expect(tl.groups[0].items.map((i) => i.key).sort()).toEqual([
      "sec-num",
      "sec-titulo",
    ]);
    expect(tl.groups[1].items.map((i) => i.key)).toEqual(["card"]);
  });
});
