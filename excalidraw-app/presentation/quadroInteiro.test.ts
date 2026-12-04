import {
  RESERVA_BARRA_ESQUERDA,
  RESERVA_BARRA_INFERIOR,
  calcularCameraQuadroInteiro,
} from "./quadroInteiro";

describe("calcularCameraQuadroInteiro", () => {
  const caixa = { minX: 100, minY: 50, width: 2000, height: 1200 };

  it("a caixa inteira fica acima da barra inferior e à direita da barra esquerda", () => {
    const vpW = 1280;
    const vpH = 800;
    const { zoom, scrollX, scrollY } = calcularCameraQuadroInteiro(
      caixa,
      vpW,
      vpH,
    );
    const esquerda = (caixa.minX + scrollX) * zoom;
    const direita = (caixa.minX + caixa.width + scrollX) * zoom;
    const topo = (caixa.minY + scrollY) * zoom;
    const base = (caixa.minY + caixa.height + scrollY) * zoom;
    expect(esquerda).toBeGreaterThanOrEqual(RESERVA_BARRA_ESQUERDA);
    expect(direita).toBeLessThanOrEqual(vpW);
    expect(topo).toBeGreaterThanOrEqual(0);
    expect(base).toBeLessThanOrEqual(vpH - RESERVA_BARRA_INFERIOR);
  });

  it("sem reservas equivale a centralizar na tela toda", () => {
    const { zoom, scrollX, scrollY } = calcularCameraQuadroInteiro(
      caixa,
      1000,
      800,
      { reservaBaixo: 0, reservaEsquerda: 0 },
    );
    const cx = (caixa.minX + caixa.width / 2 + scrollX) * zoom;
    const cy = (caixa.minY + caixa.height / 2 + scrollY) * zoom;
    expect(cx).toBeCloseTo(500);
    expect(cy).toBeCloseTo(400);
  });

  it("tela minúscula não gera zoom inválido", () => {
    const { zoom } = calcularCameraQuadroInteiro(caixa, 50, 50);
    expect(zoom).toBeGreaterThan(0);
    expect(Number.isFinite(zoom)).toBe(true);
  });
});
