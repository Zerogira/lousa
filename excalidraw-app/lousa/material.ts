import type { ExcalidrawElement } from "@excalidraw/element/types";

import { ordenarMolduras } from "./passoAtual";

export interface MaterialLink {
  titulo: string;
  url: string;
}

export const urlSegura = (bruta: string, base?: string): string | null => {
  const texto = bruta.trim();
  if (!texto) {
    return null;
  }
  try {
    const url = new URL(
      texto,
      base ??
        (typeof window !== "undefined" ? window.location.href : undefined),
    );
    // só http(s): nada de javascript:, data: etc. vindos do arquivo da aula
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.href
      : null;
  } catch {
    return null;
  }
};

const tituloPadrao = (url: string, idx: number, total: number): string => {
  if (total === 1) {
    return "Material";
  }
  try {
    return new URL(url).hostname.replace(/^www\./, "") || `Material ${idx + 1}`;
  } catch {
    return `Material ${idx + 1}`;
  }
};

/**
 * Normaliza `material` do roteiro: uma URL, uma lista de URLs ou uma lista de
 * `{ titulo, url }`. Descarta o que não for http(s).
 */
export const normalizarMaterial = (
  raw: unknown,
  base?: string,
): MaterialLink[] => {
  const itens = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const links: MaterialLink[] = [];
  for (const item of itens) {
    if (typeof item === "string") {
      const url = urlSegura(item, base);
      if (url) {
        links.push({ titulo: "", url });
      }
    } else if (item && typeof item === "object") {
      const obj = item as Record<string, unknown>;
      const url = typeof obj.url === "string" ? urlSegura(obj.url, base) : null;
      if (url) {
        links.push({
          titulo: typeof obj.titulo === "string" ? obj.titulo.trim() : "",
          url,
        });
      }
    }
  }
  return links.map((l, i) => ({
    url: l.url,
    titulo: l.titulo || tituloPadrao(l.url, i, links.length),
  }));
};

/** Material da aula: `customData.lousa.material` da primeira moldura. */
export const lerMaterialDaAula = (
  elements?: readonly ExcalidrawElement[],
  base?: string,
): MaterialLink[] => {
  if (!elements || elements.length === 0) {
    return [];
  }
  const primeira = ordenarMolduras(elements)[0];
  return normalizarMaterial(primeira?.customData?.lousa?.material, base);
};

/** Texto do Material da Aula (`customData.lousa.materialTexto`), vazio se não houver. */
export const lerTextoDoMaterial = (
  elements?: readonly ExcalidrawElement[],
): string => {
  if (!elements || elements.length === 0) {
    return "";
  }
  const primeira = ordenarMolduras(elements)[0];
  const texto = primeira?.customData?.lousa?.materialTexto;
  return typeof texto === "string" ? texto.trim() : "";
};

/** Endereço que abre esta aula direto no app (`?aula=<caminho>`). */
export const linkDaAula = (
  caminho: string,
  local: Pick<Location, "origin" | "pathname"> = window.location,
): string =>
  `${local.origin}${local.pathname}?aula=${encodeURIComponent(caminho)}`;
