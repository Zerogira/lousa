export interface GravacaoController {
  stop: () => Promise<Blob | null>;
}

const pickMimeType = (): string | undefined => {
  if (typeof MediaRecorder === "undefined") {
    return undefined;
  }
  const candidates = [
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m));
};

export const baixarVideoBlob = (blob: Blob, filename = "lousa-aula.webm") => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
};

/**
 * Grava a lousa (canvases do Excalidraw + camada de efeitos) em vídeo WebM.
 */
export const iniciarGravacaoAula = (
  container: HTMLElement,
  backgroundColor: string,
): GravacaoController => {
  if (typeof MediaRecorder === "undefined") {
    throw new Error("Gravação de vídeo não suportada neste navegador.");
  }

  const rect = container.getBoundingClientRect();
  const width = Math.max(320, Math.round(rect.width));
  const height = Math.max(240, Math.round(rect.height));

  const composite = document.createElement("canvas");
  composite.width = width;
  composite.height = height;
  const ctx = composite.getContext("2d");

  let rafId: number | null = null;
  let stopped = false;

  const drawFrame = () => {
    if (stopped || !ctx) {
      return;
    }
    ctx.fillStyle = backgroundColor || "#121417";
    ctx.fillRect(0, 0, width, height);

    const canvases = container.querySelectorAll("canvas");
    canvases.forEach((canvas) => {
      if (canvas !== composite && canvas.width > 0 && canvas.height > 0) {
        try {
          ctx.drawImage(canvas, 0, 0, width, height);
        } catch {
          // ignore tainted canvas frames
        }
      }
    });
    rafId = requestAnimationFrame(drawFrame);
  };

  drawFrame();

  const stream = composite.captureStream(30);
  const mimeType = pickMimeType();
  const recorder = new MediaRecorder(
    stream,
    mimeType ? { mimeType } : undefined,
  );
  const chunks: BlobPart[] = [];

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  recorder.start(250);

  return {
    stop: () =>
      new Promise<Blob | null>((resolve) => {
        stopped = true;
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        if (recorder.state === "inactive") {
          stream.getTracks().forEach((t) => t.stop());
          resolve(
            chunks.length > 0
              ? new Blob(chunks, { type: mimeType || "video/webm" })
              : null,
          );
          return;
        }
        recorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          resolve(
            chunks.length > 0
              ? new Blob(chunks, { type: mimeType || "video/webm" })
              : null,
          );
        };
        recorder.stop();
      }),
  };
};
