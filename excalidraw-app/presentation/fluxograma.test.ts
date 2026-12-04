import { newElement, newFrameElement } from "@excalidraw/element";

import type {
  ExcalidrawElement,
  ExcalidrawFrameElement,
} from "@excalidraw/element/types";

import {
  aplicarFocoDoPasso,
  caixaCameraDoPasso,
  cameraParaPassoFluxograma,
  detectarModoFluxograma,
  elementosAtePasso,
  expandirFluxograma,
  moldurasVirtuaisDoMural,
  passoAtualNoMural,
  ZOOM_MAXIMO_FLUXOGRAMA,
} from "./fluxograma";

const peca = (
  nome: string,
  passo: number,
  x: number,
  y: number,
  w = 200,
  h = 100,
  extra: Record<string, any> = {},
): ExcalidrawElement =>
  newElement({
    type: "rectangle",
    x,
    y,
    width: w,
    height: h,
    customData: { name: nome, passo, ...extra },
  }) as ExcalidrawElement;

const raiz = (passos: any[] = []): ExcalidrawFrameElement =>
  newFrameElement({
    x: 0,
    y: 0,
    width: 4000,
    height: 3000,
    name: "01 - Aula",
    customData: { lousa: { modo: "fluxograma", passos } },
  }) as ExcalidrawFrameElement;

const naRaiz = (
  frame: ExcalidrawFrameElement,
  ...els: ExcalidrawElement[]
): ExcalidrawElement[] => els.map((e) => ({ ...e, frameId: frame.id }));

describe("fluxograma contínuo", () => {
  it("detecta o modo fluxograma pela moldura-raiz", () => {
    const f = raiz();
    expect(detectarModoFluxograma([f])).toBe(true);
    const classica = newFrameElement({
      x: 0,
      y: 0,
      width: 1600,
      height: 900,
    }) as ExcalidrawFrameElement;
    expect(detectarModoFluxograma([classica])).toBe(false);
    expect(detectarModoFluxograma([])).toBe(false);
  });

  it("elementosAtePasso oculta o futuro e escurece o passado a 16% com destaque", () => {
    const a = peca("a", 0, 0, 0);
    const b = peca("b", 1, 300, 0);
    const c = peca("c", 2, 600, 0);

    const com = elementosAtePasso([a, b, c], 1, true);
    expect(com.elementos.map((e) => e.customData?.name)).toEqual(["a", "b"]);
    expect(com.elementos[0].opacity).toBe(16);
    expect(com.elementos[1].opacity).toBe(100);
    expect([...com.novos]).toEqual([b.id]);

    const sem = elementosAtePasso([a, b, c], 1, false);
    expect(sem.elementos.every((e) => e.opacity === 100)).toBe(true);
    expect(elementosAtePasso([a, b, c], 0, true).elementos).toHaveLength(1);
  });

  it("peça sem passo entra no passo 0", () => {
    const sem = newElement({
      type: "rectangle",
      x: 0,
      y: 0,
    }) as ExcalidrawElement;
    expect(elementosAtePasso([sem], 0, true).elementos).toHaveLength(1);
  });

  it("câmera automática enquadra as peças do passo com margem e limita o zoom", () => {
    const a = peca("a", 0, 0, 0);
    const pequena = peca("p", 1, 5000, 4000, 100, 50);
    const els = [a, pequena];

    const cam = cameraParaPassoFluxograma(els, 1, undefined, 1600, 900);
    expect(cam.zoom).toBeLessThanOrEqual(ZOOM_MAXIMO_FLUXOGRAMA);
    // a peça do passo fica no centro da tela
    const centroX = 1600 / (2 * cam.zoom) - cam.scrollX;
    const centroY = 900 / (2 * cam.zoom) - cam.scrollY;
    expect(centroX).toBeCloseTo(5050, 5);
    expect(centroY).toBeCloseTo(4025, 5);

    // um passo grande não é limitado pelo teto: enquadra tudo
    const larga = peca("l", 2, 0, 0, 8000, 3000);
    const camLarga = cameraParaPassoFluxograma(
      [larga],
      2,
      undefined,
      1600,
      900,
    );
    expect(camLarga.zoom).toBeLessThan(0.3);
  });

  it("câmera explícita do passo vence a automática", () => {
    const a = peca("a", 0, 0, 0);
    const b = peca("b", 0, 3000, 3000);
    const cam = cameraParaPassoFluxograma(
      [a, b],
      0,
      { camera: { x: 100, y: 200, width: 800, height: 450 } },
      1600,
      900,
      1,
    );
    expect(cam.zoom).toBeCloseTo(ZOOM_MAXIMO_FLUXOGRAMA, 5); // 2 > teto 1.15
    const sem = cameraParaPassoFluxograma(
      [a, b],
      0,
      { camera: { peca: "a", padding: 0 } },
      1600,
      900,
      1,
    );
    expect(sem.zoom).toBeCloseTo(ZOOM_MAXIMO_FLUXOGRAMA, 5);
  });

  it("expandirFluxograma cria uma moldura virtual por passo com as peças reveladas", () => {
    const f = raiz([
      { nome: "Capa", secao: "Início", icone: "▶" },
      { nome: "Um", secao: "Aula", icone: "1" },
      { nome: "Dois", secao: "Aula" },
    ]);
    const a = peca("a", 0, 0, 0);
    const b = peca("b", 1, 300, 0);
    const c = peca("c", 2, 600, 0, 200, 100, { cliqueExpande: true });
    const { elements, frames, fluxo } = expandirFluxograma(
      [f, ...naRaiz(f, a, b, c)],
      [f],
    );
    expect(fluxo).toBe(true);
    expect(frames).toHaveLength(3);
    expect(frames.map((fr) => fr.name)).toEqual([
      "01 - Início > Capa",
      "02 - Aula > Um",
      "03 - Aula > Dois",
    ]);
    const doFrame = (i: number) =>
      elements.filter((e) => e.type !== "frame" && e.frameId === frames[i].id);
    expect(doFrame(0).map((e) => e.customData?.name)).toEqual(["a"]);
    expect(doFrame(2).map((e) => e.customData?.name)).toEqual(["a", "b", "c"]);
    // as peças continuam sendo as mesmas (mesmo id) entre os passos
    expect(doFrame(1)[0].id).toBe(a.id);
    // o raiz some e os frames virtuais não repetem ids entre si
    expect(new Set(frames.map((fr) => fr.id)).size).toBe(3);
    expect(elements.some((e) => e.id === f.id)).toBe(false);
  });

  it("nó com cliqueExpande aponta (irPara) para o próximo passo", () => {
    const f = raiz([{ nome: "Um" }, { nome: "Dois" }]);
    const a = peca("a", 0, 0, 0, 200, 100, { cliqueExpande: true });
    const b = peca("b", 1, 300, 0);
    const { elements, frames } = expandirFluxograma(
      [f, ...naRaiz(f, a, b)],
      [f],
    );
    const aNoPasso0 = elements.find(
      (e) => e.customData?.name === "a" && e.frameId === frames[0].id,
    );
    const aNoPasso1 = elements.find(
      (e) => e.customData?.name === "a" && e.frameId === frames[1].id,
    );
    expect(aNoPasso0?.customData?.irPara).toBe(frames[1].id);
    expect(aNoPasso1?.customData?.irPara).toBeUndefined(); // último passo
  });

  it("aulas clássicas passam sem alteração", () => {
    const classica = newFrameElement({
      x: 0,
      y: 0,
      width: 1600,
      height: 900,
    }) as ExcalidrawFrameElement;
    const els = [classica];
    const r = expandirFluxograma(els, [classica]);
    expect(r.fluxo).toBe(false);
    expect(r.elements).toBe(els);
  });

  it("aplicarFocoDoPasso e caixaCameraDoPasso usam o passo da moldura virtual", () => {
    const f = raiz([{ nome: "Um" }, { nome: "Dois" }]);
    const a = peca("a", 0, 0, 0);
    const b = peca("b", 1, 300, 0);
    const { elements, frames } = expandirFluxograma(
      [f, ...naRaiz(f, a, b)],
      [f],
    );
    const doFrame = elements.filter(
      (e) => e.type !== "frame" && e.frameId === frames[1].id,
    );
    const com = aplicarFocoDoPasso(frames[1], doFrame, true);
    expect(com.map((e) => e.opacity)).toEqual([16, 100]);
    const sem = aplicarFocoDoPasso(frames[1], doFrame, false);
    expect(sem.map((e) => e.opacity)).toEqual([100, 100]);

    const caixa = caixaCameraDoPasso(frames[1], doFrame);
    expect(caixa.minX).toBe(300 - 120);
    expect(caixa.width).toBe(200 + 240);
  });

  it("o editor lista um passo virtual por passo do mural, sem copiar peças", () => {
    const f = raiz([
      { nome: "A", secao: "S1" },
      { nome: "B", secao: "S1" },
      { nome: "C", secao: "S2" },
    ]);
    const els = naRaiz(f, peca("a", 0, 0, 0), peca("c", 2, 0, 500));
    const { virtuais, conteudo } = moldurasVirtuaisDoMural(f, [f, ...els]);
    expect(virtuais.map((v) => v.name)).toEqual([
      "01 - S1 > A",
      "02 - S1 > B",
      "03 - S2 > C",
    ]);
    expect(conteudo).toHaveLength(2);
  });

  it("passo atual do mural: peça selecionada, senão a mais perto do centro", () => {
    const f = raiz();
    const [a, b, c] = naRaiz(
      f,
      peca("a", 0, 0, 0),
      peca("b", 1, 1000, 0),
      peca("c", 2, 2000, 0),
    );
    expect(passoAtualNoMural([a, b, c], { [c.id]: true })).toBe(2);
    expect(passoAtualNoMural([a, b, c], {}, { x: 1100, y: 50 })).toBe(1);
    expect(passoAtualNoMural([], {}, { x: 0, y: 0 })).toBe(0);
  });
});
