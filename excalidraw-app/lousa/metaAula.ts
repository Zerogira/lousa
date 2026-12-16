// Metadados de uma aula para a lista "Aulas": título real, passos e modo.
// Puro (sem fs/DOM): usado pelo servidor do Vite e testado à parte.

export interface MetaAula {
  title: string;
  passos: number;
  fluxograma: boolean;
}

const NOMES_TITULO = ["capa-titulo", "titulo"];

const extrairJson = (content: string): any | null => {
  if (/```compressed-json\b/.test(content)) {
    return null;
  }
  let jsonText = content;
  const commentMatch = content.match(/%%([\s\S]*?)%%/);
  if (commentMatch) {
    const jsonMatch = commentMatch[1].match(
      /```json[ \t]*\r?\n([\s\S]*?)\r?\n```/,
    );
    if (jsonMatch) {
      jsonText = jsonMatch[1];
    }
  }
  try {
    return JSON.parse(jsonText);
  } catch {
    return null;
  }
};

/** "01 - Seção > Passo" → "Seção"; nomes genéricos (Início/Capa) não servem. */
const tituloDaMoldura = (nome: string): string | null => {
  const semNumero = nome.replace(/^\s*\d+\s*-\s*/, "").trim();
  const secao = semNumero.split(">")[0].trim();
  if (!secao || /^(in[ií]cio|capa)$/i.test(secao)) {
    return null;
  }
  return secao;
};

export const extrairMetaAula = (
  content: string,
  fallbackName: string,
): MetaAula => {
  const vazio: MetaAula = { title: fallbackName, passos: 0, fluxograma: false };
  const data = extrairJson(content);
  if (!data) {
    return vazio;
  }
  const elements: any[] = (
    Array.isArray(data?.elements) ? data.elements : []
  ).filter((el: any) => el && !el.isDeleted);

  const frames = elements
    .filter((el) => el.type === "frame")
    .sort((a, b) => (a.y ?? 0) - (b.y ?? 0) || (a.x ?? 0) - (b.x ?? 0));

  const passosVirtuais = new Set(
    elements
      .map((el) => el.customData?.passo)
      .filter((p) => p !== undefined && p !== null),
  );
  const fluxograma = passosVirtuais.size > 0;

  let title: string | null = null;
  for (const nome of NOMES_TITULO) {
    const el = elements.find(
      (e) => e.type === "text" && e.customData?.name === nome,
    );
    const texto = el?.text?.replace(/\s+/g, " ").trim();
    if (texto) {
      title = texto;
      break;
    }
  }
  if (!title && frames[0]?.name) {
    title = tituloDaMoldura(String(frames[0].name));
  }

  return {
    title: title || fallbackName,
    passos: fluxograma ? passosVirtuais.size : frames.length,
    fluxograma,
  };
};

/** Busca sem acento e sem caixa no título e no caminho. */
const normalizar = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export const filtrarAulas = <T extends { title: string; path: string }>(
  aulas: T[],
  busca: string,
): T[] => {
  const termos = normalizar(busca).split(/\s+/).filter(Boolean);
  if (termos.length === 0) {
    return aulas;
  }
  return aulas.filter((a) => {
    const alvo = normalizar(`${a.title} ${a.path}`);
    return termos.every((t) => alvo.includes(t));
  });
};

/** "agora", "há 5 min", "há 3 h", "ontem", "há 4 dias" ou "12/03". */
export const tempoRelativo = (iso: string | undefined, agora = Date.now()) => {
  if (!iso) {
    return "";
  }
  const t = Date.parse(iso);
  if (Number.isNaN(t)) {
    return "";
  }
  const min = Math.floor((agora - t) / 60000);
  if (min < 1) {
    return "agora";
  }
  if (min < 60) {
    return `há ${min} min`;
  }
  const h = Math.floor(min / 60);
  if (h < 24) {
    return `há ${h} h`;
  }
  const d = Math.floor(h / 24);
  if (d === 1) {
    return "ontem";
  }
  if (d < 7) {
    return `há ${d} dias`;
  }
  const data = new Date(t);
  return `${String(data.getDate()).padStart(2, "0")}/${String(
    data.getMonth() + 1,
  ).padStart(2, "0")}`;
};

/** "11/12/2026" para exibir a data discreta na segunda linha do menu Aulas. */
export const formatarDataAula = (iso: string | undefined): string => {
  if (!iso) {
    return "";
  }
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) {
    return "";
  }
  return `${String(data.getDate()).padStart(2, "0")}/${String(
    data.getMonth() + 1,
  ).padStart(2, "0")}/${data.getFullYear()}`;
};
