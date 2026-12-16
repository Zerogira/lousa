import {
  criarSala,
  idDoPeer,
  lerComando,
  lerEstado,
  linkDoControle,
  partesDoNome,
  passoDoDeslize,
  salaValida,
} from "./controleRemoto";

describe("controleRemoto", () => {
  it("cria sala válida com 10 caracteres", () => {
    const sala = criarSala();
    expect(sala).toHaveLength(10);
    expect(salaValida(sala)).toBe(true);
    expect(salaValida("../x")).toBe(false);
    expect(idDoPeer("abc123")).toBe("lousa-ctrl-abc123");
  });

  it("monta o link do celular no mesmo endereço do app", () => {
    expect(
      linkDoControle("abc123", {
        origin: "https://x.github.io",
        pathname: "/lousa/",
      }),
    ).toBe("https://x.github.io/lousa/?controle=abc123");
    expect(
      linkDoControle("abc123", {
        origin: "http://localhost:3737",
        pathname: "/",
      }),
    ).toBe("https://zerogira.github.io/lousa/?controle=abc123");
  });

  it("aceita só comandos conhecidos", () => {
    expect(lerComando({ tipo: "proximo" })).toEqual({ tipo: "proximo" });
    expect(lerComando({ tipo: "ir", passo: 3 })).toEqual({
      tipo: "ir",
      passo: 3,
    });
    expect(lerComando({ tipo: "ir", passo: -1 })).toBeNull();
    expect(lerComando({ tipo: "ir", passo: "2" })).toBeNull();
    expect(lerComando({ tipo: "apagar" })).toBeNull();
    expect(lerComando("proximo")).toBeNull();
    expect(lerComando({ tipo: "abrir", aula: "a/b.excalidraw" })).toEqual({
      tipo: "abrir",
      aula: "a/b.excalidraw",
    });
    expect(lerComando({ tipo: "abrir", aula: "../x.excalidraw" })).toBeNull();
    expect(
      lerComando({ tipo: "abrir", aula: "https://x/y.excalidraw" }),
    ).toBeNull();
  });

  it("lê o estado enviado ao celular", () => {
    expect(
      lerEstado({
        tipo: "estado",
        passo: 1,
        total: 3,
        nome: "A",
        secao: "S",
        quadroInteiro: false,
        passos: [{ nome: "A", secao: "S" }],
      })?.passos,
    ).toEqual([{ nome: "A", secao: "S" }]);
    expect(lerEstado({ tipo: "estado" })).toBeNull();
  });

  it("separa seção e passo do nome da moldura", () => {
    expect(partesDoNome("02 - Estoques > Filtros")).toEqual({
      secao: "Estoques",
      nome: "Filtros",
    });
    expect(partesDoNome("Capa")).toEqual({ secao: "", nome: "Capa" });
  });

  it("deslize rápido para a esquerda avança, para a direita volta", () => {
    expect(passoDoDeslize(-120, 10, 200)).toBe(1);
    expect(passoDoDeslize(120, 10, 200)).toBe(-1);
    expect(passoDoDeslize(-120, 10, 900)).toBe(0);
    expect(passoDoDeslize(-40, 0, 100)).toBe(0);
    expect(passoDoDeslize(-100, 120, 100)).toBe(0);
  });
});
