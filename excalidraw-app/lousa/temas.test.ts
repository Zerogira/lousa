import {
  aplicarTemaNoDocumento,
  ehTemaId,
  estiloPontilhado,
  obterTema,
  proximoTema,
  TEMAS,
  variaveisCssDoTema,
} from "./temas";

describe("lousa/temas", () => {
  it("tem os três temas com as cores combinadas", () => {
    expect(TEMAS.map((t) => t.id)).toEqual(["lousa", "estudio", "readme"]);
    expect(obterTema("lousa").fundo).toBe("#090e0b");
    expect(obterTema("estudio").fundo).toBe("#0c0c0e");
    expect(obterTema("readme").fundo).toBe("#0d1117");
    expect(obterTema("readme").destaque).toBe("#58a6ff");
  });

  it("tema desconhecido cai no padrão", () => {
    expect(obterTema("nao-existe").id).toBe("lousa");
    expect(obterTema(undefined).id).toBe("lousa");
    expect(ehTemaId("estudio")).toBe(true);
    expect(ehTemaId("xis")).toBe(false);
  });

  it("alterna em ciclo", () => {
    expect(proximoTema("lousa")).toBe("estudio");
    expect(proximoTema("estudio")).toBe("readme");
    expect(proximoTema("readme")).toBe("lousa");
  });

  it("aplica as variáveis CSS no elemento raiz", () => {
    const raiz = document.createElement("div");
    aplicarTemaNoDocumento(obterTema("readme"), raiz);
    expect(raiz.style.getPropertyValue("--lousa-accent")).toBe("#58a6ff");
    expect(raiz.style.getPropertyValue("--lousa-fundo")).toBe("#0d1117");
    expect(raiz.dataset.lousaTema).toBe("readme");
    expect(Object.keys(variaveisCssDoTema(obterTema("lousa")))).toContain(
      "--lousa-accent-rgb",
    );
  });

  it("pontilhado acompanha pan e zoom", () => {
    const tema = obterTema("lousa");
    const a = estiloPontilhado(tema, 0, 0, 1);
    expect(a.backgroundSize).toBe("40px 40px");
    const zoom = estiloPontilhado(tema, 0, 0, 0.5);
    expect(zoom.backgroundSize).toBe("20px 20px");
    // um deslocamento de 40 unidades de cena a zoom 1 repete o padrão
    const pan = estiloPontilhado(tema, 40, 40, 1);
    expect(pan.backgroundPosition).toBe(a.backgroundPosition);
    const pan2 = estiloPontilhado(tema, 10, 0, 1);
    expect(pan2.backgroundPosition).not.toBe(a.backgroundPosition);
    expect(a.backgroundImage).toContain(tema.ponto);
  });
});
