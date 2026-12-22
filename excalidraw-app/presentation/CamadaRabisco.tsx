import { useEffect, useRef } from "react";

import { mensagensDoTraco, simplificar } from "./controleRemoto";
import { telaParaCena, cenaParaTela } from "./efeitos/camada";

import type { TracoCelular } from "./controleRemoto";
import type { CameraState } from "./efeitos/camada";

export const LARGURA_RABISCO = 7;

export interface Rabisco {
  cor: string;
  pontos: [number, number][];
}

/**
 * Desenho do celular por cima do espelho. Guarda em coordenadas da cena, para
 * o traço acompanhar a câmera; envia ao soltar o dedo ou a caneta.
 */
export const CamadaRabisco = ({
  ativa,
  cor,
  camera,
  riscos,
  aoTerminar,
}: {
  ativa: boolean;
  cor: string;
  camera: CameraState | null;
  riscos: Rabisco[];
  aoTerminar: (risco: Rabisco, mensagens: TracoCelular[]) => void;
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // pontos em pixels do canvas enquanto o dedo está na tela
  const atualRef = useRef<{ id: number; pontos: [number, number][] } | null>(
    null,
  );

  const desenhar = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) {
      return;
    }
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr)) {
      canvas.width = Math.round(w * dpr);
    }
    if (canvas.height !== Math.round(h * dpr)) {
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!camera) {
      return;
    }
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(2, LARGURA_RABISCO * camera.zoom);
    const linha = (tinta: string, pontos: [number, number][]) => {
      ctx.strokeStyle = tinta;
      ctx.beginPath();
      ctx.moveTo(...pontos[0]);
      for (const p of pontos) {
        ctx.lineTo(...p);
      }
      ctx.stroke();
    };
    for (const risco of riscos) {
      linha(
        risco.cor,
        risco.pontos.map(([x, y]) => {
          const t = cenaParaTela(x, y, camera);
          return [t.x, t.y];
        }),
      );
    }
    if (atualRef.current) {
      linha(cor, atualRef.current.pontos);
    }
  };
  useEffect(desenhar);

  const ponto = (e: React.PointerEvent): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  const soltar = (e: React.PointerEvent) => {
    const atual = atualRef.current;
    if (!atual || atual.id !== e.pointerId || !camera) {
      return;
    }
    atualRef.current = null;
    const tela =
      atual.pontos.length > 1
        ? atual.pontos
        : [atual.pontos[0], atual.pontos[0]];
    const pontos = simplificar(tela, 1).map(([x, y]): [number, number] => {
      const c = telaParaCena(x, y, camera);
      return [c.x, c.y];
    });
    const id = `${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 7)}`;
    aoTerminar(
      { cor, pontos },
      mensagensDoTraco({ id, cor, largura: LARGURA_RABISCO }, pontos),
    );
  };

  return (
    <canvas
      ref={canvasRef}
      className={`lousa-aula__rabisco${ativa ? " is-ativa" : ""}`}
      onPointerDown={(e) => {
        // um dedo só: o segundo toque (palma) não vira traço
        if (atualRef.current || e.button !== 0) {
          return;
        }
        e.currentTarget.setPointerCapture(e.pointerId);
        atualRef.current = { id: e.pointerId, pontos: [ponto(e)] };
        desenhar();
      }}
      onPointerMove={(e) => {
        if (atualRef.current?.id === e.pointerId) {
          atualRef.current.pontos.push(ponto(e));
          desenhar();
        }
      }}
      onPointerUp={soltar}
      onPointerCancel={soltar}
    />
  );
};
