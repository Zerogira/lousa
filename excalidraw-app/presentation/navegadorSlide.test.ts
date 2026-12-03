import { newElement, newFrameElement } from "@excalidraw/element";

import type {
  ExcalidrawElement,
  ExcalidrawFrameElement,
} from "@excalidraw/element/types";

import { telaParaCena } from "./efeitos/camada";
import { encontrarAlvoNavegacao } from "./navegadorSlide";

describe("navegadorSlide", () => {
  it("converte telaParaCena e encontra item com customData.irPara", () => {
    const f1 = newFrameElement({
      x: 0,
      y: 0,
      width: 1600,
      height: 900,
      name: "01 - Sec > Passo 1",
    }) as ExcalidrawFrameElement;
    const f2 = newFrameElement({
      x: 0,
      y: 1300,
      width: 1600,
      height: 900,
      name: "02 - Sec > Passo 2",
    }) as ExcalidrawFrameElement;

    const hitItem = newElement({
      type: "rectangle",
      x: 100,
      y: 200,
      width: 300,
      height: 38,
      customData: { name: "nav-hit-1", irPara: f2.id },
    }) as ExcalidrawElement;

    const scenePt = telaParaCena(250, 219, { scrollX: 0, scrollY: 0, zoom: 1 });
    const found = encontrarAlvoNavegacao(
      [hitItem],
      [f1, f2],
      scenePt.x,
      scenePt.y,
    );
    expect(found?.frameIndex).toBe(1);

    const outside = encontrarAlvoNavegacao([hitItem], [f1, f2], 50, 50);
    expect(outside).toBeNull();
  });

  it("ignora irPara órfão e resolve por name se id mudou", () => {
    const f1 = newFrameElement({
      x: 0,
      y: 0,
      width: 1600,
      height: 900,
      name: "02 - Sec > Passo 2",
    }) as ExcalidrawFrameElement;

    const orphan = newElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 38,
      customData: { irPara: "nao-existe" },
    }) as ExcalidrawElement;
    expect(encontrarAlvoNavegacao([orphan], [f1], 50, 20)).toBeNull();

    const byName = newElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 38,
      customData: { irPara: "02 - Sec > Passo 2" },
    }) as ExcalidrawElement;
    expect(encontrarAlvoNavegacao([byName], [f1], 50, 20)?.frameIndex).toBe(0);
  });
});
