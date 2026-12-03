import {
  PASTA_PADRAO,
  RECENTES_MAX,
  atualizarRecentes,
  caminhoDentro,
  caminhoRelativoSeguro,
  lerPastaAulas,
  nomeAulaSeguro,
  pastaPermitida,
  recentesVisiveis,
  sanitizarRecentes,
} from "./pastaAulas";

describe("pasta de aulas", () => {
  it("usa aulas/ quando a configuração não tem pasta", () => {
    expect(lerPastaAulas({})).toBe(PASTA_PADRAO);
    expect(lerPastaAulas({ pastaAulas: "  " })).toBe(PASTA_PADRAO);
    expect(lerPastaAulas({ pastaAulas: "D:/aulas" })).toBe("D:/aulas");
  });

  it("recusa caminho que sobe de diretório", () => {
    expect(caminhoRelativoSeguro("../segredo.excalidraw")).toBeNull();
    expect(caminhoRelativoSeguro("turma/aula.excalidraw")).toBe(
      "turma/aula.excalidraw",
    );
    expect(nomeAulaSeguro("nova aula")).toBe("nova aula.excalidraw");
    expect(nomeAulaSeguro("../fora.excalidraw")).toBeNull();
  });

  it("guarda as últimas 8 e mostra 4", () => {
    let lista = sanitizarRecentes([]);
    for (let i = 1; i <= 10; i += 1) {
      lista = atualizarRecentes(lista, `aula-${i}.excalidraw`, `2026-12-0${i}`);
    }
    expect(lista).toHaveLength(RECENTES_MAX);
    expect(lista[0].path).toBe("aula-10.excalidraw");
    expect(recentesVisiveis(lista).map((item) => item.path)).toEqual([
      "aula-10.excalidraw",
      "aula-9.excalidraw",
      "aula-8.excalidraw",
      "aula-7.excalidraw",
    ]);
  });

  it("reabrir uma aula tira a cópia antiga da lista", () => {
    const lista = atualizarRecentes(
      [{ path: "a.excalidraw", abertoEm: "2026-01-01" }],
      "a.excalidraw",
      "2026-12-03",
    );
    expect(lista).toEqual([{ path: "a.excalidraw", abertoEm: "2026-12-03" }]);
  });

  it("só aceita arquivo dentro da pasta configurada", () => {
    expect(
      caminhoDentro("C:/lousa/aulas", "C:/lousa/aulas/tour.excalidraw"),
    ).toBe(true);
    expect(caminhoDentro("C:/lousa/aulas", "C:/lousa/segredo.txt")).toBe(false);
    expect(pastaPermitida("C:/")).toBe(false);
    expect(pastaPermitida("C:/lousa/aulas")).toBe(true);
  });
});
