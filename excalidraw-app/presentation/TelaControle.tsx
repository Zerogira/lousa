import qrcode from "qrcode-generator";
import { useEffect, useMemo, useRef, useState } from "react";

import {
  ConexaoReserva,
  assinar,
  pronto,
  publicar,
  topicoDoCelular,
  topicoDoPc,
} from "./canalReserva";
import { criarSala, idDoPeer, lerEstado, salaValida } from "./controleRemoto";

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

type Situacao =
  | "conectando"
  | "esperando"
  | "conectado"
  | "recusado"
  | "perdido"
  | "invalido";

interface AulaDoCelular {
  path: string;
  title: string;
  passos?: number;
}

/** Id fixo deste celular: o computador lembra quem já aceitou. */
const idDoCelular = (): string => {
  try {
    const guardado = localStorage.getItem("lousa-celular-id");
    if (guardado) {
      return guardado;
    }
    const novo = criarSala();
    localStorage.setItem("lousa-celular-id", novo);
    return novo;
  } catch {
    return criarSala();
  }
};

/** Tela do celular: `?controle=<sala>`. */
export const TelaControle = ({ sala }: { sala: string }) => {
  const [situacao, setSituacao] = useState<Situacao>(
    salaValida(sala) ? "conectando" : "invalido",
  );
  const [estado, setEstado] = useState<EstadoControle | null>(null);
  const [aulas, setAulas] = useState<AulaDoCelular[]>([]);
  const [verPassos, setVerPassos] = useState(false);
  const connRef = useRef<DataConnection | null>(null);
  const peerRef = useRef<Peer | null>(null);
  const [tentativa, setTentativa] = useState(0);
  // sem conectar em 12 s: provavelmente redes diferentes bloqueando a conexão direta
  const [demorou, setDemorou] = useState(false);
  useEffect(() => {
    if (situacao !== "conectando" && situacao !== "perdido") {
      setDemorou(false);
      return;
    }
    const id = window.setTimeout(() => setDemorou(true), 12000);
    return () => window.clearTimeout(id);
  }, [situacao]);
  const situacaoRef = useRef(situacao);
  situacaoRef.current = situacao;

  useEffect(() => {
    if (!salaValida(sala)) {
      return;
    }
    let ativo = true;
    let pararReserva: (() => void) | null = null;
    let usandoReserva = false;
    setSituacao("conectando");

    // mesmas mensagens, venham pela conexão direta ou pela reserva
    const ligarConexao = (conn: {
      on: (ev: any, fn: (d?: any) => void) => unknown;
    }) => {
      conn.on("open", () => setSituacao("esperando"));
      conn.on("data", (dado: any) => {
        if (dado?.tipo === "aceito") {
          setSituacao("conectado");
        } else if (dado?.tipo === "recusado") {
          setSituacao("recusado");
        } else if (dado?.tipo === "inicio") {
          setEstado(null);
        } else if (dado?.tipo === "aulas" && Array.isArray(dado.lista)) {
          setAulas(
            dado.lista
              .filter((a: any) => typeof a?.path === "string")
              .map((a: any) => ({
                path: a.path,
                title: String(a.title || a.path),
                passos: typeof a.passos === "number" ? a.passos : undefined,
              })),
          );
        } else {
          const e = lerEstado(dado);
          if (e) {
            setEstado(e);
          }
        }
      });
      conn.on("close", () => {
        if (situacaoRef.current !== "recusado" && ativo) {
          setSituacao("perdido");
          // tenta voltar sozinho (computador recarregou, Wi-Fi oscilou)
          window.setTimeout(() => {
            if (ativo) {
              setTentativa((t) => t + 1);
            }
          }, 2500);
        }
      });
    };

    // Reserva: redes diferentes costumam barrar a conexão direta
    const usarReserva = () => {
      if (usandoReserva || !ativo) {
        return;
      }
      usandoReserva = true;
      peerRef.current?.destroy();
      const eu = idDoCelular();
      const conn = new ConexaoReserva(eu, (dado) =>
        publicar(topicoDoPc(sala), { celular: eu, dado }),
      );
      connRef.current = conn as unknown as DataConnection;
      ligarConexao(conn);
      pararReserva = assinar(topicoDoCelular(sala), (env) => {
        if (env.celular !== eu) {
          return;
        }
        if ((env.dado as any)?.tipo === "tchau") {
          conn.emitir("close");
        } else {
          conn.emitir("data", env.dado);
        }
      });
      conn.emitir("open");
      // se apresenta quando o broker estiver conectado
      pronto().then(() => conn.send({ tipo: "ola" }));
    };
    // `&via=reserva` força a reserva (teste ou rede que nunca abre direto)
    if (new URLSearchParams(window.location.search).get("via") === "reserva") {
      usarReserva();
    }
    const reserva = window.setTimeout(() => {
      if (!connRef.current?.open) {
        usarReserva();
      }
    }, 6000);

    import("peerjs").then(({ Peer }) => {
      if (!ativo || usandoReserva) {
        return;
      }
      const peer = new Peer();
      peerRef.current = peer;
      peer.on("open", () => {
        if (usandoReserva) {
          return;
        }
        const conn = peer.connect(idDoPeer(sala), {
          reliable: true,
          metadata: { celular: idDoCelular() },
        });
        connRef.current = conn;
        ligarConexao(conn);
      });
      peer.on("error", () => usarReserva());
    });
    return () => {
      ativo = false;
      window.clearTimeout(reserva);
      connRef.current?.close();
      peerRef.current?.destroy();
      pararReserva?.();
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

  const verAqui = (aula: AulaDoCelular) => {
    window.location.href = `${
      window.location.pathname
    }?aula=${encodeURIComponent(aula.path)}&apresentar`;
  };

  if (situacao === "invalido") {
    return (
      <div className="lousa-controle">
        <p className="lousa-controle__aviso">Link de controle inválido.</p>
      </div>
    );
  }

  const topo = (
    <header className="lousa-controle__topo">
      <span className={`lousa-controle__luz is-${situacao}`} />
      <span>
        {situacao === "conectado"
          ? "Vinculado"
          : situacao === "esperando"
          ? "Aguardando o computador…"
          : situacao === "recusado"
          ? "O computador recusou"
          : situacao === "conectando"
          ? "Conectando…"
          : "Reconectando…"}
      </span>
      {estado && (
        <button type="button" onClick={() => enviar({ tipo: "sair" })}>
          Trocar aula
        </button>
      )}
    </header>
  );

  if (situacao === "conectando" || situacao === "perdido") {
    return (
      <div className="lousa-controle">
        {topo}
        <p className="lousa-controle__aviso">
          {demorou
            ? "Não consegui falar com o computador. Confira se a Lousa está aberta nele e, se possível, ligue o celular no mesmo Wi-Fi."
            : "Conectando ao computador…"}
        </p>
      </div>
    );
  }

  if (situacao === "esperando" || situacao === "recusado") {
    return (
      <div className="lousa-controle">
        {topo}
        <p className="lousa-controle__aviso">
          {situacao === "esperando"
            ? "Toque em Aceitar na tela do computador."
            : "Peça para aceitar e leia o QR code de novo."}
        </p>
      </div>
    );
  }

  if (!estado) {
    return (
      <div className="lousa-controle">
        {topo}
        <div className="lousa-controle__info">
          <div className="lousa-controle__nome">Escolha a aula</div>
        </div>
        <ul className="lousa-controle__aulas">
          {aulas.map((aula) => (
            <li key={aula.path}>
              <div className="lousa-controle__aula-nome">
                {aula.title}
                {aula.passos ? <small>{aula.passos} passos</small> : null}
              </div>
              <div className="lousa-controle__aula-acoes">
                <button
                  type="button"
                  className="is-principal"
                  disabled={situacao !== "conectado"}
                  onClick={() => enviar({ tipo: "abrir", aula: aula.path })}
                >
                  Apresentar no computador
                </button>
                <button type="button" onClick={() => verAqui(aula)}>
                  Ver aqui
                </button>
              </div>
            </li>
          ))}
          {aulas.length === 0 && (
            <li className="lousa-controle__aviso">Carregando a lista…</li>
          )}
        </ul>
      </div>
    );
  }

  return (
    <div className="lousa-controle">
      {topo}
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
