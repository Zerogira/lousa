/** Caixa (em coordenadas da cena) que o "quadro inteiro" precisa mostrar. */
export interface CaixaQuadro {
  minX: number;
  minY: number;
  width: number;
  height: number;
}

/** Espaço tomado pelo HUD da apresentação, em pixels de tela. */
export const RESERVA_BARRA_INFERIOR = 92;
export const RESERVA_BARRA_ESQUERDA = 68;

/**
 * Câmera do "quadro inteiro": enquadra `caixa` na área livre da tela (sem a
 * barra inferior nem a barra de ferramentas da esquerda), centralizada nela.
 */
export const calcularCameraQuadroInteiro = (
  caixa: CaixaQuadro,
  larguraTela: number,
  alturaTela: number,
  opcoes: {
    fator?: number;
    reservaBaixo?: number;
    reservaEsquerda?: number;
  } = {},
) => {
  const fator = opcoes.fator ?? 0.92;
  const reservaBaixo = opcoes.reservaBaixo ?? RESERVA_BARRA_INFERIOR;
  const reservaEsquerda = opcoes.reservaEsquerda ?? RESERVA_BARRA_ESQUERDA;
  const livreW = Math.max(larguraTela - reservaEsquerda, 1);
  const livreH = Math.max(alturaTela - reservaBaixo, 1);
  const zoom = Math.min(
    (livreW * fator) / caixa.width,
    (livreH * fator) / caixa.height,
  );
  const scrollX =
    (reservaEsquerda + livreW / 2) / zoom - caixa.minX - caixa.width / 2;
  const scrollY = livreH / 2 / zoom - caixa.minY - caixa.height / 2;
  return { zoom, scrollX, scrollY };
};
