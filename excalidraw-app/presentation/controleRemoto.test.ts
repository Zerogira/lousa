import {
  estadoAtrasado,
  preverEstado,
  cameraDoEspelho,
  centroDaCamera,
  criarSala,
  idDoPeer,
  lerComando,
  lerEstado,
  linkDoControle,
  mensagensDoTraco,
  partesDoNome,
  passoDoDeslize,
  salaValida,
  simplificar,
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

  it("lê aula, câmera e peças ocultas, recusando o que não presta", () => {
    const base = { tipo: "estado", passo: 0, total: 1, passos: [] };
    const camera = { x: 1, y: 2, zoom: 0.5, w: 100, h: 50 };
    expect(
      lerEstado({
        ...base,
        aula: "a/b.excalidraw",
        camera,
        destaque: true,
        ocultos: ["x", 3],
      }),
    ).toMatchObject({
      aula: "a/b.excalidraw",
      camera,
      destaque: true,
      ocultos: ["x"],
    });
    expect(lerEstado(base)).toMatchObject({
      aula: null,
      camera: null,
      ocultos: [],
    });
    expect(
      lerEstado({
        ...base,
        aula: "https://x/y.excalidraw",
        camera: { ...camera, zoom: 0 },
      }),
    ).toMatchObject({ aula: null, camera: null });
    expect(lerEstado({ ...base, aula: "../y.excalidraw" })?.aula).toBeNull();
  });

  it("o celular enquadra o mesmo centro do computador", () => {
    const pc = centroDaCamera({ scrollX: 10, scrollY: 20, zoom: 2 }, 1000, 600);
    expect(pc).toEqual({ x: 240, y: 130, zoom: 2, w: 1000, h: 600 });
    const cel = cameraDoEspelho(pc, 500, 600);
    expect(cel.zoom).toBe(1);
    expect(500 / (2 * cel.zoom) - cel.scrollX).toBe(240);
    expect(600 / (2 * cel.zoom) - cel.scrollY).toBe(130);
  });

  it("aceita só traço bem formado", () => {
    const traco = {
      tipo: "traco",
      id: "a-1",
      cor: "#ffd43b",
      largura: 7,
      pontos: [1, 2, 3, 4],
    };
    expect(lerComando(traco)).toEqual(traco);
    expect(lerComando({ tipo: "apagar-tracos" })).toEqual({
      tipo: "apagar-tracos",
    });
    for (const ruim of [
      { cor: "red" },
      { largura: 40 },
      { pontos: [1, 2, 3] },
      { pontos: [1, NaN] },
      { pontos: Array(2002).fill(1) },
      { id: 5 },
      { parte: 0.5 },
    ]) {
      expect(lerComando({ ...traco, ...ruim })).toBeNull();
    }
  });

  it("simplifica a linha reta e divide o traço comprido", () => {
    expect(
      simplificar(
        [
          [0, 0],
          [5, 0.1],
          [10, 0],
          [10, 10],
        ],
        1,
      ),
    ).toEqual([
      [0, 0],
      [10, 0],
      [10, 10],
    ]);
    const longo = Array.from({ length: 1500 }, (_, i): [number, number] => [
      i,
      i % 2,
    ]);
    const partes = mensagensDoTraco(
      { id: "a", cor: "#ffd43b", largura: 7 },
      longo,
    );
    expect(partes).toHaveLength(2);
    expect(partes.every((p) => lerComando(p))).toBe(true);
    expect(partes[1].pontos.slice(0, 2)).toEqual(partes[0].pontos.slice(-2));
    expect(partes[1].pontos.slice(-2)).toEqual([1499, 1]);
  });
});

describe("interface otimista", () => {
  const base = {
    tipo: "estado",
    passo: 1,
    total: 3,
    nome: "B",
    secao: "S1",
    quadroInteiro: false,
    passos: [
      { nome: "A", secao: "S1" },
      { nome: "B", secao: "S1" },
      { nome: "C", secao: "S2" },
    ],
    camera: { x: 1, y: 1, zoom: 1, w: 10, h: 10 },
    ocultos: [],
  } as any;

  it("prevê o passo e o nome, sem câmera", () => {
    const p = preverEstado(base, { tipo: "proximo" })!;
    expect([p.passo, p.nome, p.secao, p.camera]).toEqual([2, "C", "S2", null]);
    expect(preverEstado(base, { tipo: "anterior" })!.passo).toBe(0);
    expect(preverEstado(base, { tipo: "ir", passo: 0 })!.passo).toBe(0);
  });

  it("não prevê quando não sabe", () => {
    expect(preverEstado({ ...base, passo: 2 }, { tipo: "proximo" })).toBeNull();
    expect(
      preverEstado({ ...base, ocultos: ["x"] }, { tipo: "proximo" }),
    ).toBeNull();
    expect(
      preverEstado({ ...base, quadroInteiro: true }, { tipo: "proximo" }),
    ).toBeNull();
    expect(preverEstado(base, { tipo: "quadro" })).toBeNull();
  });

  it("ignora o estado velho que chega logo depois", () => {
    const prev = { de: 1, para: 2, ate: 2000 };
    expect(estadoAtrasado(prev, { ...base, passo: 1 }, 1000)).toBe(true);
    expect(estadoAtrasado(prev, { ...base, passo: 2 }, 1000)).toBe(false);
    expect(estadoAtrasado(prev, { ...base, passo: 1 }, 3000)).toBe(false);
    expect(estadoAtrasado(null, base, 1000)).toBe(false);
  });
});
