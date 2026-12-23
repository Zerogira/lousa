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
import {
  type Previsao,
  criarSala,
  estadoAtrasado,
  idDoPeer,
  lerEstado,
  preverEstado,
  salaValida,
} from "./controleRemoto";
import { Icone } from "./iconesControle";
import { ModoAula } from "./ModoAula";

import "./TelaControle.scss";

import type { ComandoControle, EstadoControle } from "./controleRemoto";
import type { NomeIcone } from "./iconesControle";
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

const semAcento = (t: string) =>
  t
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

const Estado = ({
  icone,
  titulo,
  texto,
  pulsando,
  acao,
}: {
  icone: NomeIcone;
  titulo: string;
  texto?: string;
  pulsando?: boolean;
  acao?: () => void;
}) => (
  <div className="lousa-controle__estado">
    <div className={`lousa-controle__simbolo${pulsando ? " is-pulsando" : ""}`}>
      <Icone nome={icone} />
    </div>
    <h1>{titulo}</h1>
    {texto && <p>{texto}</p>}
    {acao && (
      <button type="button" onClick={acao}>
        Tentar de novo
      </button>
    )}
  </div>
);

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
  const previstoRef = useRef<Previsao | null>(null);
  const [aulas, setAulas] = useState<AulaDoCelular[]>([]);
  const [busca, setBusca] = useState("");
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
          if (e && !estadoAtrasado(previstoRef.current, e)) {
            previstoRef.current = null;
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
      // interface otimista: o espelho já vai para o passo, o computador confirma
      setEstado((atual) => {
        const previsto = atual && preverEstado(atual, cmd);
        if (!previsto || !atual) {
          return atual;
        }
        previstoRef.current = {
          de: atual.passo,
          para: previsto.passo,
          ate: Date.now() + 1500,
        };
        return previsto;
      });
      if (cmd.tipo !== "traco") {
        navigator.vibrate?.(15);
      }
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
        <Estado
          icone="recusado"
          titulo="Link de controle inválido"
          texto="Leia de novo o QR code da tela inicial do computador."
        />
      </div>
    );
  }

  const topo = (
    <header className="lousa-controle__topo" role="status">
      <span className={`lousa-controle__luz is-${situacao}`} />
      {situacao === "conectado"
        ? "Vinculado"
        : situacao === "esperando"
        ? "Aguardando"
        : situacao === "recusado"
        ? "Recusado"
        : situacao === "conectando"
        ? "Conectando"
        : "Reconectando"}
    </header>
  );

  const tentarDeNovo = () => setTentativa((t) => t + 1);

  if (situacao === "conectando" || situacao === "perdido") {
    return (
      <div className="lousa-controle">
        {topo}
        <Estado
          icone={demorou ? "semSinal" : "computador"}
          pulsando={!demorou}
          titulo={
            demorou
              ? "Não consegui falar com o computador"
              : "Conectando ao computador…"
          }
          texto={
            demorou
              ? "Confira se a Lousa está aberta nele e, se possível, ligue o celular no mesmo Wi-Fi."
              : undefined
          }
          acao={demorou ? tentarDeNovo : undefined}
        />
      </div>
    );
  }

  if (situacao === "esperando" || situacao === "recusado") {
    return (
      <div className="lousa-controle">
        {topo}
        {situacao === "esperando" ? (
          <Estado
            icone="computador"
            pulsando
            titulo="Toque em Aceitar no computador"
            texto="O pedido está aberto na tela dele."
          />
        ) : (
          <Estado
            icone="recusado"
            titulo="O computador recusou"
            texto="Se foi sem querer, peça de novo e aceite na tela dele."
            acao={tentarDeNovo}
          />
        )}
      </div>
    );
  }

  if (!estado) {
    const termo = semAcento(busca.trim());
    const visiveis = aulas.filter((a) => semAcento(a.title).includes(termo));
    return (
      <div className="lousa-controle">
        {topo}
        <div className="lousa-controle__lista">
          <h1>Escolha a aula</h1>
          {aulas.length > 6 && (
            <label className="lousa-controle__busca">
              <Icone nome="busca" />
              <input
                type="search"
                placeholder="Buscar aula"
                aria-label="Buscar aula"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
            </label>
          )}
          <ul className="lousa-controle__aulas">
            {visiveis.map((aula) => (
              <li key={aula.path}>
                <h2>{aula.title}</h2>
                {aula.passos ? <p>{aula.passos} passos</p> : null}
                <div className="lousa-controle__aula-acoes">
                  <button
                    type="button"
                    className="is-principal"
                    onClick={() => enviar({ tipo: "abrir", aula: aula.path })}
                  >
                    Apresentar
                  </button>
                  <button type="button" onClick={() => verAqui(aula)}>
                    Ver aqui
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {visiveis.length === 0 && (
            <p className="lousa-controle__vazio">
              {aulas.length
                ? "Nenhuma aula com esse nome."
                : "Carregando a lista…"}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="lousa-controle is-aula">
      {topo}
      <ModoAula estado={estado} enviar={enviar} />
    </div>
  );
};
