import { loadFromBlob } from "@excalidraw/excalidraw/data/blob";

const COMPRESSED_JSON_RE = /```compressed-json\b/;
const OBSIDIAN_COMMENT_RE = /%%([\s\S]*?)%%/g;
const JSON_BLOCK_RE = /```json[ \t]*\r?\n([\s\S]*?)\r?\n```/;

/**
 * Extrai o JSON de uma aula em formato `.excalidraw` ou `.excalidraw.md` (Obsidian).
 * Lança erro claro quando o bloco está comprimido (`compressed-json`).
 */
export const extractExcalidrawJson = (content: string): string => {
  if (COMPRESSED_JSON_RE.test(content)) {
    throw new Error(
      "Este arquivo .excalidraw.md está comprimido (compressed-json). No Obsidian, desative a compressão nas configurações do plugin Excalidraw ou exporte como .excalidraw.",
    );
  }

  for (const match of content.matchAll(OBSIDIAN_COMMENT_RE)) {
    const jsonMatch = match[1].match(JSON_BLOCK_RE);
    if (jsonMatch) {
      return jsonMatch[1];
    }
  }

  // Fallback caso o arquivo .excalidraw.md tenha %% sem fechamento explícito
  if (
    /^\s*---[\s\S]*?excalidraw-plugin:/m.test(content) ||
    content.includes("%%")
  ) {
    const jsonMatch = content.match(JSON_BLOCK_RE);
    if (jsonMatch) {
      return jsonMatch[1];
    }
    throw new Error(
      "Não foi encontrado um bloco ```json válido entre %% neste arquivo .excalidraw.md.",
    );
  }

  return content;
};

export interface AulaInfo {
  path: string;
  title: string;
  /** Passos da aula (molduras, ou passos virtuais no modo fluxograma). */
  passos?: number;
  fluxograma?: boolean;
  /** ISO da última gravação do arquivo. */
  modificadoEm?: string;
}

/**
 * Lista as aulas disponíveis na pasta `aulas/` via `/aulas/index.json`.
 */
/** Endereço das aulas respeitando o `base` do Vite (ex.: `/lousa/` no Pages). */
const urlAulas = (resto: string) =>
  `${import.meta.env.BASE_URL.replace(/\/?$/, "/")}aulas/${resto}`;

export const fetchAulasList = async (): Promise<AulaInfo[]> => {
  const response = await fetch(urlAulas("index.json"));
  if (!response.ok) {
    throw new Error(
      `Não foi possível listar as aulas (HTTP ${response.status}).`,
    );
  }
  const data = await response.json();
  return Array.isArray(data) ? data : [];
};

/**
 * Carrega uma aula da pasta `aulas/` servida em `/aulas/<caminho>`.
 */
export const loadAulaFromUrl = async (aulaPath: string) => {
  const cleanPath = aulaPath
    .trim()
    .replace(/^\/+/, "")
    .replace(/^aulas\//, "");

  if (!cleanPath) {
    throw new Error("Caminho da aula vazio.");
  }

  const encodedPath = cleanPath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");

  const response = await fetch(urlAulas(encodedPath));
  if (!response.ok) {
    throw new Error(
      `Não foi possível abrir a aula "${aulaPath}" (HTTP ${response.status}).`,
    );
  }

  const content = await response.text();
  const jsonText = extractExcalidrawJson(content);
  const blob = new Blob([jsonText], { type: "application/json" });
  const data = await loadFromBlob(blob, null, null);

  return {
    ...data,
    scrollToContent: true,
  };
};
