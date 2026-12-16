import { useCallback, useEffect, useRef, useState } from "react";

import { criarSala, idDoPeer, lerComando } from "./controleRemoto";

import type { ComandoControle, EstadoControle } from "./controleRemoto";
import type { DataConnection, Peer } from "peerjs";

export type StatusControle =
  | "desligado"
  | "abrindo"
  | "aguardando"
  | "conectado"
  | "erro";

/**
 * Lado do computador: abre uma sala no PeerJS, aceita **um** celular por vez,
 * repassa os comandos e devolve o estado da apresentação a cada mudança.
 */
export const useControleRemoto = (
  estado: EstadoControle,
  aoComandar: (cmd: ComandoControle) => void,
) => {
  const [sala, setSala] = useState<string | null>(null);
  const [status, setStatus] = useState<StatusControle>("desligado");
  const peerRef = useRef<Peer | null>(null);
  const connRef = useRef<DataConnection | null>(null);
  const comandarRef = useRef(aoComandar);
  comandarRef.current = aoComandar;
  const estadoRef = useRef(estado);
  estadoRef.current = estado;

  const desligar = useCallback(() => {
    connRef.current?.close();
    connRef.current = null;
    peerRef.current?.destroy();
    peerRef.current = null;
    setSala(null);
    setStatus("desligado");
  }, []);

  const ligar = useCallback(async () => {
    if (peerRef.current) {
      return;
    }
    const nova = criarSala();
    setSala(nova);
    setStatus("abrindo");
    const { Peer } = await import("peerjs");
    const peer = new Peer(idDoPeer(nova));
    peerRef.current = peer;
    peer.on("open", () => setStatus("aguardando"));
    peer.on("error", () => setStatus("erro"));
    // o broker caiu (ex.: Wi-Fi trocou): tenta voltar com a mesma sala
    peer.on("disconnected", () => {
      if (peerRef.current === peer && !peer.destroyed) {
        peer.reconnect();
      }
    });
    peer.on("connection", (conn) => {
      if (connRef.current?.open) {
        // já há um controle: recusa o segundo
        conn.on("open", () => conn.close());
        return;
      }
      connRef.current = conn;
      conn.on("open", () => {
        setStatus("conectado");
        conn.send(estadoRef.current);
      });
      conn.on("data", (dado) => {
        const cmd = lerComando(dado);
        if (cmd) {
          comandarRef.current(cmd);
        }
      });
      conn.on("close", () => {
        if (connRef.current === conn) {
          connRef.current = null;
          setStatus(peerRef.current ? "aguardando" : "desligado");
        }
      });
    });
  }, []);

  // manda o estado ao celular sempre que o passo/modo muda
  useEffect(() => {
    if (connRef.current?.open) {
      connRef.current.send(estado);
    }
  }, [estado]);

  // sair da apresentação fecha a sala
  useEffect(() => desligar, [desligar]);

  return { sala, status, ligar, desligar };
};
