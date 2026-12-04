/**
 * Temas da lousa: cor de fundo, pontos da grade pontilhada e cor de destaque
 * da interface. A cor de destaque vira variável CSS (`--lousa-accent`), então
 * toda a interface acompanha a troca de tema na hora.
 */

export type TemaId = "lousa" | "estudio" | "readme";

export interface TemaLousa {
  id: TemaId;
  nome: string;
  /** fundo do quadro */
  fundo: string;
  /** cor dos pontos da grade (rgba) */
  ponto: string;
  /** cor de destaque da interface (texto, bordas, passo atual) */
  destaque: string;
  /** destaque em "r, g, b", para compor rgba(var(--lousa-accent-rgb), a) */
  destaqueRgb: string;
}

export const TEMAS: readonly TemaLousa[] = [
  {
    id: "lousa",
    nome: "Lousa",
    fundo: "#090e0b",
    ponto: "rgba(105, 219, 124, 0.12)",
    destaque: "#69db7c",
    destaqueRgb: "105, 219, 124",
  },
  {
    id: "estudio",
    nome: "Estúdio",
    fundo: "#0c0c0e",
    ponto: "rgba(255, 255, 255, 0.08)",
    destaque: "#f1f3f5",
    destaqueRgb: "241, 243, 245",
  },
  {
    id: "readme",
    nome: "Readme",
    fundo: "#0d1117",
    ponto: "rgba(148, 163, 184, 0.12)",
    destaque: "#58a6ff",
    destaqueRgb: "88, 166, 255",
  },
];

export const TEMA_PADRAO: TemaId = "lousa";

export const ehTemaId = (valor: unknown): valor is TemaId =>
  TEMAS.some((t) => t.id === valor);

export const obterTema = (id?: string | null): TemaLousa =>
  TEMAS.find((t) => t.id === id) ?? TEMAS[0];

/** Próximo tema do ciclo Lousa → Estúdio → Readme → Lousa. */
export const proximoTema = (id: TemaId): TemaId => {
  const idx = TEMAS.findIndex((t) => t.id === id);
  return TEMAS[(idx + 1) % TEMAS.length].id;
};

export const variaveisCssDoTema = (
  tema: TemaLousa,
): Record<string, string> => ({
  "--lousa-fundo": tema.fundo,
  "--lousa-ponto": tema.ponto,
  "--lousa-accent": tema.destaque,
  "--lousa-accent-rgb": tema.destaqueRgb,
});

/** Aplica o tema na interface toda (variáveis CSS no `:root`). */
export const aplicarTemaNoDocumento = (
  tema: TemaLousa,
  raiz: HTMLElement | undefined = typeof document !== "undefined"
    ? document.documentElement
    : undefined,
) => {
  if (!raiz) {
    return;
  }
  for (const [nome, valor] of Object.entries(variaveisCssDoTema(tema))) {
    raiz.style.setProperty(nome, valor);
  }
  raiz.dataset.lousaTema = tema.id;
};

const ESPACO_PONTOS = 40;

/**
 * Estilo CSS da grade pontilhada acompanhando a câmera (`scrollX`, `scrollY`
 * e `zoom` do Excalidraw): os pontos ficam fixos na cena e andam com o pan e
 * o zoom.
 */
export const estiloPontilhado = (
  tema: TemaLousa,
  scrollX: number,
  scrollY: number,
  zoom: number,
): {
  backgroundImage: string;
  backgroundSize: string;
  backgroundPosition: string;
} => {
  const z = zoom > 0 ? zoom : 1;
  const passo = ESPACO_PONTOS * z;
  const raio = Math.min(2.4, Math.max(0.8, 1.4 * z));
  // o ponto fica no centro do ladrilho: desloca meio ladrilho
  const mod = (v: number) => ((v % passo) + passo) % passo;
  const posX = mod(scrollX * z - passo / 2);
  const posY = mod(scrollY * z - passo / 2);
  return {
    backgroundImage: `radial-gradient(circle at center, ${
      tema.ponto
    } ${raio}px, transparent ${raio + 0.6}px)`,
    backgroundSize: `${passo}px ${passo}px`,
    backgroundPosition: `${posX}px ${posY}px`,
  };
};
