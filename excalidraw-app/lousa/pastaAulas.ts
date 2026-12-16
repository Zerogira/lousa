export const PASTA_PADRAO = "aulas";
export const RECENTES_MAX = 8;
export const RECENTES_VISIVEIS = 4;

export interface AulaRecente {
  path: string;
  abertoEm: string;
}

export const lerPastaAulas = (config: unknown): string => {
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    return PASTA_PADRAO;
  }
  const pasta = (config as { pastaAulas?: unknown }).pastaAulas;
  if (typeof pasta !== "string") {
    return PASTA_PADRAO;
  }
  const limpa = pasta.trim();
  return limpa || PASTA_PADRAO;
};

/** Caminho relativo à pasta de aulas, sem subir de diretório. */
export const caminhoRelativoSeguro = (caminho: string): string | null => {
  const limpo = caminho
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/^aulas\//, "");
  if (!limpo) {
    return null;
  }
  const partes = limpo.split("/");
  if (partes.some((parte) => parte === "" || parte === "." || parte === "..")) {
    return null;
  }
  return limpo;
};

export const nomeAulaSeguro = (nome: string): string | null => {
  const relativo = caminhoRelativoSeguro(
    nome.trim().toLowerCase().endsWith(".excalidraw")
      ? nome
      : `${nome}.excalidraw`,
  );
  if (!relativo || !relativo.toLowerCase().endsWith(".excalidraw")) {
    return null;
  }
  return relativo;
};

export const sanitizarRecentes = (raw: unknown): AulaRecente[] => {
  if (!Array.isArray(raw)) {
    return [];
  }
  const vistos = new Set<string>();
  const lista: AulaRecente[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const path = caminhoRelativoSeguro(
      String((item as AulaRecente).path ?? ""),
    );
    const abertoEm = (item as AulaRecente).abertoEm;
    if (!path || typeof abertoEm !== "string" || vistos.has(path)) {
      continue;
    }
    vistos.add(path);
    lista.push({ path, abertoEm });
    if (lista.length >= RECENTES_MAX) {
      break;
    }
  }
  return lista;
};

export const recentesVisiveis = (
  lista: readonly AulaRecente[],
): AulaRecente[] => lista.slice(0, RECENTES_VISIVEIS);

export const atualizarRecentes = (
  lista: readonly AulaRecente[],
  caminho: string,
  agora: string,
): AulaRecente[] => {
  const path = caminhoRelativoSeguro(caminho);
  if (!path) {
    return sanitizarRecentes(lista);
  }
  return sanitizarRecentes([{ path, abertoEm: agora }, ...lista]);
};

/** Recusa a raiz do disco. O serviço só lê e grava dentro da pasta escolhida. */
export const pastaPermitida = (diretorio: string): boolean => {
  const norm = diretorio.replace(/\\/g, "/").replace(/\/+$/, "");
  if (!norm || norm === "/" || /^[A-Za-z]:$/.test(norm)) {
    return false;
  }
  return true;
};

export const caminhoDentro = (raiz: string, alvo: string): boolean => {
  const norm = (valor: string) => valor.replace(/\\/g, "/").replace(/\/+$/, "");
  const base = norm(raiz);
  const arquivo = norm(alvo);
  return arquivo === base || arquivo.startsWith(`${base}/`);
};

/** Site publicado (GitHub Pages): sem servidor local, nada é gravado. */
export const MODO_PUBLICO = import.meta.env?.VITE_LOUSA_PUBLICO === "true";

export const buscarEstadoLocal = async (): Promise<{
  pastaAulas: string;
  recentes: AulaRecente[];
}> => {
  if (MODO_PUBLICO) {
    return { pastaAulas: PASTA_PADRAO, recentes: [] };
  }
  const res = await fetch("/lousa-config", { cache: "no-store" });
  if (!res.ok) {
    return { pastaAulas: PASTA_PADRAO, recentes: [] };
  }
  const data = await res.json();
  return {
    pastaAulas: lerPastaAulas(data),
    recentes: recentesVisiveis(sanitizarRecentes(data?.recentes)),
  };
};

export const salvarPastaAulas = (pasta: string): void => {
  fetch("/lousa-config", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pastaAulas: pasta }),
  }).catch(() => {
    // sem o run.bat, a pasta fica só nesta sessão
  });
};

export const registrarRecente = (caminho: string): void => {
  if (MODO_PUBLICO) {
    return;
  }
  fetch("/lousa/recente", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path: caminho }),
  }).catch(() => {
    // o histórico depende do serviço local
  });
};

export const abrirPastaNoSistema = async (): Promise<void> => {
  const res = await fetch("/lousa/abrir-pasta", { method: "POST" });
  if (!res.ok) {
    throw new Error("Não foi possível abrir a pasta de aulas.");
  }
};

export type AulaEscolhida =
  | { cancelado: true }
  | { path: string }
  | { nome: string; conteudo: string };

/** "Abrir Aulas": janela Abrir do Windows já na pasta de aulas (servidor local). */
export const escolherAulaNoSistema = async (): Promise<AulaEscolhida> => {
  const res = await fetch("/lousa/escolher-aula", { method: "POST" });
  const dados = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(dados?.erro || "Não foi possível abrir a pasta de aulas.");
  }
  return dados as AulaEscolhida;
};

export const salvarAulaNoDisco = async (
  nome: string,
  conteudo: string,
): Promise<{ path: string }> => {
  const res = await fetch("/lousa/salvar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nome, conteudo }),
  });
  if (!res.ok) {
    throw new Error("Não foi possível salvar a aula na pasta.");
  }
  return res.json();
};
