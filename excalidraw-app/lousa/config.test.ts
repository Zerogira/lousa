import { newFrameElement } from "@excalidraw/element";

import {
  DEFAULT_LOUSA_CONFIG,
  LOUSA_CONFIG_STORAGE_KEY,
  resolverLousaConfig,
  salvarConfigLocal,
} from "./config";

describe("lousa/config", () => {
  beforeEach(() => {
    window.localStorage.removeItem(LOUSA_CONFIG_STORAGE_KEY);
  });

  it("retorna padrões quando não há customData nem localStorage", () => {
    expect(resolverLousaConfig([])).toEqual(DEFAULT_LOUSA_CONFIG);
  });

  it("aplica customData.lousa da primeira moldura e sobrepõe com localStorage", () => {
    const f1 = newFrameElement({
      x: 0,
      y: 0,
      width: 1600,
      height: 900,
      customData: {
        lousa: {
          velocidade: "lenta",
          bordaEditor: false,
          fluxo: false,
        },
      },
    });
    const f2 = newFrameElement({
      x: 0,
      y: 1300,
      width: 1600,
      height: 900,
      customData: {
        lousa: { velocidade: "rapida" },
      },
    });

    const fromLesson = resolverLousaConfig([f2, f1]);
    expect(fromLesson.velocidade).toBe("lenta");
    expect(fromLesson.bordaEditor).toBe(false);
    expect(fromLesson.fluxo).toBe(false);

    salvarConfigLocal({ bordaEditor: true, bordaApresentacao: true });
    const withLocal = resolverLousaConfig([f2, f1]);
    expect(withLocal.velocidade).toBe("lenta");
    expect(withLocal.bordaEditor).toBe(true);
    expect(withLocal.bordaApresentacao).toBe(true);
  });
});
