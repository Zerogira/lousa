import {
  newElement,
  newLinearElement,
  newTextElement,
} from "@excalidraw/element";

import type {
  ExcalidrawElement,
  FontFamilyValues,
} from "@excalidraw/element/types";
import type { LocalPoint, Radians } from "@excalidraw/math";

/**
 * Peças visuais prontas para inserir no editor: elementos Excalidraw comuns
 * (editáveis), com o mesmo visual do gerador de aulas (`gerar_aula.py`).
 */

export type TipoComponenteVisual =
  | "cartao"
  | "codigo"
  | "postit"
  | "tabela"
  | "grupo"
  | "tese";

export const COMPONENTES_VISUAIS: ReadonlyArray<{
  tipo: TipoComponenteVisual;
  rotulo: string;
}> = [
  { tipo: "cartao", rotulo: "Cartão" },
  { tipo: "codigo", rotulo: "Código" },
  { tipo: "postit", rotulo: "Post-it" },
  { tipo: "tabela", rotulo: "Tabela" },
  { tipo: "grupo", rotulo: "Grupo" },
  { tipo: "tese", rotulo: "Tese" },
];

const EXCALIFONT = 5 as FontFamilyValues;
const MONO = 3 as FontFamilyValues;
const GIZ = "#e9ecef";
const VERDE = "#69db7c";
const ESCURO = "#121417";

const genId = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID().replace(/-/g, "").slice(0, 16)
    : Math.random().toString(36).slice(2, 14);

interface Ctx {
  x: number;
  y: number;
  frameId: string | null;
  groupId: string;
  nome: string;
}

const retangulo = (
  c: Ctx,
  sufixo: string,
  dx: number,
  dy: number,
  w: number,
  h: number,
  o: Partial<Parameters<typeof newElement>[0]> = {},
) =>
  newElement({
    type: "rectangle",
    x: c.x + dx,
    y: c.y + dy,
    width: w,
    height: h,
    strokeColor: GIZ,
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 2,
    roughness: 1,
    roundness: { type: 3 },
    frameId: c.frameId,
    groupIds: [c.groupId],
    customData: { name: `${c.nome}-${sufixo}` },
    ...o,
  } as Parameters<typeof newElement>[0]);

const texto = (
  c: Ctx,
  sufixo: string,
  t: string,
  dx: number,
  dy: number,
  o: {
    size?: number;
    cor?: string;
    font?: FontFamilyValues;
    align?: "left" | "center";
    angle?: number;
  } = {},
) =>
  newTextElement({
    text: t,
    x: c.x + dx,
    y: c.y + dy,
    fontSize: o.size ?? 24,
    fontFamily: o.font ?? EXCALIFONT,
    strokeColor: o.cor ?? GIZ,
    textAlign: o.align ?? "left",
    frameId: c.frameId,
    groupIds: [c.groupId],
    angle: (o.angle ?? 0) as Radians,
    customData: { name: `${c.nome}-${sufixo}` },
  } as Parameters<typeof newTextElement>[0]);

const linha = (
  c: Ctx,
  sufixo: string,
  dx: number,
  dy: number,
  pontos: Array<[number, number]>,
  o: { cor?: string; fechada?: boolean; fundo?: string } = {},
) =>
  newLinearElement({
    type: "line",
    x: c.x + dx,
    y: c.y + dy,
    points: pontos as unknown as LocalPoint[],
    polygon: o.fechada ?? false,
    strokeColor: o.cor ?? GIZ,
    backgroundColor: o.fundo ?? "transparent",
    fillStyle: "solid",
    strokeWidth: 2,
    roughness: 1,
    frameId: c.frameId,
    groupIds: [c.groupId],
    customData: { name: `${c.nome}-${sufixo}` },
  } as Parameters<typeof newLinearElement>[0]);

const construtores: Record<
  TipoComponenteVisual,
  (c: Ctx) => ExcalidrawElement[]
> = {
  cartao: (c) => [
    retangulo(c, "box", 0, 0, 380, 190, {
      backgroundColor: "#1b2a22",
      fillStyle: "hachure",
      strokeColor: VERDE,
      roughness: 1.8,
    }),
    texto(c, "t", "Título", 24, 22, { size: 30, cor: VERDE }),
    texto(c, "sub", "Descrição curta\nda ideia", 24, 80, { size: 22 }),
  ],
  codigo: (c) => [
    retangulo(c, "box", 0, 0, 520, 280, {
      backgroundColor: "#0d1117",
      fillStyle: "solid",
      strokeColor: "#30363d",
    }),
    ...(
      [
        ["#ff5f56", 22],
        ["#ffbd2e", 46],
        ["#27c93f", 70],
      ] as const
    ).map(([cor, dx], i) =>
      newElement({
        type: "ellipse",
        x: c.x + dx,
        y: c.y + 16,
        width: 14,
        height: 14,
        strokeColor: cor,
        backgroundColor: cor,
        fillStyle: "solid",
        strokeWidth: 1,
        roughness: 0,
        frameId: c.frameId,
        groupIds: [c.groupId],
        customData: { name: `${c.nome}-dot${i}` },
      } as Parameters<typeof newElement>[0]),
    ),
    texto(c, "txt", "const x = 1;\nconsole.log(x);", 24, 56, {
      size: 22,
      font: MONO,
      cor: "#c9d1d9",
    }),
  ],
  postit: (c) => [
    retangulo(c, "box", 0, 0, 260, 220, {
      backgroundColor: "#ffe066",
      fillStyle: "solid",
      strokeColor: "#f59f00",
      roundness: null,
      angle: -0.05 as Radians,
    }),
    texto(c, "txt", "Ideia\nrápida", 28, 40, {
      size: 30,
      cor: ESCURO,
      angle: -0.05,
    }),
  ],
  tabela: (c) => [
    retangulo(c, "box", 0, 0, 560, 260, {
      backgroundColor: "#11161d",
      fillStyle: "solid",
      strokeColor: "#f59f00",
    }),
    texto(c, "t", "Comparativo", 24, 16, { size: 28, cor: "#ffc078" }),
    linha(c, "h", 0, 64, [
      [0, 0],
      [560, 0],
    ]),
    linha(c, "v", 280, 64, [
      [0, 0],
      [0, 196],
    ]),
    texto(c, "a", "Opção A\n• vantagem\n• custo", 24, 84, { size: 22 }),
    texto(c, "b", "Opção B\n• vantagem\n• custo", 304, 84, { size: 22 }),
  ],
  grupo: (c) => [
    retangulo(c, "box", 0, 0, 640, 360, {
      strokeStyle: "dashed",
      strokeColor: "#868e96",
      backgroundColor: "transparent",
    }),
    texto(c, "t", "GRUPO", 20, -34, { size: 22, cor: "#adb5bd" }),
  ],
  tese: (c) => [
    newElement({
      type: "ellipse",
      x: c.x,
      y: c.y,
      width: 520,
      height: 170,
      strokeColor: VERDE,
      backgroundColor: "transparent",
      fillStyle: "solid",
      strokeWidth: 3,
      roughness: 2,
      frameId: c.frameId,
      groupIds: [c.groupId],
      customData: { name: `${c.nome}-box` },
    } as Parameters<typeof newElement>[0]),
    texto(c, "txt", "A tese central\nem uma frase", 110, 48, {
      size: 30,
      cor: VERDE,
      align: "center",
    }),
  ],
};

/** Tamanho aproximado de cada peça (para centrar no ponto de inserção). */
export const TAMANHO_COMPONENTE: Record<
  TipoComponenteVisual,
  { w: number; h: number }
> = {
  cartao: { w: 380, h: 190 },
  codigo: { w: 520, h: 280 },
  postit: { w: 260, h: 220 },
  tabela: { w: 560, h: 260 },
  grupo: { w: 640, h: 360 },
  tese: { w: 520, h: 170 },
};

/**
 * Cria os elementos de uma peça, centrada em (`centroX`, `centroY`), num
 * único grupo e (se houver) dentro da moldura `frameId`.
 */
export const criarComponenteVisual = (
  tipo: TipoComponenteVisual,
  opcoes: { centroX: number; centroY: number; frameId?: string | null },
): ExcalidrawElement[] => {
  const { w, h } = TAMANHO_COMPONENTE[tipo];
  const pid = `${tipo}-${genId().slice(0, 6)}`;
  return construtores[tipo]({
    x: Math.round(opcoes.centroX - w / 2),
    y: Math.round(opcoes.centroY - h / 2),
    frameId: opcoes.frameId ?? null,
    groupId: `g-${pid}`,
    nome: pid,
  });
};
