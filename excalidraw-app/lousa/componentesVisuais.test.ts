import { describe, expect, it } from "vitest";

import {
  COMPONENTES_VISUAIS,
  TAMANHO_COMPONENTE,
  criarComponenteVisual,
} from "./componentesVisuais";

describe("componentesVisuais", () => {
  it.each(COMPONENTES_VISUAIS.map((c) => c.tipo))(
    "%s: um grupo só, moldura e centro respeitados",
    (tipo) => {
      const els = criarComponenteVisual(tipo, {
        centroX: 1000,
        centroY: 500,
        frameId: "f1",
      });
      expect(els.length).toBeGreaterThanOrEqual(2);
      const grupos = new Set(els.map((e) => e.groupIds[0]));
      expect(grupos.size).toBe(1);
      expect(els.every((e) => e.frameId === "f1")).toBe(true);
      const box = els.find((e) => e.customData?.name?.endsWith("-box"))!;
      const { w, h } = TAMANHO_COMPONENTE[tipo];
      expect(box.x + box.width / 2).toBeCloseTo(1000, -1);
      expect(box.y + box.height / 2).toBeCloseTo(500, -1);
      expect(box.width).toBe(w);
      expect(box.height).toBe(h);
    },
  );

  it("cartão é hachurado; código usa fonte monoespaçada; post-it tem texto escuro", () => {
    const c = criarComponenteVisual("cartao", { centroX: 0, centroY: 0 });
    expect(c[0].fillStyle).toBe("hachure");
    const k = criarComponenteVisual("codigo", { centroX: 0, centroY: 0 });
    const t = k.find((e) => e.type === "text") as any;
    expect(t.fontFamily).toBe(3);
    const p = criarComponenteVisual("postit", { centroX: 0, centroY: 0 });
    expect((p.find((e) => e.type === "text") as any).strokeColor).toBe(
      "#121417",
    );
  });

  it("ids e nomes são únicos entre chamadas", () => {
    const a = criarComponenteVisual("tese", { centroX: 0, centroY: 0 });
    const b = criarComponenteVisual("tese", { centroX: 0, centroY: 0 });
    expect(a[0].customData?.name).not.toBe(b[0].customData?.name);
    expect(a[0].groupIds[0]).not.toBe(b[0].groupIds[0]);
  });
});
