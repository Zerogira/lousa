import { ehChromeApresentacao } from "./chromeApresentacao";

describe("ehChromeApresentacao", () => {
  it("reconhece o botão Sair e ignora a camada de cliques", () => {
    const raiz = document.createElement("div");
    raiz.innerHTML = `
      <button class="lousa-sair-btn">Sair (Esc)</button>
      <div class="presentation-overlays"><div class="presentation-overlay"></div></div>
    `;
    const sair = raiz.querySelector(".lousa-sair-btn");
    const overlay = raiz.querySelector(".presentation-overlay");
    expect(ehChromeApresentacao(sair)).toBe(true);
    expect(ehChromeApresentacao(overlay)).toBe(false);
  });
});
