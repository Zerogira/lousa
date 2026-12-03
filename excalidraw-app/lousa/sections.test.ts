import fs from "fs";
import path from "path";

import { buildSections, renomearPasso } from "./sections";

describe("buildSections", () => {
  it("devolve uma única lista plana para aula sem '>'", () => {
    const sections = buildSections([
      { name: "01 - A ideia" },
      { name: "02 - Pendência vira job" },
      { name: "03 - Regras + IA" },
    ]);

    expect(sections).toHaveLength(1);
    expect(sections[0]).toEqual({
      titulo: "",
      icone: "1",
      isLoose: true,
      passos: [
        { frameIndex: 0, nome: "A ideia" },
        { frameIndex: 1, nome: "Pendência vira job" },
        { frameIndex: 2, nome: "Regras + IA" },
      ],
    });
  });

  it("agrupa molduras seguidas com a mesma seção e aceita customData.icone", () => {
    const sections = buildSections([
      { name: "A ideia > Visão geral", customData: { icone: "💡" } },
      { name: "Como funciona > Pendência vira job" },
      { name: "Como funciona > Regras + IA" },
      { name: "Qualidade > Precisão medida" },
    ]);

    expect(sections).toEqual([
      {
        titulo: "A ideia",
        icone: "💡",
        passos: [{ frameIndex: 0, nome: "Visão geral" }],
      },
      {
        titulo: "Como funciona",
        icone: "2",
        passos: [
          { frameIndex: 1, nome: "Pendência vira job" },
          { frameIndex: 2, nome: "Regras + IA" },
        ],
      },
      {
        titulo: "Qualidade",
        icone: "3",
        passos: [{ frameIndex: 3, nome: "Precisão medida" }],
      },
    ]);
  });

  it("trata mistura de molduras com seção e passos soltos", () => {
    const sections = buildSections([
      { name: "Introdução" },
      { name: "Fluxo > Entrada" },
      { name: "Fluxo > Saída" },
      { name: "Conclusão" },
    ]);

    expect(sections).toEqual([
      {
        titulo: "Introdução",
        icone: "1",
        isLoose: true,
        passos: [{ frameIndex: 0, nome: "Introdução" }],
      },
      {
        titulo: "Fluxo",
        icone: "2",
        passos: [
          { frameIndex: 1, nome: "Entrada" },
          { frameIndex: 2, nome: "Saída" },
        ],
      },
      {
        titulo: "Conclusão",
        icone: "3",
        isLoose: true,
        passos: [{ frameIndex: 3, nome: "Conclusão" }],
      },
    ]);
  });

  it("ignora prefixo numérico no começo do nome da moldura", () => {
    const sections = buildSections([
      { name: "01 - Como funciona > Passo A" },
      { name: "02. Como funciona > Passo B" },
    ]);

    expect(sections).toEqual([
      {
        titulo: "Como funciona",
        icone: "1",
        passos: [
          { frameIndex: 0, nome: "Passo A" },
          { frameIndex: 1, nome: "Passo B" },
        ],
      },
    ]);
  });

  it("não junta seção repetida quando não é consecutiva", () => {
    const sections = buildSections([
      { name: "Bloco A > Parte 1" },
      { name: "Bloco B > Meio" },
      { name: "Bloco A > Parte 2" },
    ]);

    expect(sections).toHaveLength(3);
    expect(sections.map((s) => s.titulo)).toEqual([
      "Bloco A",
      "Bloco B",
      "Bloco A",
    ]);
    expect(sections.map((s) => s.icone)).toEqual(["1", "2", "3"]);
  });

  it("agrupa a aula de exemplo (hc-auditor.excalidraw) em 3 seções", () => {
    const raw = fs.readFileSync(
      path.resolve(__dirname, "../../aulas/hc-auditor.excalidraw"),
      "utf8",
    );
    const data = JSON.parse(raw);
    const frames = data.elements
      .filter((e: any) => e.type === "frame" && !e.isDeleted)
      .sort((a: any, b: any) => a.y - b.y);

    const sections = buildSections(frames);
    expect(sections).toHaveLength(5);
    expect(sections.map((s) => s.titulo)).toEqual([
      "Início",
      "A ideia",
      "Como funciona",
      "Qualidade e foco",
      "Encerramento",
    ]);
  });

  it("renomeia o passo mantendo a seção e o número", () => {
    expect(renomearPasso("A ideia > Capa", " Abertura ")).toBe(
      "A ideia > Abertura",
    );
    expect(renomearPasso("03 - Fluxo > Setas", "Curvas")).toBe(
      "03 - Fluxo > Curvas",
    );
    expect(renomearPasso("Passo solto", "Novo")).toBe("Novo");
  });
});
