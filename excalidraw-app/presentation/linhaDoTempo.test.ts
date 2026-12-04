import { newElement, newLinearElement } from "@excalidraw/element";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import {
  aplicarFocoNoPasso,
  calcularCaixaCameraPasso,
  criarLinhaDoTempo,
  estadoNoInstante,
  ordenarEmCascataPorSetas,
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

const makeArrow = (
  name: string,
  de: ExcalidrawElement | null,
  para: ExcalidrawElement | null,
  y = 50,
): ExcalidrawElement =>
  ({
    ...newLinearElement({
      type: "arrow",
      x: 200,
      y,
      points: [
        [0, 0],
        [100, 0],
      ] as any,
      customData: { name },
    }),
    startBinding: de ? { elementId: de.id, focus: 0, gap: 14 } : null,
    endBinding: para ? { elementId: para.id, focus: 0, gap: 14 } : null,
  } as ExcalidrawElement);

const mapa = (...els: ExcalidrawElement[]) =>
  new Map<string, ExcalidrawElement>(
    els.map((el) => [`${el.type}-${el.customData?.name}`, el]),
  );

const inicioFim = (tl: ReturnType<typeof criarLinhaDoTempo>, chave: string) => {
  const g = tl.groups.find((gr) => gr.chave === chave)!;
  const atraso = Math.min(...g.items.map((i) => i.atraso));
  return { inicio: g.startMs + atraso, fim: g.endMs };
};

describe("cascata pelas setas", () => {
  const opts = {
    entradaPadrao: "surgir" as const,
    intervalo: 100,
    duracao: 400,
    reducedMotion: false,
  };

  it("cadeia longa (7 saltos) termina dentro do teto e mantém a ordem topológica", () => {
    const nos = Array.from({ length: 5 }, (_, i) =>
      makeRect(`n${i}`, `n${i}-box`, i * 400, 0),
    );
    const setas = nos.slice(1).map((n, i) => makeArrow(`s${i}`, nos[i], n));
    const tl = criarLinhaDoTempo(new Map(), mapa(...nos, ...setas), opts);
    const ordem = [
      "card:n0",
      "card:s0",
      "card:n1",
      "card:s1",
      "card:n2",
      "card:s2",
      "card:n3",
      "card:s3",
      "card:n4",
    ];
    expect(tl.groups.map((g) => g.chave)).toEqual(ordem);
    expect(tl.totalAutoDurationMs).toBeLessThanOrEqual(1600 + 1);
    for (let i = 1; i < ordem.length; i++) {
      expect(inicioFim(tl, ordem[i]).inicio).toBeGreaterThanOrEqual(
        inicioFim(tl, ordem[i - 1]).fim,
      );
    }
    // velocidade lenta (2x) dobra o teto
    const lenta = criarLinhaDoTempo(new Map(), mapa(...nos, ...setas), {
      ...opts,
      velocidade: 2,
    });
    expect(lenta.totalAutoDurationMs).toBeLessThanOrEqual(3200 + 1);
  });

  it("cadeia curta não é comprimida", () => {
    const a = makeRect("a", "a-box", 0, 0);
    const b = makeRect("b", "b-box", 400, 0);
    const ab = makeArrow("ab", a, b);
    const tl = criarLinhaDoTempo(new Map(), mapa(a, ab, b), opts);
    expect(tl.totalAutoDurationMs).toBe(1200);
  });

  it("cadeia A → B → C: cada seta só traça depois do nó e o nó só entra quando a seta chega", () => {
    const a = makeRect("a", "a-box", 0, 0);
    const b = makeRect("b", "b-box", 400, 0);
    const c = makeRect("c", "c-box", 800, 0);
    const ab = makeArrow("ab", a, b);
    const bc = makeArrow("bc", b, c);
    // ordem do arquivo propositalmente embaralhada
    const tl = criarLinhaDoTempo(new Map(), mapa(c, bc, ab, b, a), opts);

    expect(tl.groups.map((g) => g.chave)).toEqual([
      "card:a",
      "card:ab",
      "card:b",
      "card:bc",
      "card:c",
    ]);
    const t = (k: string) => inicioFim(tl, k);
    expect(t("card:a").inicio).toBe(0);
    expect(t("card:ab").inicio).toBeGreaterThanOrEqual(t("card:a").fim);
    expect(t("card:b").inicio).toBeGreaterThanOrEqual(t("card:ab").fim);
    expect(t("card:bc").inicio).toBeGreaterThanOrEqual(t("card:b").fim);
    expect(t("card:c").inicio).toBeGreaterThanOrEqual(t("card:bc").fim);
    expect(tl.totalAutoDurationMs).toBe(t("card:c").fim);
  });

  it("leque A → {B, C, D}: setas escalonadas e cada filho entra quando sua seta chega", () => {
    const a = makeRect("a", "a-box", 0, 0);
    const filhos = ["b", "c", "d"].map((n, i) =>
      makeRect(n, `${n}-box`, 400, i * 200),
    );
    const setas = filhos.map((f, i) =>
      makeArrow(`a-${f.customData?.name}`, a, f, i * 200),
    );
    const tl = criarLinhaDoTempo(new Map(), mapa(a, ...setas, ...filhos), opts);
    const inicios = ["a-b-box", "a-c-box", "a-d-box"].map(
      (n) => inicioFim(tl, `card:${n.replace("-box", "")}`).inicio,
    );
    // setas saem escalonadas pelo intervalo (100 ms neste teste)
    expect(inicios[1] - inicios[0]).toBeGreaterThanOrEqual(100);
    expect(inicios[2] - inicios[1]).toBeGreaterThanOrEqual(100);
    for (const n of ["b", "c", "d"]) {
      expect(inicioFim(tl, `card:${n}`).inicio).toBeGreaterThanOrEqual(
        inicioFim(tl, `card:a-${n}`).fim,
      );
    }
  });

  it("seta que parte de um nó já visível é traçada primeiro e o destino espera por ela", () => {
    const antigo = makeRect("a-old", "a-box", 0, 0);
    const novoB = makeRect("b", "b-box", 400, 0);
    const seta = makeArrow("ab", antigo, novoB);
    // o nó A já estava no passo anterior (mesma chave), com o mesmo id
    const oldMap = mapa(antigo);
    const tl = criarLinhaDoTempo(oldMap, mapa(antigo, novoB, seta), opts);
    expect(tl.groups.map((g) => g.chave)).toEqual(["card:ab", "card:b"]);
    expect(inicioFim(tl, "card:ab").inicio).toBe(tl.moveDurationMs);
    expect(inicioFim(tl, "card:b").inicio).toBeGreaterThanOrEqual(
      inicioFim(tl, "card:ab").fim,
    );
  });

  it("ciclo A → B → A não trava e termina em tempo finito", () => {
    const a = makeRect("a", "a-box", 0, 0);
    const b = makeRect("b", "b-box", 400, 0);
    const ab = makeArrow("ab", a, b);
    const ba = makeArrow("ba", b, a, 80);
    const casc = ordenarEmCascataPorSetas(mapa(a, b, ab, ba), new Map());
    expect(casc.ordem).toHaveLength(4);
    expect(new Set(casc.ordem).size).toBe(4);
    const tl = criarLinhaDoTempo(new Map(), mapa(a, b, ab, ba), opts);
    expect(Number.isFinite(tl.totalAutoDurationMs)).toBe(true);
    expect(tl.totalAutoDurationMs).toBeLessThan(10_000);
    // A é a primeira (peça mais antiga do ciclo) e B espera a seta A → B
    expect(inicioFim(tl, "card:a").inicio).toBe(0);
    expect(inicioFim(tl, "card:b").inicio).toBeGreaterThanOrEqual(
      inicioFim(tl, "card:ab").fim,
    );
  });

  it("anim.ordem explícita tem prioridade e fica fora da cascata", () => {
    const a = makeRect("a", "a-box", 0, 0, { ordem: 2 });
    const b = makeRect("b", "b-box", 400, 0, { ordem: 1 });
    const ab = makeArrow("ab", a, b);
    const casc = ordenarEmCascataPorSetas(mapa(a, b, ab), new Map());
    expect(casc.ordem).toEqual(["card:ab"]);
    const tl = criarLinhaDoTempo(new Map(), mapa(a, b, ab), opts);
    expect(tl.groups.slice(0, 2).map((g) => g.ordem)).toEqual([1, 2]);
  });

  it("rótulo da seta entra junto com a seta", () => {
    const a = makeRect("a", "a-box", 0, 0);
    const b = makeRect("b", "b-box", 400, 0);
    const ab = makeArrow("ab", a, b);
    const rot = makeRect("rot", "ab-rot", 250, 20);
    const tl = criarLinhaDoTempo(new Map(), mapa(a, ab, rot, b), opts);
    const grupoSeta = tl.groups.find((g) => g.chave === "card:ab")!;
    expect(
      grupoSeta.items.map((i) => i.element.customData?.name).sort(),
    ).toEqual(["ab", "ab-rot"]);
  });
});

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
