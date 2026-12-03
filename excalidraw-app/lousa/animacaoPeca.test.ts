import { newElement, newLinearElement } from "@excalidraw/element";

import {
  animacaoDisponivel,
  aplicarAnimacaoNasPecas,
  gravarAnimacaoPeca,
  lerAnimacaoPeca,
  pecasSelecionadas,
} from "./animacaoPeca";

describe("animacaoPeca", () => {
  it("grava crescer e ordem 2 no customData que a apresentação já lê", () => {
    const card = newElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 120,
      height: 80,
    });
    const gravado = gravarAnimacaoPeca(card, { entrada: "crescer", ordem: 2 });
    expect(gravado.customData?.anim).toEqual({ entrada: "crescer", ordem: 2 });
    expect(lerAnimacaoPeca(gravado)).toMatchObject({
      entrada: "crescer",
      ordem: 2,
    });
  });

  it("padrão e ordem 0 somem do customData", () => {
    const card = gravarAnimacaoPeca(
      newElement({
        type: "rectangle",
        x: 0,
        y: 0,
        width: 10,
        height: 10,
      }),
      { entrada: "fade", ordem: 3, foco: true },
    );
    const limpo = gravarAnimacaoPeca(card, {
      entrada: "padrao",
      ordem: 0,
      foco: false,
    });
    expect(limpo.customData?.anim).toBeUndefined();
    expect(limpo.customData?.foco).toBeUndefined();
    expect(lerAnimacaoPeca(limpo).entrada).toBe("padrao");
  });

  it("fluxo só em seta, no formato do gerador", () => {
    const seta = newLinearElement({
      type: "arrow",
      x: 0,
      y: 0,
      width: 40,
      height: 0,
      points: [
        [0, 0],
        [40, 0],
      ] as any,
    });
    const gravada = gravarAnimacaoPeca(seta, {
      fluxo: {
        ligado: true,
        cor: "#4dabf7",
        velocidade: 200,
        sentido: "ida-e-volta",
      },
    });
    expect(gravada.customData?.fluxo).toEqual({
      cor: "#4dabf7",
      velocidade: 200,
      sentido: "ida-e-volta",
    });
    expect(lerAnimacaoPeca(gravada).fluxo.ligado).toBe(true);

    const rect = gravarAnimacaoPeca(
      newElement({
        type: "rectangle",
        x: 0,
        y: 0,
        width: 10,
        height: 10,
      }),
      { fluxo: { ligado: true } },
    );
    expect(rect.customData?.fluxo).toBeUndefined();
  });

  it("salvar e reabrir o JSON mantém anim, fluxo e foco", () => {
    const seta = gravarAnimacaoPeca(
      newLinearElement({
        type: "arrow",
        x: 0,
        y: 0,
        width: 10,
        height: 0,
        points: [
          [0, 0],
          [10, 0],
        ] as any,
      }),
      {
        entrada: "giz",
        ordem: 1,
        foco: true,
        fluxo: {
          ligado: true,
          cor: "#69db7c",
          velocidade: 160,
          sentido: "ida",
        },
      },
    );
    const reaberto = JSON.parse(JSON.stringify(seta)) as typeof seta;
    expect(lerAnimacaoPeca(reaberto)).toEqual(lerAnimacaoPeca(seta));
  });

  it("aplica o patch em todas as peças selecionadas", () => {
    const a = newElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 10,
      height: 10,
    });
    const b = newElement({
      type: "rectangle",
      x: 20,
      y: 0,
      width: 10,
      height: 10,
    });
    const next = aplicarAnimacaoNasPecas(
      [a, b],
      { [a.id]: true },
      {
        entrada: "surgir",
        ordem: 1,
      },
    );
    expect(next[0].customData?.anim).toEqual({ entrada: "surgir", ordem: 1 });
    expect(next[1].customData?.anim).toBeUndefined();
  });

  it("menu Animação só fica disponível com peça selecionada (não moldura)", () => {
    const card = newElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 120,
      height: 80,
    });
    const moldura = newElement({
      type: "frame" as any,
      x: 0,
      y: 0,
      width: 400,
      height: 300,
    });
    const elementos = [card, moldura];
    expect(animacaoDisponivel(pecasSelecionadas(elementos, {}))).toBe(false);
    expect(
      animacaoDisponivel(pecasSelecionadas(elementos, { [moldura.id]: true })),
    ).toBe(false);
    expect(
      animacaoDisponivel(pecasSelecionadas(elementos, { [card.id]: true })),
    ).toBe(true);
  });
});
