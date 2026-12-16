import { useSyncExternalStore } from "react";

import {
  ConexaoReserva,
  assinar,
  publicar,
  topicoDoCelular,
  topicoDoPc,
} from "./canalReserva";
import { criarSala, idDoPeer, lerComando, salaValida } from "./controleRemoto";

import type { ComandoControle } from "./controleRemoto";
import type { DataConnection, Peer } from "peerjs";

/**
 * Vínculo do computador com um celular, no nível do app: a sala nasce na
 * tela inicial, fica guardada no navegador e sobrevive à troca de aula e à
 * entrada/saída da apresentação. Só um celular por vez, e só depois que o
 * computador aceita (os aceitos ficam lembrados neste navegador).
 */

const CHAVE_SALA = "lousa-vinculo-sala";
const CHAVE_ACEITOS = "lousa-vinculo-aceitos";

export type StatusVinculo =
  | "desligado"
  | "abrindo"
  | "aguardando"
  | "conectado"
  | "erro";

export interface PedidoVinculo {
  id: string;
  aceitar: () => void;
  recusar: () => void;
}

interface Estado {
  sala: string | null;
  status: StatusVinculo;
  pedido: PedidoVinculo | null;
}

type Ouvinte = () => void;
type Manipulador = (cmd: ComandoControle) => void;

let estado: Estado = { sala: null, status: "desligado", pedido: null };
const ouvintes = new Set<Ouvinte>();
let peer: Peer | null = null;
let pararReserva: (() => void) | null = null;
const viaReserva = new Map<string, ConexaoReserva>();
let conexao: DataConnection | null = null;
let manipulador: Manipulador | null = null;
let ultimaMensagem: unknown = { tipo: "inicio" };
let fornecerAulas: () => Promise<unknown[]> = async () => [];

const mudar = (parcial: Partial<Estado>) => {
  estado = { ...estado, ...parcial };
  ouvintes.forEach((o) => o());
};

const lerAceitos = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE_ACEITOS) || "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
};

const lembrarAceito = (id: string) => {
  const lista = [id, ...lerAceitos().filter((x) => x !== id)].slice(0, 5);
  try {
    localStorage.setItem(CHAVE_ACEITOS, JSON.stringify(lista));
  } catch {
    // sem localStorage: vai perguntar de novo
  }
};

const salaGuardada = (): string => {
  try {
    const s = localStorage.getItem(CHAVE_SALA);
    if (salaValida(s)) {
      return s;
    }
    const nova = criarSala();
    localStorage.setItem(CHAVE_SALA, nova);
    return nova;
  } catch {
    return criarSala();
  }
};

const enviar = (dado: unknown) => {
  if (conexao?.open) {
    conexao.send(dado);
  }
};

const ativar = async (conn: DataConnection) => {
  conexao?.close();
  conexao = conn;
  mudar({ status: "conectado", pedido: null });
  conn.on("data", (dado) => {
    const cmd = lerComando(dado);
    if (cmd) {
      manipulador?.(cmd);
    }
  });
  conn.on("close", () => {
    if (conexao === conn) {
      conexao = null;
      mudar({ status: peer ? "aguardando" : "desligado" });
    }
  });
  enviar({ tipo: "aceito" });
  try {
    enviar({ tipo: "aulas", lista: await fornecerAulas() });
  } catch {
    // sem lista: o celular ainda controla a aula aberta
  }
  enviar(ultimaMensagem);
};

const aoConectar = (conn: DataConnection) => {
  conn.on("open", () => {
    // o celular manda um id fixo dele em `metadata`
    const id = String((conn.metadata as any)?.celular || conn.peer);
    if (lerAceitos().includes(id)) {
      ativar(conn);
      return;
    }
    if (estado.pedido) {
      conn.send({ tipo: "recusado" });
      conn.close();
      return;
    }
    mudar({
      pedido: {
        id,
        aceitar: () => {
          lembrarAceito(id);
          ativar(conn);
        },
        recusar: () => {
          conn.send({ tipo: "recusado" });
          setTimeout(() => conn.close(), 200);
          mudar({ pedido: null });
        },
      },
    });
  });
};

export const vinculo = {
  /** Abre (ou mantém) a sala. Pode ser chamado várias vezes. */
  async ligar() {
    if (peer) {
      return;
    }
    const sala = salaGuardada();
    mudar({ sala, status: "abrindo" });
    // reserva: celulares que não conseguem conexão direta falam pelo broker MQTT
    pararReserva?.();
    pararReserva = assinar(topicoDoPc(sala), ({ celular, dado }) => {
      const tipo = (dado as any)?.tipo;
      if (tipo === "ola") {
        viaReserva.get(celular)?.emitir("close");
        const conn = new ConexaoReserva(
          celular,
          (d) => publicar(topicoDoCelular(sala), { celular, dado: d }),
          () => viaReserva.delete(celular),
        );
        viaReserva.set(celular, conn);
        aoConectar(conn as unknown as DataConnection);
        conn.emitir("open");
      } else if (tipo === "tchau") {
        viaReserva.get(celular)?.emitir("close");
        viaReserva.delete(celular);
      } else {
        viaReserva.get(celular)?.emitir("data", dado);
      }
    });
    const { Peer } = await import("peerjs");
    const p = new Peer(idDoPeer(sala));
    peer = p;
    p.on("open", () => mudar({ status: conexao ? "conectado" : "aguardando" }));
    p.on("connection", aoConectar);
    p.on("disconnected", () => {
      if (peer === p && !p.destroyed) {
        p.reconnect();
      }
    });
    p.on("error", (err: any) => {
      // id preso no broker (outra guia ou recarga rápida): tenta de novo
      if (err?.type === "unavailable-id" && peer === p) {
        p.destroy();
        peer = null;
        setTimeout(() => vinculo.ligar(), 3000);
        return;
      }
      mudar({ status: "erro" });
    });
  },
  /** Fecha a sala e gera um QR novo (desvincula o celular). */
  novaSala() {
    conexao?.close();
    conexao = null;
    pararReserva?.();
    pararReserva = null;
    viaReserva.clear();
    peer?.destroy();
    peer = null;
    try {
      localStorage.removeItem(CHAVE_SALA);
      localStorage.removeItem(CHAVE_ACEITOS);
    } catch {
      // ignore
    }
    mudar({ sala: null, status: "desligado", pedido: null });
    vinculo.ligar();
  },
  /** Quem trata os comandos agora (apresentação ou app). Devolve o desfazer. */
  tratarComandos(fn: Manipulador) {
    const anterior = manipulador;
    manipulador = fn;
    return () => {
      if (manipulador === fn) {
        manipulador = anterior;
      }
    };
  },
  definirAulas(fn: () => Promise<unknown[]>) {
    fornecerAulas = fn;
  },
  /** Estado para o celular (passo atual, ou `{ tipo: "inicio" }`). */
  publicar(msg: unknown) {
    ultimaMensagem = msg;
    enviar(msg);
  },
  assinar(o: Ouvinte) {
    ouvintes.add(o);
    return () => ouvintes.delete(o);
  },
  ler: () => estado,
};

export const useVinculo = () =>
  useSyncExternalStore(vinculo.assinar, vinculo.ler, vinculo.ler);
