import { newElement } from "@excalidraw/element";

import {
  criarNovaSecao,
  criarNovoPasso,
  FRAME_GAP,
  FRAME_HEIGHT,
  getOrderedFrames,
} from "./novoBloco";
import { buildSections } from "./sections";

describe("novoBloco", () => {
  it("cria 3 seções com 2 passos cada preservando customData.name e espaçamento", () => {
    let elements = [] as ReturnType<typeof criarNovaSecao>["elements"];

    // Seção 1 + Passo 2
    const s1 = criarNovaSecao(elements);
    elements = s1.elements;
    expect(s1.newFrame.name).toBe("Nova seção > Passo 1");
    expect(s1.newFrame.y).toBe(0);

    // Adiciona uma peça na moldura 1 e duplica como Passo 2
    const box = newElement({
      type: "rectangle",
      x: 100,
      y: 300,
      width: 200,
      height: 100,
      frameId: s1.newFrame.id,
      customData: { name: "caixa-teste" },
    });
    elements = [...elements, box];

    const s1p2 = criarNovoPasso(elements, { [s1.newFrame.id]: true });
    elements = s1p2.elements;
    expect(s1p2.newFrame.name).toBe("Nova seção > Passo 2");
    expect(s1p2.newFrame.y).toBe(FRAME_HEIGHT + FRAME_GAP);

    const copiedBox = elements.find(
      (el) =>
        el.frameId === s1p2.newFrame.id &&
        el.customData?.name === "caixa-teste",
    );
    expect(copiedBox).toBeDefined();
    expect(copiedBox!.id).not.toBe(box.id);
    expect(copiedBox!.y).toBe(box.y + FRAME_HEIGHT + FRAME_GAP);

    // Seção 2 + Passo 2
    const s2 = criarNovaSecao(elements);
    elements = s2.elements;
    expect(s2.newFrame.customData?.icone).toBe("2");
    const s2p2 = criarNovoPasso(elements);
    elements = s2p2.elements;
    expect(s2p2.newFrame.name).toBe("Nova seção > Passo 2");

    // Seção 3 + Passo 2
    const s3 = criarNovaSecao(elements);
    elements = s3.elements;
    expect(s3.newFrame.customData?.icone).toBe("3");
    const s3p2 = criarNovoPasso(elements);
    elements = s3p2.elements;

    const frames = getOrderedFrames(elements);
    expect(frames).toHaveLength(6);

    const sections = buildSections(frames);
    expect(sections).toHaveLength(3);
    expect(sections.map((g) => g.passos.length)).toEqual([2, 2, 2]);
    expect(sections.map((g) => g.icone)).toEqual(["1", "2", "3"]);
  });

  it("criarNovoPasso em quadro vazio cria a primeira seção", () => {
    const res = criarNovoPasso([]);
    expect(res.newFrame.name).toBe("Nova seção > Passo 1");
    expect(res.elements.some((e) => e.customData?.name === "sec-icone")).toBe(
      true,
    );
  });
});
