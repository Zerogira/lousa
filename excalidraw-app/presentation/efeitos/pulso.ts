import type { ExcalidrawElement } from "@excalidraw/element/types";

import { cenaParaTela } from "./camada";

import type { CameraState, EfeitoAtivo } from "./camada";

export interface PulsoConfig {
  cor?: string;
  velocidade?: number;
}

const DEFAULT_PULSE_HZ = 0.85;

/**
 * Cria o efeito contínuo de pulso suave para peças com `customData.anim.pulso`.
 */
export const criarEfeitoPulso = (
  elements: readonly ExcalidrawElement[],
): EfeitoAtivo | null => {
  const comPulso = elements.filter(
    (el) =>
      !el.isDeleted &&
      el.opacity >= 50 &&
      Boolean((el.customData?.anim as Record<string, any> | undefined)?.pulso),
  );
  // O halo vai só na forma da peça: textos irmãos (mesmo grupo ou mesmo
  // prefixo de nome) não ganham um retângulo próprio.
  const chaveDaPeca = (el: ExcalidrawElement) =>
    el.groupIds[0] ??
    String(el.customData?.name ?? el.id).replace(/-[^-]+$/, "");
  const chavesComForma = new Set(
    comPulso.filter((el) => el.type !== "text").map(chaveDaPeca),
  );
  const targets = comPulso.filter(
    (el) => el.type !== "text" || !chavesComForma.has(chaveDaPeca(el)),
  );

  if (targets.length === 0) {
    return null;
  }

  let startTs: number | null = null;

  return {
    id: "lousa-pulso",
    continuous: true,
    render: (ctx, camera: CameraState, timestamp: number) => {
      if (startTs === null) {
        startTs = timestamp;
      }
      const elapsedSec = Math.max(0, (timestamp - startTs) / 1000);

      for (const el of targets) {
        const rawPulso = (el.customData?.anim as Record<string, any>)?.pulso;
        const cfg = (
          typeof rawPulso === "object" ? rawPulso : {}
        ) as PulsoConfig;
        const hz =
          typeof cfg.velocidade === "number" &&
          Number.isFinite(cfg.velocidade) &&
          cfg.velocidade > 0
            ? cfg.velocidade
            : DEFAULT_PULSE_HZ;
        const color =
          typeof cfg.cor === "string" && cfg.cor ? cfg.cor : el.strokeColor;

        const wave = 0.5 + 0.5 * Math.sin(elapsedSec * Math.PI * 2 * hz);
        const pad = (3 + wave * 5) * camera.zoom;
        const w = el.width * camera.zoom + pad * 2;
        const h = el.height * camera.zoom + pad * 2;
        const centro = cenaParaTela(
          el.x + el.width / 2,
          el.y + el.height / 2,
          camera,
        );
        const radius = el.roundness
          ? Math.min(14 * camera.zoom, w / 4, h / 4)
          : 0;

        ctx.save();
        ctx.translate(centro.x, centro.y);
        if (el.angle) {
          ctx.rotate(el.angle);
        }
        ctx.globalAlpha = 0.25 + wave * 0.45;
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1.5, (2 + wave * 2) * camera.zoom);
        ctx.beginPath();
        if (el.type === "ellipse") {
          ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
        } else if (typeof ctx.roundRect === "function" && radius > 0) {
          ctx.roundRect(-w / 2, -h / 2, w, h, radius);
        } else {
          ctx.rect(-w / 2, -h / 2, w, h);
        }
        ctx.stroke();
        ctx.restore();
      }

      return true;
    },
  };
};
