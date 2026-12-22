/**
 * Controle da apresentação pelo celular (PeerJS). Aqui ficam só as partes
 * puras: sala, link, mensagens e validação. A conexão mora em
 * `useControleRemoto.ts` e a tela do celular em `TelaControle.tsx`.
 */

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
  | { tipo: "sair" };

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
  aleatorio: (n: number) => Uint8Array = (n) =>
    crypto.getRandomValues(new Uint8Array(n)),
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
      return { tipo };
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
