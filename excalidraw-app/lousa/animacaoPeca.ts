import type { ExcalidrawElement } from "@excalidraw/element/types";

export type EntradaPeca = "padrao" | "surgir" | "fade" | "crescer" | "giz";
export type FluxoSentido = "ida" | "volta" | "ida-e-volta";

export interface FluxoPeca {
  ligado: boolean;
  cor: string;
  velocidade: number;
  sentido: FluxoSentido;
}

export interface AnimacaoPeca {
  entrada: EntradaPeca;
  ordem: number;
  foco: boolean;
  fluxo: FluxoPeca;
}

const ENTRADAS: EntradaPeca[] = ["padrao", "surgir", "fade", "crescer", "giz"];

export const ENTRADA_OPCOES: Array<{ value: EntradaPeca; label: string }> = [
  { value: "padrao", label: "padrão" },
  { value: "surgir", label: "surgir" },
  { value: "fade", label: "fade" },
  { value: "crescer", label: "crescer" },
  { value: "giz", label: "giz" },
];

export const SENTIDO_OPCOES: Array<{ value: FluxoSentido; label: string }> = [
  { value: "ida", label: "ida" },
  { value: "volta", label: "volta" },
  { value: "ida-e-volta", label: "ida e volta" },
];

export const ehSeta = (el: ExcalidrawElement): boolean =>
  el.type === "arrow" || el.type === "line";

export const pecasSelecionadas = (
  elements: readonly ExcalidrawElement[],
  selectedElementIds: Readonly<Record<string, boolean>>,
): ExcalidrawElement[] =>
  elements.filter(
    (el) =>
      !el.isDeleted &&
      el.type !== "frame" &&
      Boolean(selectedElementIds[el.id]),
  );

/** O menu Animação só abre com ao menos uma peça (não moldura) selecionada. */
export const animacaoDisponivel = (pecas: readonly ExcalidrawElement[]) =>
  pecas.length > 0;

const lerEntrada = (raw: unknown): EntradaPeca => {
  if (typeof raw === "string" && (ENTRADAS as string[]).includes(raw)) {
    return raw as EntradaPeca;
  }
  return "padrao";
};

export const lerAnimacaoPeca = (el: ExcalidrawElement): AnimacaoPeca => {
  const anim =
    el.customData?.anim && typeof el.customData.anim === "object"
      ? (el.customData.anim as Record<string, unknown>)
      : {};
  const fluxoRaw = el.customData?.fluxo;
  const fluxoObj =
    fluxoRaw && typeof fluxoRaw === "object"
      ? (fluxoRaw as Record<string, unknown>)
      : {};
  const sentido =
    fluxoObj.sentido === "volta" || fluxoObj.sentido === "ida-e-volta"
      ? fluxoObj.sentido
      : "ida";
  return {
    entrada: lerEntrada(anim.entrada),
    ordem: typeof anim.ordem === "number" && anim.ordem > 0 ? anim.ordem : 0,
    foco: Boolean(el.customData?.foco),
    fluxo: {
      ligado: Boolean(fluxoRaw),
      cor:
        typeof fluxoObj.cor === "string" && fluxoObj.cor
          ? fluxoObj.cor
          : "#69db7c",
      velocidade:
        typeof fluxoObj.velocidade === "number" && fluxoObj.velocidade > 0
          ? fluxoObj.velocidade
          : 160,
      sentido,
    },
  };
};

export const gravarAnimacaoPeca = (
  el: ExcalidrawElement,
  patch: Partial<{
    entrada: EntradaPeca;
    ordem: number;
    foco: boolean;
    fluxo: Partial<FluxoPeca>;
  }>,
): ExcalidrawElement => {
  const atual = lerAnimacaoPeca(el);
  const entrada = patch.entrada ?? atual.entrada;
  const ordem = patch.ordem ?? atual.ordem;
  const foco = patch.foco ?? atual.foco;
  const fluxo = { ...atual.fluxo, ...patch.fluxo };

  const anim: Record<string, unknown> = {
    ...((el.customData?.anim && typeof el.customData.anim === "object"
      ? el.customData.anim
      : {}) as Record<string, unknown>),
  };
  if (entrada === "padrao") {
    delete anim.entrada;
  } else {
    anim.entrada = entrada;
  }
  if (!ordem) {
    delete anim.ordem;
  } else {
    anim.ordem = ordem;
  }

  const customData: Record<string, unknown> = { ...(el.customData ?? {}) };
  if (Object.keys(anim).length > 0) {
    customData.anim = anim;
  } else {
    delete customData.anim;
  }
  if (foco) {
    customData.foco = true;
  } else {
    delete customData.foco;
  }
  if (fluxo.ligado && ehSeta(el)) {
    customData.fluxo = {
      cor: fluxo.cor,
      velocidade: fluxo.velocidade,
      sentido: fluxo.sentido,
    };
  } else {
    delete customData.fluxo;
  }

  return {
    ...el,
    customData: Object.keys(customData).length > 0 ? customData : undefined,
  } as ExcalidrawElement;
};

export const aplicarAnimacaoNasPecas = (
  elements: readonly ExcalidrawElement[],
  ids: Readonly<Record<string, boolean>>,
  patch: Parameters<typeof gravarAnimacaoPeca>[1],
): ExcalidrawElement[] =>
  elements.map((el) =>
    ids[el.id] && !el.isDeleted && el.type !== "frame"
      ? gravarAnimacaoPeca(el, patch)
      : el,
  );
