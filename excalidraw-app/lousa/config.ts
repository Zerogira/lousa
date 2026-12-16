import type { ExcalidrawElement } from "@excalidraw/element/types";

import { ordenarMolduras } from "./passoAtual";
import { ehTemaId, TEMA_PADRAO } from "./temas";

import type { TemaId } from "./temas";

export type LousaVelocidade = "lenta" | "normal" | "rapida";
export type LousaPassosPosicao = "direita" | "esquerda";

export interface LousaConfig {
  bordaEditor: boolean;
  bordaApresentacao: boolean;
  animacoes: boolean;
  velocidade: LousaVelocidade;
  giz: boolean;
  fluxo: boolean;
  destaque: boolean;
  painelPassos: boolean;
  barraBaixo: boolean;
  posicaoPassos: LousaPassosPosicao;
  telaCheia: boolean;
  mostrarCaminho: boolean;
  tema: TemaId;
}

export const DEFAULT_LOUSA_CONFIG: LousaConfig = {
  bordaEditor: true,
  bordaApresentacao: false,
  animacoes: true,
  velocidade: "normal",
  giz: true,
  fluxo: true,
  destaque: true,
  painelPassos: true,
  barraBaixo: true,
  posicaoPassos: "direita",
  telaCheia: true,
  mostrarCaminho: true,
  tema: TEMA_PADRAO,
};

export const LOUSA_CONFIG_STORAGE_KEY = "lousa:config:v1";

const sanitizePartial = (raw: unknown): Partial<LousaConfig> => {
  if (!raw || typeof raw !== "object") {
    return {};
  }
  const obj = raw as Record<string, unknown>;
  const out: Partial<LousaConfig> = {};

  if (typeof obj.bordaEditor === "boolean") {
    out.bordaEditor = obj.bordaEditor;
  }
  if (typeof obj.bordaApresentacao === "boolean") {
    out.bordaApresentacao = obj.bordaApresentacao;
  }
  if (typeof obj.animacoes === "boolean") {
    out.animacoes = obj.animacoes;
  }
  if (
    obj.velocidade === "lenta" ||
    obj.velocidade === "normal" ||
    obj.velocidade === "rapida"
  ) {
    out.velocidade = obj.velocidade;
  }
  if (typeof obj.giz === "boolean") {
    out.giz = obj.giz;
  }
  if (typeof obj.fluxo === "boolean") {
    out.fluxo = obj.fluxo;
  }
  if (typeof obj.destaque === "boolean") {
    out.destaque = obj.destaque;
  } else if (typeof obj.foco === "boolean") {
    out.destaque = obj.foco;
  }
  if (typeof obj.painelPassos === "boolean") {
    out.painelPassos = obj.painelPassos;
  }
  if (typeof obj.barraBaixo === "boolean") {
    out.barraBaixo = obj.barraBaixo;
  }
  if (obj.posicaoPassos === "direita" || obj.posicaoPassos === "esquerda") {
    out.posicaoPassos = obj.posicaoPassos;
  }
  if (typeof obj.telaCheia === "boolean") {
    out.telaCheia = obj.telaCheia;
  }
  if (typeof obj.mostrarCaminho === "boolean") {
    out.mostrarCaminho = obj.mostrarCaminho;
  }
  if (ehTemaId(obj.tema)) {
    out.tema = obj.tema;
  }
  return out;
};

export const lerConfigDaAula = (
  elements?: readonly ExcalidrawElement[],
): Partial<LousaConfig> => {
  if (!elements || elements.length === 0) {
    return {};
  }
  const firstFrame = ordenarMolduras(elements)[0];
  return sanitizePartial(firstFrame?.customData?.lousa);
};

export const lerConfigLocal = (): Partial<LousaConfig> => {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return {};
    }
    const raw = window.localStorage.getItem(LOUSA_CONFIG_STORAGE_KEY);
    if (!raw) {
      return {};
    }
    return sanitizePartial(JSON.parse(raw));
  } catch {
    return {};
  }
};

const gravarLocalStorage = (config: Partial<LousaConfig>) => {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(
        LOUSA_CONFIG_STORAGE_KEY,
        JSON.stringify(config),
      );
    }
  } catch {
    // ignore storage quota / privacy errors
  }
};

/** Endereço servido pelo vite (vite.config.mts), gravado em lousa-config.json. */
export const LOUSA_CONFIG_URL = "/lousa-config";
// Site publicado: não há servidor local para guardar a configuração.
const SEM_SERVIDOR = import.meta.env?.VITE_LOUSA_PUBLICO === "true";

const enviarConfigAoServidor = (config: Partial<LousaConfig>) => {
  if (typeof fetch !== "function" || SEM_SERVIDOR) {
    return;
  }
  fetch(LOUSA_CONFIG_URL, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(config),
  }).catch(() => {
    // sem servidor (build estático): fica só no localStorage
  });
};

/**
 * Traz as configurações gravadas no arquivo do projeto para o localStorage
 * desta porta. O run.bat pode subir em outra porta (outro localStorage);
 * sem isso, o que foi desmarcado voltava ao padrão. Devolve true se trouxe.
 */
export const sincronizarConfigDoServidor = async (): Promise<boolean> => {
  if (SEM_SERVIDOR) {
    return false;
  }
  try {
    const res = await fetch(LOUSA_CONFIG_URL, { cache: "no-store" });
    if (!res.ok) {
      return false;
    }
    const doServidor = sanitizePartial(await res.json());
    if (Object.keys(doServidor).length === 0) {
      // arquivo ainda não existe: leva o que esta porta já tinha
      const local = lerConfigLocal();
      if (Object.keys(local).length > 0) {
        enviarConfigAoServidor(local);
      }
      return false;
    }
    gravarLocalStorage(doServidor);
    return true;
  } catch {
    return false;
  }
};

export const salvarConfigLocal = (patch: Partial<LousaConfig>): LousaConfig => {
  const currentLocal = lerConfigLocal();
  const nextLocal = { ...currentLocal, ...sanitizePartial(patch) };
  gravarLocalStorage(nextLocal);
  enviarConfigAoServidor(nextLocal);
  return {
    ...DEFAULT_LOUSA_CONFIG,
    ...nextLocal,
  };
};

/**
 * Resolve a configuração efetiva:
 * padrão do app < `customData.lousa` da primeira moldura < `localStorage`.
 */
export const resolverLousaConfig = (
  elements?: readonly ExcalidrawElement[],
): LousaConfig => ({
  ...DEFAULT_LOUSA_CONFIG,
  ...lerConfigDaAula(elements),
  ...lerConfigLocal(),
});
