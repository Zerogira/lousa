import { newElement, newLinearElement } from "@excalidraw/element";

import {
  alternarFluxoNasSetas,
  criarNovaSecao,
  criarNovoPasso,
  criarNovoPassoComFoco,
  criarSlideFinal,
  criarTelaInicial,
  FRAME_GAP,
  FRAME_HEIGHT,
  getOrderedFrames,
  proximaCelulaLivre,
  reordenarMoldura,
  STEP_X,
  STEP_Y,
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
    const icon = res.elements.find((e) => e.customData?.name === "sec-icone");
    const title = res.elements.find((e) => e.customData?.name === "sec-titulo");
    const lines = res.elements.filter((e) =>
      String(e.customData?.name ?? "").startsWith("sec-linha-"),
    );
    expect(icon?.type).toBe("rectangle");
    expect((title as any)?.text).toBe("NOVA SEÇÃO");
    expect(lines).toHaveLength(9);
    expect(lines[0].opacity).toBe(100);
    expect(lines[8].opacity).toBeLessThan(15);
  });

  it("alternarFluxoNasSetas liga e desliga customData.fluxo nas setas selecionadas", () => {
    const arrow = newLinearElement({
      type: "arrow",
      x: 0,
      y: 0,
      points: [
        [0, 0],
        [100, 0],
      ] as any,
    });
    const on = alternarFluxoNasSetas([arrow], { [arrow.id]: true });
    expect(on.changed).toBe(1);
    expect(on.enabled).toBe(true);
    expect(on.elements[0].customData?.fluxo).toBe(true);

    const off = alternarFluxoNasSetas(on.elements, { [arrow.id]: true });
    expect(off.changed).toBe(1);
    expect(off.enabled).toBe(false);
    expect(off.elements[0].customData?.fluxo).toBeUndefined();
  });

  it("criarNovoPassoComFoco marca peças selecionadas (e cartão inteiro) com foco", () => {
    const s1 = criarNovaSecao([]);
    const iaBox = newElement({
      type: "rectangle",
      x: 100,
      y: 200,
      width: 200,
      height: 100,
      frameId: s1.newFrame.id,
      customData: { name: "ia-box" },
    });
    const iaTitle = newElement({
      type: "rectangle",
      x: 110,
      y: 210,
      width: 100,
      height: 30,
      frameId: s1.newFrame.id,
      customData: { name: "ia-t" },
    });
    const outro = newElement({
      type: "rectangle",
      x: 400,
      y: 200,
      width: 200,
      height: 100,
      frameId: s1.newFrame.id,
      customData: { name: "pend-box" },
    });

    const res = criarNovoPassoComFoco([...s1.elements, iaBox, iaTitle, outro], {
      [iaBox.id]: true,
    });
    expect(res.newFrame.customData?.foco).toBe(true);
    const novos = res.elements.filter((e) => e.frameId === res.newFrame.id);
    const novoIaBox = novos.find((e) => e.customData?.name === "ia-box");
    const novoIaT = novos.find((e) => e.customData?.name === "ia-t");
    const novoOutro = novos.find((e) => e.customData?.name === "pend-box");
    expect(novoIaBox?.customData?.foco).toBe(true);
    expect(novoIaT?.customData?.foco).toBe(true);
    expect(novoOutro?.customData?.foco).toBeUndefined();
  });

  it("criarTelaInicial e criarSlideFinal inserem capa antes e encerramento depois", () => {
    const s1 = criarNovaSecao([]);
    const comCapa = criarTelaInicial(s1.elements, "Minha Aula", "Resumo");
    const comFim = criarSlideFinal(comCapa.elements, "Obrigado!");
    const ordered = getOrderedFrames(comFim.elements);
    expect(ordered).toHaveLength(3);
    expect(ordered[0].name).toBe("Início > Capa");
    expect(ordered[2].name).toBe("Encerramento > Fim");
  });

  it("cria seções nas 4 direções sem colisão e reordena sem mover x/y", () => {
    const s1 = criarNovaSecao([], { titulo: "Centro" });
    const sDir = criarNovaSecao(s1.elements, {
      origemFrameId: s1.newFrame.id,
      direcao: "direita",
      titulo: "Dir",
    });
    expect(sDir.newFrame.x).toBe(STEP_X);
    expect(sDir.newFrame.y).toBe(0);

    // Pedindo outra para a direita a partir de s1, pula a ocupada por sDir -> 2*STEP_X
    const livre = proximaCelulaLivre(
      getOrderedFrames(sDir.elements),
      s1.newFrame,
      "direita",
    );
    expect(livre.x).toBe(STEP_X * 2);

    const sBaixo = criarNovaSecao(sDir.elements, {
      origemFrameId: sDir.newFrame.id,
      direcao: "baixo",
      titulo: "Baixo",
    });
    expect(sBaixo.newFrame.x).toBe(STEP_X);
    expect(sBaixo.newFrame.y).toBe(STEP_Y);

    const sCima = criarNovaSecao(sBaixo.elements, {
      origemFrameId: s1.newFrame.id,
      direcao: "cima",
      titulo: "Cima",
    });
    expect(sCima.newFrame.y).toBe(-STEP_Y);
    expect(getOrderedFrames(sCima.elements).map((f) => f.id)).toEqual([
      s1.newFrame.id,
      sDir.newFrame.id,
      sBaixo.newFrame.id,
      sCima.newFrame.id,
    ]);

    // Reordenar sCima para antes (-1) troca apenas customData.ordem, mantendo y = -STEP_Y
    const reordenado = reordenarMoldura(sCima.elements, sCima.newFrame.id, -1);
    const framesReord = getOrderedFrames(reordenado);
    expect(framesReord[2].id).toBe(sCima.newFrame.id);
    expect(framesReord[2].y).toBe(-STEP_Y);
  });
});
