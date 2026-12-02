import { CamadaEfeitos, cenaParaTela, telaParaCena } from "./camada";

describe("cenaParaTela e telaParaCena", () => {
  it("converte coordenadas da cena para tela e vice-versa", () => {
    const camera = { scrollX: 100, scrollY: -50, zoom: 0.5 };
    const tela = cenaParaTela(200, 300, camera);
    expect(tela).toEqual({ x: 150, y: 125 });

    const cena = telaParaCena(tela.x, tela.y, camera);
    expect(cena).toEqual({ x: 200, y: 300 });
  });
});

describe("CamadaEfeitos", () => {
  it("inicia o loop ao adicionar efeito e para sozinho quando termina", () => {
    const rafCallbacks: FrameRequestCallback[] = [];
    const origRaf = globalThis.requestAnimationFrame;
    const origCancel = globalThis.cancelAnimationFrame;
    globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    }) as any;
    globalThis.cancelAnimationFrame = (() => {}) as any;

    try {
      const canvas = document.createElement("canvas");
      const camada = new CamadaEfeitos(canvas, () => ({
        scrollX: 0,
        scrollY: 0,
        zoom: 1,
      }));
      camada.resize(800, 600);

      let frames = 0;
      camada.add({
        id: "teste",
        render: () => {
          frames++;
          return frames < 2;
        },
      });

      expect(camada.activeCount).toBe(1);
      expect(camada.isRunning).toBe(true);

      // Frame 1: ainda ativo
      rafCallbacks.shift()!(16);
      expect(camada.activeCount).toBe(1);
      expect(camada.isRunning).toBe(true);

      // Frame 2: retorna false -> remove efeito e para o loop
      rafCallbacks.shift()!(32);
      expect(camada.activeCount).toBe(0);
      expect(camada.isRunning).toBe(false);
    } finally {
      globalThis.requestAnimationFrame = origRaf;
      globalThis.cancelAnimationFrame = origCancel;
    }
  });
});
