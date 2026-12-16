import qrcode from "qrcode-generator";
import { useEffect, useMemo, useRef, useState } from "react";

import { idDoPeer, lerEstado, salaValida } from "./controleRemoto";

import "./TelaControle.scss";

import type { ComandoControle, EstadoControle } from "./controleRemoto";
import type { DataConnection, Peer } from "peerjs";

/** QR code em SVG desenhado em React (sem innerHTML). */
export const QrCode = ({
  texto,
  tamanho = 200,
}: {
  texto: string;
  tamanho?: number;
}) => {
  const modulos = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(texto);
    qr.make();
    const n = qr.getModuleCount();
    const escuros: [number, number][] = [];
    for (let l = 0; l < n; l++) {
      for (let c = 0; c < n; c++) {
        if (qr.isDark(l, c)) {
          escuros.push([c, l]);
        }
      }
    }
    return { n, escuros };
  }, [texto]);
  const borda = 2;
  const lado = modulos.n + borda * 2;
  return (
    <svg
      className="lousa-qr"
      width={tamanho}
      height={tamanho}
      viewBox={`0 0 ${lado} ${lado}`}
      role="img"
      aria-label="QR code do controle"
      shapeRendering="crispEdges"
    >
      <rect width={lado} height={lado} fill="#fff" />
      {modulos.escuros.map(([x, y]) => (
        <rect
          key={`${x}-${y}`}
          x={x + borda}
          y={y + borda}
          width={1}
          height={1}
          fill="#111"
        />
      ))}
    </svg>
  );
};

type Situacao = "conectando" | "conectado" | "perdido" | "invalido";

/** Tela do celular: `?controle=<sala>`. */
export const TelaControle = ({ sala }: { sala: string }) => {
  const [situacao, setSituacao] = useState<Situacao>(
    salaValida(sala) ? "conectando" : "invalido",
  );
  const [estado, setEstado] = useState<EstadoControle | null>(null);
  const [verPassos, setVerPassos] = useState(false);
  const connRef = useRef<DataConnection | null>(null);
  const peerRef = useRef<Peer | null>(null);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    if (!salaValida(sala)) {
      return;
    }
    let ativo = true;
    setSituacao("conectando");
    import("peerjs").then(({ Peer }) => {
      if (!ativo) {
        return;
      }
      const peer = new Peer();
      peerRef.current = peer;
      peer.on("open", () => {
        const conn = peer.connect(idDoPeer(sala), { reliable: true });
        connRef.current = conn;
        conn.on("open", () => setSituacao("conectado"));
        conn.on("data", (dado) => {
          const e = lerEstado(dado);
          if (e) {
            setEstado(e);
          }
        });
        conn.on("close", () => setSituacao("perdido"));
      });
      peer.on("error", () => setSituacao("perdido"));
    });
    return () => {
      ativo = false;
      connRef.current?.close();
      peerRef.current?.destroy();
    };
  }, [sala, tentativa]);

  // tela apagou e voltou: reconecta
  useEffect(() => {
    const aoVoltar = () => {
      if (document.visibilityState === "visible" && !connRef.current?.open) {
        setTentativa((t) => t + 1);
      }
    };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => document.removeEventListener("visibilitychange", aoVoltar);
  }, []);

  const enviar = (cmd: ComandoControle) => {
    if (connRef.current?.open) {
      connRef.current.send(cmd);
      navigator.vibrate?.(15);
    }
  };

  if (situacao === "invalido") {
    return (
      <div className="lousa-controle">
        <p className="lousa-controle__aviso">Link de controle inválido.</p>
      </div>
    );
  }

  return (
    <div className="lousa-controle">
      <header className="lousa-controle__topo">
        <span className={`lousa-controle__luz is-${situacao}`} />
        <span>
          {situacao === "conectado"
            ? "Conectado"
            : situacao === "conectando"
            ? "Conectando…"
            : "Conexão perdida"}
        </span>
        {situacao === "perdido" && (
          <button type="button" onClick={() => setTentativa((t) => t + 1)}>
            Tentar de novo
          </button>
        )}
      </header>

      <div className="lousa-controle__info">
        {estado ? (
          <>
            <div className="lousa-controle__secao">{estado.secao}</div>
            <div className="lousa-controle__nome">{estado.nome}</div>
            <div className="lousa-controle__conta">
              {estado.passo + 1} / {estado.total}
            </div>
          </>
        ) : (
          <div className="lousa-controle__nome">Aguardando a apresentação…</div>
        )}
      </div>

      <div className="lousa-controle__setas">
        <button
          type="button"
          aria-label="Passo anterior"
          onClick={() => enviar({ tipo: "anterior" })}
        >
          ←
        </button>
        <button
          type="button"
          className="is-principal"
          aria-label="Próximo passo"
          onClick={() => enviar({ tipo: "proximo" })}
        >
          →
        </button>
      </div>

      <div className="lousa-controle__extras">
        <button
          type="button"
          aria-pressed={estado?.quadroInteiro}
          onClick={() => enviar({ tipo: "quadro" })}
        >
          Quadro inteiro
        </button>
        <button type="button" onClick={() => enviar({ tipo: "destaque" })}>
          Destaque
        </button>
        <button type="button" onClick={() => setVerPassos((v) => !v)}>
          Passos
        </button>
      </div>

      {verPassos && estado && (
        <ol className="lousa-controle__passos">
          {estado.passos.map((p, i) => (
            <li key={i}>
              <button
                type="button"
                className={i === estado.passo ? "is-atual" : ""}
                onClick={() => {
                  enviar({ tipo: "ir", passo: i });
                  setVerPassos(false);
                }}
              >
                <span>{i + 1}</span>
                <span>
                  {p.nome}
                  {p.secao && <small>{p.secao}</small>}
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
};
