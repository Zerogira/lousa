import { newFrameElement } from "@excalidraw/element";

import {
  linkDaAula,
  lerMaterialDaAula,
  lerTextoDoMaterial,
  normalizarMaterial,
} from "./material";

const BASE = "http://localhost:3737/";

describe("lousa/material", () => {
  it("aceita uma URL, uma lista de URLs ou objetos com título", () => {
    expect(normalizarMaterial("https://exemplo.com/leitura", BASE)).toEqual([
      { titulo: "Material", url: "https://exemplo.com/leitura" },
    ]);
    expect(
      normalizarMaterial(
        ["https://a.com/x", { titulo: "Slides", url: "https://b.com/y" }],
        BASE,
      ),
    ).toEqual([
      { titulo: "a.com", url: "https://a.com/x" },
      { titulo: "Slides", url: "https://b.com/y" },
    ]);
  });

  it("descarta o que não é http(s) e vazios", () => {
    expect(
      normalizarMaterial(
        [
          `${"java"}script:alert(1)`,
          "data:text/html,x",
          "",
          { url: "ftp://x" },
          5,
        ],
        BASE,
      ),
    ).toEqual([]);
    expect(normalizarMaterial(undefined, BASE)).toEqual([]);
  });

  it("resolve caminhos relativos pela base", () => {
    expect(normalizarMaterial("/docs/apoio.pdf", BASE)).toEqual([
      { titulo: "Material", url: "http://localhost:3737/docs/apoio.pdf" },
    ]);
  });

  it("lê o material da primeira moldura da aula", () => {
    const f = newFrameElement({
      x: 0,
      y: 0,
      width: 1600,
      height: 900,
      customData: { ordem: 1, lousa: { material: "https://exemplo.com/a" } },
    });
    expect(lerMaterialDaAula([f], BASE)).toHaveLength(1);
    expect(lerMaterialDaAula([], BASE)).toEqual([]);
  });

  it("lê o texto do Material da primeira moldura", () => {
    const f = newFrameElement({
      x: 0,
      y: 0,
      width: 1600,
      height: 900,
      customData: { ordem: 1, lousa: { materialTexto: "  Resumo da aula  " } },
    });
    expect(lerTextoDoMaterial([f])).toBe("Resumo da aula");
    expect(lerTextoDoMaterial([])).toBe("");
  });

  it("monta o link da aula", () => {
    expect(
      linkDaAula("aulas/minha aula.excalidraw", {
        origin: "http://localhost:3737",
        pathname: "/",
      }),
    ).toBe("http://localhost:3737/?aula=aulas%2Fminha%20aula.excalidraw");
  });
});
