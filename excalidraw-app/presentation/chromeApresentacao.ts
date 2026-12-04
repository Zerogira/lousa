const SELETOR_CHROME =
  ".lousa-sair-btn, .lousa-caneta-overlay, .lousa-navegacao, .lousa-texto-live, .lousa-bar, .lousa-caneta-bar, .lousa-aulas, .lousa-config, .lousa-steps, .lousa-section-card";

/** Clique nesses controles não deve ser engolido pelo pointerdown em captura. */
export const ehChromeApresentacao = (alvo: EventTarget | null): boolean => {
  if (!(alvo instanceof Element)) {
    return false;
  }
  return !!alvo.closest(SELETOR_CHROME);
};
