/**
 * Controle da apresentação pelo celular (PeerJS). Aqui ficam só as partes
 * puras: sala, link, mensagens e validação. A conexão mora em
 * `useControleRemoto.ts` e a tela do celular em `TelaControle.tsx`.
 */
import { CORES_CANETA, distanciaPontoSegmento } from "./efeitos/caneta";

/** Prefixo dos ids no broker público do PeerJS (evita colidir com outros apps). */
export const PREFIXO_PEER = "lousa-ctrl-";

export type ComandoControle =
  | { tipo: "proximo" }
  | { tipo: "anterior" }
  | { tipo: "ir"; passo: number }
  | { tipo: "quadro" }
  | { tipo: "destaque" }
  | { tipo: "fim" }
  | { tipo: "abrir"; aula: string }
  | { tipo: "sair" }
  | TracoCelular
  | { tipo: "apagar-tracos" };

/** Rabisco do celular: pontos `[x0,y0,x1,y1,…]` em coordenadas da cena. */
export interface TracoCelular {
  tipo: "traco";
  id: string;
  cor: string;
  largura: number;
  pontos: number[];
  /** traço grande demais vai em várias mensagens com o mesmo `id` */
  parte?: number;
}

/** Máximo de números por mensagem (a reserva só aceita mensagens pequenas). */
export const MAX_PONTOS_TRACO = 2000;

export interface EstadoControle {
  tipo: "estado";
  passo: number;
  total: number;
  nome: string;
  secao: string;
  quadroInteiro: boolean;
  passos: { nome: string; secao: string }[];
  /** caminho da aula no site (`aulas/`), ou `null` se não estiver lá */
  aula: string | null;
  camera: CameraEspelho | null;
  destaque: boolean;
  /** peças do passo ainda não reveladas (modo "revelar por clique") */
  ocultos: string[];
}

/** Centro da vista (na cena), zoom e tamanho da tela do computador. */
export interface CameraEspelho {
  x: number;
  y: number;
  zoom: number;
  w: number;
  h: number;
}

/** Só caminho relativo de aula: nada de URL nem subir pasta. */
export const aulaDoSite = (aula: unknown): string | null =>
  typeof aula === "string" &&
  /\.excalidraw(\.md)?$/.test(aula) &&
  !aula.includes("..") &&
  !/^[a-z]+:|^\//i.test(aula)
    ? aula
    : null;

const arredondar = (v: number, casas = 1) =>
  Math.round(v * 10 ** casas) / 10 ** casas;

export const centroDaCamera = (
  cam: { scrollX: number; scrollY: number; zoom: number },
  w: number,
  h: number,
): CameraEspelho => ({
  x: arredondar(w / (2 * cam.zoom) - cam.scrollX),
  y: arredondar(h / (2 * cam.zoom) - cam.scrollY),
  zoom: arredondar(cam.zoom, 4),
  w: Math.round(w),
  h: Math.round(h),
});

/** Câmera do celular que mostra pelo menos o que o computador mostra. */
export const cameraDoEspelho = (cam: CameraEspelho, w: number, h: number) => {
  const zoom = cam.zoom * Math.min(w / cam.w, h / cam.h);
  return {
    zoom,
    scrollX: w / (2 * zoom) - cam.x,
    scrollY: h / (2 * zoom) - cam.y,
  };
};

const lerCamera = (dado: unknown): CameraEspelho | null => {
  const c = (dado ?? {}) as Record<string, unknown>;
  const numeros = [c.x, c.y, c.zoom, c.w, c.h];
  if (!numeros.every((n) => Number.isFinite(n))) {
    return null;
  }
  const [x, y, zoom, w, h] = numeros as number[];
  return zoom > 0 && w > 0 && h > 0 ? { x, y, zoom, w, h } : null;
};

const ALFABETO = "abcdefghjkmnpqrstuvwxyz23456789";

/** Código de sala curto e difícil de adivinhar (10 caracteres, ~49 bits). */
export const criarSala = (
  aleatorio: (n: number) => Uint8Array = (n) => {
    // usa o próprio array: há ambientes em que a função não o devolve
    const bytes = new Uint8Array(n);
    crypto.getRandomValues(bytes);
    return bytes;
  },
): string =>
  Array.from(aleatorio(10), (b) => ALFABETO[b % ALFABETO.length]).join("");

export const salaValida = (sala: unknown): sala is string =>
  typeof sala === "string" && /^[a-z0-9]{6,32}$/.test(sala);

export const idDoPeer = (sala: string) => `${PREFIXO_PEER}${sala}`;

/** Site público: o celular não alcança `localhost`, então o QR aponta para cá. */
export const SITE_PUBLICO = "https://zerogira.github.io/lousa/";

const ehLocal = (origin: string) =>
  /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin);

/** Link que o celular abre (`?controle=`); em localhost usa o site público. */
export const linkDoControle = (
  sala: string,
  local: Pick<Location, "origin" | "pathname"> = window.location,
) =>
  ehLocal(local.origin)
    ? `${SITE_PUBLICO}?controle=${sala}`
    : `${local.origin}${local.pathname}?controle=${sala}`;

/** Aceita só comandos conhecidos; qualquer outra coisa é ignorada. */
export const lerComando = (dado: unknown): ComandoControle | null => {
  if (!dado || typeof dado !== "object") {
    return null;
  }
  const { tipo, passo } = dado as Record<string, unknown>;
  switch (tipo) {
    case "proximo":
    case "anterior":
    case "quadro":
    case "destaque":
    case "fim":
    case "sair":
    case "apagar-tracos":
      return { tipo };
    case "traco": {
      const { id, cor, largura, pontos, parte } = dado as Record<
        string,
        unknown
      >;
      return typeof id === "string" &&
        /^[a-z0-9-]{1,40}$/.test(id) &&
        CORES_CANETA.some((c) => c.hex === cor) &&
        typeof largura === "number" &&
        largura >= 1 &&
        largura <= 12 &&
        Array.isArray(pontos) &&
        pontos.length >= 2 &&
        pontos.length <= MAX_PONTOS_TRACO &&
        pontos.length % 2 === 0 &&
        pontos.every((n) => Number.isFinite(n)) &&
        (parte === undefined || Number.isInteger(parte))
        ? {
            tipo,
            id,
            cor: cor as string,
            largura,
            pontos: pontos as number[],
            ...(parte === undefined ? {} : { parte: parte as number }),
          }
        : null;
    }
    case "abrir": {
      const aula = aulaDoSite((dado as Record<string, unknown>).aula);
      return aula ? { tipo, aula } : null;
    }
    case "ir":
      return typeof passo === "number" && Number.isInteger(passo) && passo >= 0
        ? { tipo, passo }
        : null;
    default:
      return null;
  }
};

export const lerEstado = (dado: unknown): EstadoControle | null => {
  if (!dado || typeof dado !== "object") {
    return null;
  }
  const d = dado as Record<string, unknown>;
  if (
    d.tipo !== "estado" ||
    typeof d.passo !== "number" ||
    typeof d.total !== "number" ||
    !Array.isArray(d.passos)
  ) {
    return null;
  }
  return {
    tipo: "estado",
    passo: d.passo,
    total: d.total,
    nome: String(d.nome ?? ""),
    secao: String(d.secao ?? ""),
    quadroInteiro: !!d.quadroInteiro,
    passos: d.passos.map((p: any) => ({
      nome: String(p?.nome ?? ""),
      secao: String(p?.secao ?? ""),
    })),
    aula: aulaDoSite(d.aula),
    camera: lerCamera(d.camera),
    destaque: !!d.destaque,
    ocultos: Array.isArray(d.ocultos)
      ? d.ocultos.filter((x): x is string => typeof x === "string")
      : [],
  };
};

/** "02 - Seção > Passo" (nome da moldura) → { secao, nome }. */
export const partesDoNome = (
  nomeMoldura: string | null | undefined,
): { secao: string; nome: string } => {
  const semNumero = (nomeMoldura ?? "").replace(/^\d+\s*-\s*/, "");
  const i = semNumero.indexOf(" > ");
  return i >= 0
    ? { secao: semNumero.slice(0, i), nome: semNumero.slice(i + 3) }
    : { secao: "", nome: semNumero };
};

/**
 * Deslize horizontal rápido no celular: -1 (voltar), 1 (avançar) ou 0.
 * Arrasto lento ou vertical continua sendo movimento do quadro.
 */
export const passoDoDeslize = (dx: number, dy: number, ms: number): number => {
  if (ms > 450 || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) {
    return 0;
  }
  return dx < 0 ? 1 : -1;
};

/** Ramer–Douglas–Peucker: tira os pontos que quase não mudam a linha. */
export const simplificar = (
  pontos: [number, number][],
  tolerancia: number,
): [number, number][] => {
  if (pontos.length < 3) {
    return pontos;
  }
  const manter = new Set([0, pontos.length - 1]);
  const pilha: [number, number][] = [[0, pontos.length - 1]];
  while (pilha.length) {
    const [ini, fim] = pilha.pop()!;
    let longe = 0;
    let indice = 0;
    for (let i = ini + 1; i < fim; i++) {
      const d = distanciaPontoSegmento(
        ...pontos[i],
        ...pontos[ini],
        ...pontos[fim],
      );
      if (d > longe) {
        longe = d;
        indice = i;
      }
    }
    if (longe > tolerancia) {
      manter.add(indice);
      pilha.push([ini, indice], [indice, fim]);
    }
  }
  return pontos.filter((_, i) => manter.has(i));
};

/** Um traço (já na cena) → uma ou mais mensagens pequenas. */
export const mensagensDoTraco = (
  traco: { id: string; cor: string; largura: number },
  pontos: [number, number][],
): TracoCelular[] => {
  const porParte = MAX_PONTOS_TRACO / 2;
  const partes: TracoCelular[] = [];
  // cada parte repete o último ponto da anterior, para a linha não partir
  for (let i = 0; i === 0 || i < pontos.length - 1; i += porParte - 1) {
    partes.push({
      tipo: "traco",
      ...traco,
      parte: partes.length,
      pontos: pontos
        .slice(i, i + porParte)
        .flatMap(([x, y]) => [arredondar(x), arredondar(y)]),
    });
  }
  return partes;
};

/**
 * Interface otimista: o passo que o computador vai mostrar depois do comando,
 * para o celular trocar o espelho no toque. `null` quando não dá para prever
 * (passo com itens ainda escondidos: o "próximo" revela em vez de avançar;
 * quadro inteiro; fora dos limites).
 */
export const preverEstado = (
  atual: EstadoControle,
  cmd: ComandoControle,
): EstadoControle | null => {
  if (atual.quadroInteiro) {
    return null;
  }
  let passo: number;
  if (cmd.tipo === "proximo") {
    if (atual.ocultos.length) {
      return null;
    }
    passo = atual.passo + 1;
  } else if (cmd.tipo === "anterior") {
    passo = atual.passo - 1;
  } else if (cmd.tipo === "ir") {
    passo = cmd.passo;
  } else {
    return null;
  }
  if (passo === atual.passo || passo < 0 || passo >= atual.total) {
    return null;
  }
  const info = atual.passos[passo];
  return {
    ...atual,
    passo,
    nome: info?.nome ?? atual.nome,
    secao: info?.secao ?? atual.secao,
    // sem câmera: o espelho enquadra o passo inteiro até a do computador chegar
    camera: null,
    ocultos: [],
  };
};

export interface Previsao {
  de: number;
  para: number;
  ate: number;
}

/** Estado velho (ainda do passo de antes) que chegou depois da previsão. */
export const estadoAtrasado = (
  previsao: Previsao | null,
  chegou: EstadoControle,
  agora = Date.now(),
) => !!previsao && agora < previsao.ate && chegou.passo === previsao.de;
