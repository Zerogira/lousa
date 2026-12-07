import { useLayoutEffect, useMemo, useRef, useState } from "react";

import rough from "roughjs/bin/rough";

// Contorno "desenhado à mão" em SVG vetorial, feito com a mesma roughjs dos
// cards da lousa. Fica num SVG absoluto dentro do elemento pai (que precisa
// estar `position: relative | absolute | fixed`) e acompanha o tamanho dele.
// O SVG é 1px maior que o pai em cada lado, como a antiga borda pseudo-elemento.

const gerador = rough.generator();

/** Retângulo com cantos arredondados, em SVG path (w×h, origem no canto). */
export function caminhoRetangulo(w: number, h: number, raio: number): string {
  const r = Math.max(0, Math.min(raio, w / 2, h / 2));
  return [
    `M ${r} 0`,
    `H ${w - r}`,
    `A ${r} ${r} 0 0 1 ${w} ${r}`,
    `V ${h - r}`,
    `A ${r} ${r} 0 0 1 ${w - r} ${h}`,
    `H ${r}`,
    `A ${r} ${r} 0 0 1 0 ${h - r}`,
    `V ${r}`,
    `A ${r} ${r} 0 0 1 ${r} 0`,
    "Z",
  ].join(" ");
}

interface BordaRabiscadaProps {
  raio?: number;
  cor?: string;
  espessura?: number;
}

export function BordaRabiscada({
  raio = 12,
  cor = "rgba(233, 236, 239, 0.55)",
  espessura = 2,
}: BordaRabiscadaProps) {
  const ref = useRef<SVGSVGElement>(null);
  const [caixa, setCaixa] = useState({ w: 0, h: 0 });

  useLayoutEffect(() => {
    const pai = ref.current?.parentElement;
    if (!pai) {
      return;
    }
    const medir = () => setCaixa({ w: pai.offsetWidth, h: pai.offsetHeight });
    medir();
    // jsdom (testes) não tem ResizeObserver
    if (typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(medir);
    observer.observe(pai);
    return () => observer.disconnect();
  }, []);

  const tracos = useMemo(() => {
    const { w, h } = caixa;
    if (w < 4 || h < 4) {
      return [];
    }
    // seed fixo: o traço não muda a cada redesenho, só quando o tamanho muda
    const desenho = gerador.path(caminhoRetangulo(w, h, raio), {
      roughness: 1,
      bowing: 1,
      stroke: cor,
      strokeWidth: espessura,
      seed: 4,
    });
    return gerador.toPaths(desenho);
  }, [caixa, raio, cor, espessura]);

  return (
    <svg
      ref={ref}
      className="lousa-borda-rabiscada"
      aria-hidden="true"
      width={caixa.w + 2}
      height={caixa.h + 2}
      style={{
        position: "absolute",
        left: -1,
        top: -1,
        overflow: "visible",
        pointerEvents: "none",
      }}
    >
      <g transform="translate(1 1)">
        {tracos.map((t, i) => (
          <path
            key={i}
            d={t.d}
            fill="none"
            stroke={t.stroke}
            strokeWidth={t.strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </g>
    </svg>
  );
}
