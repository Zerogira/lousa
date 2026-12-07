import { useEffect, useRef } from "react";

import { criarAguasVivas } from "./aguasVivas";

/** Fundo animado da tela inicial; reage ao ponteiro e respeita "menos movimento". */
export const FundoAguasVivas = () => {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    // sem canvas 2D (ex.: jsdom), a tela fica só com o fundo liso
    if (!host || !canvas || !canvas.getContext("2d")) {
      return;
    }
    const aguas = criarAguasVivas(host, canvas);
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      aguas.setPlaying(false);
    }
    aguas.resize();

    const aoRedimensionar = () => aguas.resize();
    const aoMover = (event: PointerEvent) =>
      aguas.setPointer(event.clientX, event.clientY);
    const aoSair = () => aguas.setPointer(-1e5, -1e5);
    window.addEventListener("resize", aoRedimensionar);
    window.addEventListener("pointermove", aoMover);
    document.documentElement.addEventListener("pointerleave", aoSair);
    return () => {
      window.removeEventListener("resize", aoRedimensionar);
      window.removeEventListener("pointermove", aoMover);
      document.documentElement.removeEventListener("pointerleave", aoSair);
      aguas.destroy();
    };
  }, []);

  return (
    <div className="lousa-inicio__fundo" ref={hostRef} aria-hidden="true">
      <canvas ref={canvasRef} />
    </div>
  );
};
