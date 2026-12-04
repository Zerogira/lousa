import type {
  ExcalidrawElement,
  ExcalidrawFrameElement,
} from "@excalidraw/element/types";

import { aplicarFocoNoPasso, calcularCaixaCameraPasso } from "./linhaDoTempo";

import type { CaixaCamera } from "./linhaDoTempo";

/**
 * Modo fluxograma contínuo: a aula inteira vive num único quadro (uma
 * moldura-raiz com `customData.lousa.modo = "fluxograma"`). Cada peça traz
 * `customData.passo = N`, o passo em que ela passa a existir. A apresentação
 * revela as peças passo a passo no mesmo quadro e a câmera enquadra o grupo
 * de peças do passo atual.
 *
 * Para reaproveitar toda a máquina de passos da apresentação, `expandirFluxograma`
 * transforma a moldura-raiz em uma moldura virtual por passo, na mesma posição,
 * cada uma com as peças reveladas até aquele passo.
 */

export const MODO_FLUXOGRAMA = "fluxograma";
/** Opacidade (%) dos passos já mostrados quando o destaque está ligado. */
export const OPACIDADE_PASSOS_ANTERIORES = 16;
/** Passos com poucas peças não podem dar zoom exagerado. */
export const ZOOM_MAXIMO_FLUXOGRAMA = 1.15;
export const MARGEM_CAMERA_FLUXOGRAMA = 120;

export interface PassoFluxograma {
  nome: string;
  secao?: string;
  icone?: string;
  camera?: Record<string, any>;
  giz?: boolean;
  animacao?: Record<string, any>;
  foco?: unknown;
}

type LousaFluxo = {
  modo?: string;
  passos?: PassoFluxograma[];
  passoFluxograma?: number;
  passo?: PassoFluxograma;
};

const lousaDe = (frame: {
  customData?: Record<string, any>;
}): LousaFluxo | undefined => frame.customData?.lousa as LousaFluxo | undefined;

export const ehMolduraRaizFluxograma = (
  el: ExcalidrawElement | ExcalidrawFrameElement,
): boolean =>
  el.type === "frame" &&
  !el.isDeleted &&
  lousaDe(el)?.modo === MODO_FLUXOGRAMA &&
  typeof lousaDe(el)?.passoFluxograma !== "number";

/** A aula é um fluxograma contínuo (e não molduras clássicas)? */
export const detectarModoFluxograma = (
  elements: readonly ExcalidrawElement[],
): boolean => elements.some(ehMolduraRaizFluxograma);

/** Moldura virtual de um passo de fluxograma? */
export const ehMolduraDePassoFluxograma = (frame: {
  customData?: Record<string, any>;
}): boolean => typeof lousaDe(frame)?.passoFluxograma === "number";

/** Passo em que a peça passa a existir (0 quando não informado). */
export const passoDaPeca = (el: ExcalidrawElement): number => {
  const p = el.customData?.passo;
  return typeof p === "number" && Number.isFinite(p) && p >= 0
    ? Math.floor(p)
    : 0;
};

/** Escurece os passos anteriores ao atual (destaque ligado). */
export const aplicarDestaqueFluxograma = (
  elements: readonly ExcalidrawElement[],
  passoIdx: number,
  destaqueAtivo: boolean,
): ExcalidrawElement[] => {
  if (!destaqueAtivo) {
    return elements.slice();
  }
  return elements.map((el) =>
    passoDaPeca(el) < passoIdx
      ? {
          ...el,
          opacity: Math.round((el.opacity * OPACIDADE_PASSOS_ANTERIORES) / 100),
        }
      : el,
  );
};

export interface ElementosDoPasso {
  elementos: ExcalidrawElement[];
  /** ids das peças que entram neste passo (`passo === passoIdx`) */
  novos: Set<string>;
}

/**
 * Peças visíveis no passo `passoIdx`: oculta as de passos futuros, mantém as
 * do passo atual em 100% (e as marca como novas) e as anteriores em 100%
 * (destaque desligado) ou em 16% (destaque ligado).
 */
export const elementosAtePasso = (
  elements: readonly ExcalidrawElement[],
  passoIdx: number,
  destaqueAtivo: boolean,
): ElementosDoPasso => {
  const visiveis = elements.filter(
    (el) => !el.isDeleted && el.type !== "frame" && passoDaPeca(el) <= passoIdx,
  );
  const novos = new Set(
    visiveis.filter((el) => passoDaPeca(el) === passoIdx).map((el) => el.id),
  );
  return {
    elementos: aplicarDestaqueFluxograma(visiveis, passoIdx, destaqueAtivo),
    novos,
  };
};

const unirCaixas = (els: readonly ExcalidrawElement[]): CaixaCamera | null => {
  if (els.length === 0) {
    return null;
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const el of els) {
    minX = Math.min(minX, el.x);
    minY = Math.min(minY, el.y);
    maxX = Math.max(maxX, el.x + el.width);
    maxY = Math.max(maxY, el.y + el.height);
  }
  return {
    minX,
    minY,
    width: Math.max(maxX - minX, 1),
    height: Math.max(maxY - minY, 1),
  };
};

const comMargem = (c: CaixaCamera, margem: number): CaixaCamera => ({
  minX: c.minX - margem,
  minY: c.minY - margem,
  width: c.width + margem * 2,
  height: c.height + margem * 2,
});

/**
 * Caixa (nas coordenadas das peças) que a câmera enquadra no passo:
 * `camera` explícita do passo, ou a caixa das peças que entram nele.
 */
export const caixaCameraFluxograma = (
  elements: readonly ExcalidrawElement[],
  passoIdx: number,
  passoMeta?: Pick<PassoFluxograma, "camera" | "foco">,
): CaixaCamera => {
  const ate = elements.filter(
    (el) => !el.isDeleted && el.type !== "frame" && passoDaPeca(el) <= passoIdx,
  );
  if (passoMeta?.camera && typeof passoMeta.camera === "object") {
    const caixa = calcularCaixaCameraPasso(
      {
        width: 1,
        height: 1,
        customData: { camera: passoMeta.camera, foco: passoMeta.foco },
      },
      ate,
    );
    // sem peças-alvo, calcularCaixaCameraPasso devolve 1x1: cai no automático
    if (caixa.width > 1 || caixa.height > 1) {
      return caixa;
    }
  }
  const doPasso = ate.filter((el) => passoDaPeca(el) === passoIdx);
  const caixa = unirCaixas(doPasso) ?? unirCaixas(ate);
  return caixa
    ? comMargem(caixa, MARGEM_CAMERA_FLUXOGRAMA)
    : { minX: 0, minY: 0, width: 1600, height: 900 };
};

/** Enquadramento (`scrollX`, `scrollY`, `zoom`) do passo no viewport dado. */
export const cameraParaPassoFluxograma = (
  elements: readonly ExcalidrawElement[],
  passoIdx: number,
  passoMeta: Pick<PassoFluxograma, "camera" | "foco"> | undefined,
  vpW: number,
  vpH: number,
  fatorMargem = 0.92,
  zoomMaximo = ZOOM_MAXIMO_FLUXOGRAMA,
) => {
  const box = caixaCameraFluxograma(elements, passoIdx, passoMeta);
  const zoom = Math.min(
    (vpW * fatorMargem) / box.width,
    (vpH * fatorMargem) / box.height,
    zoomMaximo,
  );
  return {
    zoom,
    scrollX: (vpW / zoom - box.width) / 2 - box.minX,
    scrollY: (vpH / zoom - box.height) / 2 - box.minY,
  };
};

const nomeDaMolduraVirtual = (idx: number, meta: PassoFluxograma): string => {
  const num = String(idx + 1).padStart(2, "0");
  const nome = meta.nome || `Passo ${idx + 1}`;
  return `${num} - ${meta.secao ? `${meta.secao} > ` : ""}${nome}`;
};

export interface FluxogramaExpandido {
  elements: ExcalidrawElement[];
  frames: ExcalidrawFrameElement[];
  fluxo: boolean;
}

/**
 * Para aulas em modo fluxograma, troca a moldura-raiz por uma moldura virtual
 * por passo (mesma posição e tamanho). Cada moldura virtual carrega as peças
 * reveladas até o passo, com o mesmo `id` entre passos (as peças continuam
 * sendo as mesmas, só aparecem). Aulas clássicas passam sem alteração.
 */
export const expandirFluxograma = (
  elements: readonly ExcalidrawElement[],
  frames: readonly ExcalidrawFrameElement[],
): FluxogramaExpandido => {
  const raiz = frames.find(ehMolduraRaizFluxograma);
  if (!raiz) {
    return {
      elements: elements as ExcalidrawElement[],
      frames: frames as ExcalidrawFrameElement[],
      fluxo: false,
    };
  }
  const { virtuais, conteudo } = moldurasVirtuaisDoMural(raiz, elements);
  const pecas: ExcalidrawElement[] = [];
  virtuais.forEach((virtual, i) => {
    const proximo = i + 1 < virtuais.length ? virtuais[i + 1].id : null;
    for (const el of conteudo) {
      if (passoDaPeca(el) > i) {
        continue;
      }
      pecas.push(
        el.customData?.cliqueExpande && proximo
          ? {
              ...el,
              frameId: virtual.id,
              customData: { ...el.customData, irPara: proximo },
            }
          : { ...el, frameId: virtual.id },
      );
    }
  });

  return { elements: [...virtuais, ...pecas], frames: virtuais, fluxo: true };
};

/**
 * Uma moldura virtual por passo do mural (sem copiar as peças), mais as peças
 * de conteúdo da moldura-raiz. O editor usa isto para listar os passos.
 */
export const moldurasVirtuaisDoMural = (
  raiz: ExcalidrawFrameElement,
  elements: readonly ExcalidrawElement[],
): {
  virtuais: ExcalidrawFrameElement[];
  conteudo: ExcalidrawElement[];
} => {
  const lousa = lousaDe(raiz) ?? {};
  const metas = Array.isArray(lousa.passos) ? lousa.passos : [];
  const conteudo = elements.filter(
    (el) => !el.isDeleted && el.type !== "frame" && el.frameId === raiz.id,
  );
  const maiorPasso = conteudo.reduce(
    (m, el) => Math.max(m, passoDaPeca(el)),
    0,
  );
  const total = Math.max(metas.length, maiorPasso + 1, 1);

  const { passos: _passos, ...lousaSemPassos } = lousa;
  const virtuais: ExcalidrawFrameElement[] = [];

  for (let i = 0; i < total; i++) {
    const meta: PassoFluxograma = metas[i] ?? { nome: `Passo ${i + 1}` };
    const customData: Record<string, any> = {
      ...raiz.customData,
      ordem: i + 1,
      lousa: { ...lousaSemPassos, passoFluxograma: i, passo: meta },
    };
    if (meta.icone) {
      customData.icone = meta.icone;
    } else {
      delete customData.icone;
    }
    if (meta.giz) {
      customData.chalkDraw = true;
    } else {
      delete customData.chalkDraw;
    }
    if (meta.animacao) {
      customData.anim = meta.animacao;
    } else {
      delete customData.anim;
    }
    if (meta.foco) {
      customData.foco = meta.foco;
    } else {
      delete customData.foco;
    }
    delete customData.camera;
    virtuais.push({
      ...raiz,
      id: `${raiz.id}::passo-${i}`,
      name: nomeDaMolduraVirtual(i, meta),
      customData,
    });
  }
  return { virtuais, conteudo };
};

/**
 * Passo do mural que o editor deve destacar: o da peça selecionada; sem
 * seleção, o da peça mais perto do centro da tela.
 */
export const passoAtualNoMural = (
  conteudo: readonly ExcalidrawElement[],
  selectedElementIds: Readonly<Record<string, true | boolean>>,
  centro?: { x: number; y: number },
): number => {
  const selecionadas = conteudo.filter((el) => selectedElementIds[el.id]);
  if (selecionadas.length > 0) {
    return Math.min(...selecionadas.map(passoDaPeca));
  }
  if (!centro || conteudo.length === 0) {
    return 0;
  }
  let melhor = 0;
  let melhorDist = Infinity;
  for (const el of conteudo) {
    const dx = Math.max(el.x - centro.x, 0, centro.x - (el.x + el.width));
    const dy = Math.max(el.y - centro.y, 0, centro.y - (el.y + el.height));
    const dist = dx * dx + dy * dy;
    const passo = passoDaPeca(el);
    if (dist < melhorDist || (dist === melhorDist && passo < melhor)) {
      melhorDist = dist;
      melhor = passo;
    }
  }
  return melhor;
};

/** Caixa de câmera do passo: fluxograma ou moldura clássica. */
export const caixaCameraDoPasso = (
  frame: { width: number; height: number; customData?: Record<string, any> },
  frameElements: readonly ExcalidrawElement[],
): CaixaCamera => {
  const lousa = lousaDe(frame);
  if (typeof lousa?.passoFluxograma === "number") {
    return caixaCameraFluxograma(
      frameElements,
      lousa.passoFluxograma,
      lousa.passo,
    );
  }
  return calcularCaixaCameraPasso(frame, frameElements);
};

/** Foco/destaque do passo: fluxograma (passos anteriores a 16%) ou clássico. */
export const aplicarFocoDoPasso = (
  frame: { customData?: Record<string, any> },
  frameElements: ExcalidrawElement[],
  focusEnabled: boolean,
): ExcalidrawElement[] => {
  const passo = lousaDe(frame)?.passoFluxograma;
  if (typeof passo !== "number") {
    return aplicarFocoNoPasso(frame, frameElements, focusEnabled);
  }
  return aplicarFocoNoPasso(
    frame,
    aplicarDestaqueFluxograma(frameElements, passo, focusEnabled),
    focusEnabled,
  );
};

/** Zoom máximo da câmera da moldura (limita passos pequenos no fluxograma). */
export const zoomMaximoDaMoldura = (frame: {
  customData?: Record<string, any>;
}): number | undefined =>
  ehMolduraDePassoFluxograma(frame) ? ZOOM_MAXIMO_FLUXOGRAMA : undefined;
