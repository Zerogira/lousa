import {
  extrairMetaAula,
  filtrarAulas,
  formatarDataAula,
  tempoRelativo,
} from "./metaAula";

const cena = (elements: any[]) => JSON.stringify({ elements });

describe("lousa/metaAula", () => {
  it("usa o título da capa em vez do nome da moldura", () => {
    const meta = extrairMetaAula(
      cena([
        { type: "frame", name: "01 - Início > Capa", y: 0 },
        { type: "frame", name: "02 - Início > Passo", y: 1000 },
        {
          type: "text",
          text: "HC Auditor:\ncomo funciona",
          customData: { name: "capa-titulo" },
        },
      ]),
      "hc-auditor",
    );
    expect(meta).toEqual({
      title: "HC Auditor: como funciona",
      passos: 2,
      fluxograma: false,
    });
  });

  it("modo fluxograma conta passos virtuais", () => {
    const meta = extrairMetaAula(
      cena([
        { type: "frame", name: "01 - Vitrine", y: 0 },
        { type: "rectangle", customData: { passo: 0 } },
        { type: "rectangle", customData: { passo: 1 } },
        { type: "text", text: "x", customData: { passo: 1 } },
      ]),
      "vitrine",
    );
    expect(meta.fluxograma).toBe(true);
    expect(meta.passos).toBe(2);
    expect(meta.title).toBe("Vitrine");
  });

  it("moldura genérica ou JSON inválido caem no nome do arquivo", () => {
    expect(
      extrairMetaAula(
        cena([{ type: "frame", name: "01 - Início > Capa" }]),
        "a",
      ).title,
    ).toBe("a");
    expect(extrairMetaAula("{oops", "b").title).toBe("b");
  });

  it("busca ignora acento e caixa", () => {
    const aulas = [
      { title: "HC Escritório", path: "hc.excalidraw" },
      { title: "Quadro 2D", path: "quadro-2d.excalidraw" },
    ];
    expect(filtrarAulas(aulas, "escritorio")).toHaveLength(1);
    expect(filtrarAulas(aulas, "QUADRO 2d")).toHaveLength(1);
    expect(filtrarAulas(aulas, "")).toHaveLength(2);
  });

  it("tempo relativo", () => {
    const agora = Date.parse("2026-12-04T12:00:00Z");
    expect(tempoRelativo("2026-12-04T11:58:00Z", agora)).toBe("há 2 min");
    expect(tempoRelativo("2026-12-03T10:00:00Z", agora)).toBe("ontem");
    expect(tempoRelativo("2026-12-01T12:00:00Z", agora)).toBe("há 3 dias");
    expect(tempoRelativo(undefined, agora)).toBe("");
  });

  it("formata data da aula como dd/mm/aaaa", () => {
    expect(formatarDataAula("2026-12-11T15:30:00")).toBe("11/12/2026");
    expect(formatarDataAula("2026-01-05T09:00:00")).toBe("05/01/2026");
    expect(formatarDataAula(undefined)).toBe("");
    expect(formatarDataAula("data-invalida")).toBe("");
  });
});
