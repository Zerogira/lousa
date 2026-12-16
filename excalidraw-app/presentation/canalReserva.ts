/**
 * Reserva para quando a conexão direta (WebRTC) não abre, por exemplo com o
 * celular no 4G e o computador numa rede corporativa: as mensagens passam por
 * um broker MQTT público (WebSocket, sem conta). Cada sala usa dois tópicos:
 * `lousa/<sala>/pc` (celular → computador) e `lousa/<sala>/cel`
 * (computador → celulares; cada mensagem diz para quem é).
 * (O ntfy.sh foi descartado: recusa publicação vinda de outros sites.)
 *
 * `ConexaoReserva` imita o pedaço de `DataConnection` do PeerJS que o app usa
 * (`on`, `send`, `close`, `open`, `metadata`), para o resto do código não
 * precisar saber por onde a mensagem passou.
 */

// Brokers MQTT públicos (WebSocket seguro); o segundo só se o primeiro falhar.
export const BROKERS = [
  "wss://broker.emqx.io:8084/mqtt",
  "wss://broker.hivemq.com:8884/mqtt",
];

export const topicoDoPc = (sala: string) => `lousa/${sala}/pc`;
export const topicoDoCelular = (sala: string) => `lousa/${sala}/cel`;

type Evento = "open" | "data" | "close";

/** Envelope de cada mensagem no tópico. */
export interface Envelope {
  /** id do celular (de quem veio, ou para quem vai) */
  celular: string;
  dado: unknown;
}

/** Lê o envelope de uma mensagem; `null` se não for nosso. */
export const lerEnvelope = (bruto: string): Envelope | null => {
  try {
    const env = JSON.parse(bruto);
    return env && typeof env.celular === "string" && "dado" in env
      ? { celular: env.celular, dado: env.dado }
      : null;
  } catch {
    return null;
  }
};

// Um cliente por aba, aberto na primeira necessidade.
let cliente: Promise<import("mqtt").MqttClient> | null = null;
const ouvintes = new Map<string, Set<(env: Envelope) => void>>();

const conectar = (indice = 0): Promise<import("mqtt").MqttClient> =>
  import("mqtt").then(
    ({ default: mqtt }) =>
      new Promise((ok, falha) => {
        const c = mqtt.connect(BROKERS[indice], {
          reconnectPeriod: 2000,
          connectTimeout: 6000,
        });
        const t = window.setTimeout(() => {
          if (!c.connected && indice + 1 < BROKERS.length) {
            c.end(true);
            conectar(indice + 1).then(ok, falha);
          }
        }, 7000);
        c.once("connect", () => {
          window.clearTimeout(t);
          ok(c);
        });
        c.on("connect", () => {
          // reconectou: assina de novo
          ouvintes.forEach((_, topico) => c.subscribe(topico));
        });
        c.on("message", (topico, payload) => {
          const env = lerEnvelope(payload.toString());
          if (env) {
            ouvintes.get(topico)?.forEach((fn) => fn(env));
          }
        });
      }),
  );

const obterCliente = () => (cliente ??= conectar());

export const publicar = (topico: string, env: Envelope) => {
  obterCliente()
    .then((c) => c.publish(topico, JSON.stringify(env), { qos: 0 }))
    .catch(() => {});
};

/** Assina um tópico. Devolve a função que cancela. */
export const assinar = (
  topico: string,
  aoReceber: (env: Envelope) => void,
): (() => void) => {
  let lista = ouvintes.get(topico);
  if (!lista) {
    lista = new Set();
    ouvintes.set(topico, lista);
    obterCliente()
      .then((c) => c.subscribe(topico))
      .catch(() => {});
  }
  lista.add(aoReceber);
  return () => {
    lista!.delete(aoReceber);
    if (!lista!.size) {
      ouvintes.delete(topico);
      cliente?.then((c) => c.unsubscribe(topico)).catch(() => {});
    }
  };
};

/** Resolve quando a assinatura estiver pronta (ou desiste em 8 s). */
export const pronto = () =>
  Promise.race([
    obterCliente().then(() => undefined),
    new Promise<void>((ok) => window.setTimeout(ok, 8000)),
  ]);

export class ConexaoReserva {
  open = false;
  readonly metadata: { celular: string };
  readonly peer: string;
  private ouvintes: Record<Evento, ((d?: unknown) => void)[]> = {
    open: [],
    data: [],
    close: [],
  };

  constructor(
    celular: string,
    private readonly enviarFn: (dado: unknown) => void,
    private readonly aoFechar?: () => void,
  ) {
    this.metadata = { celular };
    this.peer = `reserva:${celular}`;
  }

  on(evento: Evento, fn: (d?: any) => void) {
    this.ouvintes[evento].push(fn);
    return this;
  }

  emitir(evento: Evento, d?: unknown) {
    if (evento === "open") {
      this.open = true;
    }
    if (evento === "close") {
      if (!this.open) {
        return;
      }
      this.open = false;
    }
    this.ouvintes[evento].forEach((fn) => fn(d));
  }

  send(dado: unknown) {
    if (this.open) {
      this.enviarFn(dado);
    }
  }

  close() {
    if (this.open) {
      this.enviarFn({ tipo: "tchau" });
    }
    this.emitir("close");
    this.aoFechar?.();
  }
}
