import { ehChromeApresentacao } from "./chromeApresentacao";

describe("ehChromeApresentacao", () => {
  it("reconhece o botão Sair e ignora a camada de cliques", () => {
    const raiz = document.createElement("div");
    raiz.innerHTML = `
      <button class="lousa-sair-btn">Sair (Esc)</button>
      <div class="presentation-overlays"><div class="presentation-overlay"></div></div>
      <div class="lousa-navegacao"></div>
      <input class="lousa-texto-live" />
    `;
    const sair = raiz.querySelector(".lousa-sair-btn");
    const overlay = raiz.querySelector(".presentation-overlay");
    expect(ehChromeApresentacao(sair)).toBe(true);
    expect(ehChromeApresentacao(overlay)).toBe(false);
    // a camada de navegação livre precisa receber o pointerdown (arrastar)
    expect(ehChromeApresentacao(raiz.querySelector(".lousa-navegacao"))).toBe(
      true,
    );
    expect(ehChromeApresentacao(raiz.querySelector(".lousa-texto-live"))).toBe(
      true,
    );
  });
});
