import React from "react";

import { urlSegura } from "./material";

const INLINE_RE = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;

function renderInline(texto: string, prefixo: string): React.ReactNode[] {
  const partes = texto.split(INLINE_RE);
  return partes.map((parte, idx) => {
    const key = `${prefixo}-${idx}`;
    if (parte.startsWith("**") && parte.endsWith("**") && parte.length > 4) {
      return (
        <strong key={key}>
          {renderInline(parte.slice(2, -2), `${key}-b`)}
        </strong>
      );
    }
    if (parte.startsWith("`") && parte.endsWith("`") && parte.length > 2) {
      return <code key={key}>{parte.slice(1, -1)}</code>;
    }
    if (parte.startsWith("[")) {
      const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(parte);
      if (m) {
        const href = urlSegura(m[2]);
        if (href) {
          return (
            <a key={key} href={href} target="_blank" rel="noopener noreferrer">
              {m[1]}
            </a>
          );
        }
        return <span key={key}>{m[1]}</span>;
      }
    }
    return <React.Fragment key={key}>{parte}</React.Fragment>;
  });
}

const ehSeparadorTabela = (linha: string): boolean =>
  /^\|?[\s:|-]+\|[\s:|-]*$/.test(linha.trim());

const dividirCelulas = (linha: string): string[] => {
  const limpa = linha.trim().replace(/^\|/, "").replace(/\|$/, "");
  return limpa.split("|").map((c) => c.trim());
};

export const MarkdownSimples: React.FC<{ texto: string }> = ({ texto }) => {
  const linhas = texto.replace(/\r\n/g, "\n").split("\n");
  const blocos: React.ReactNode[] = [];
  let i = 0;

  while (i < linhas.length) {
    const linha = linhas[i];
    const trim = linha.trim();

    if (!trim) {
      i += 1;
      continue;
    }

    if (/^-{3,}$/.test(trim)) {
      blocos.push(<hr key={`hr-${i}`} />);
      i += 1;
      continue;
    }

    // Bloco de código cercado
    if (trim.startsWith("```")) {
      const codigo: string[] = [];
      i += 1;
      while (i < linhas.length && !linhas[i].trim().startsWith("```")) {
        codigo.push(linhas[i]);
        i += 1;
      }
      if (i < linhas.length) {
        i += 1;
      }
      blocos.push(
        <pre key={`pre-${i}`}>
          <code>{codigo.join("\n")}</code>
        </pre>,
      );
      continue;
    }

    // Títulos # .. ###
    const mTit = /^(#{1,3})\s+(.+)$/.exec(trim);
    if (mTit) {
      const nivel = mTit[1].length;
      const conteúdo = renderInline(mTit[2], `h-${i}`);
      if (nivel === 1) {
        blocos.push(<h1 key={`h-${i}`}>{conteúdo}</h1>);
      } else if (nivel === 2) {
        blocos.push(<h2 key={`h-${i}`}>{conteúdo}</h2>);
      } else {
        blocos.push(<h3 key={`h-${i}`}>{conteúdo}</h3>);
      }
      i += 1;
      continue;
    }

    // Tabela simples
    if (
      trim.includes("|") &&
      i + 1 < linhas.length &&
      ehSeparadorTabela(linhas[i + 1])
    ) {
      const cab = dividirCelulas(trim);
      i += 2;
      const corpo: string[][] = [];
      while (i < linhas.length && linhas[i].trim().includes("|")) {
        corpo.push(dividirCelulas(linhas[i]));
        i += 1;
      }
      const rowIdxBase = i;
      blocos.push(
        <table key={`tab-${rowIdxBase}`}>
          <thead>
            <tr>
              {cab.map((c, ci) => (
                <th key={`th-${ci}`}>
                  {renderInline(c, `th-${rowIdxBase}-${ci}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {corpo.map((row, ri) => (
              <tr key={`tr-${ri}`}>
                {row.map((c, ci) => (
                  <td key={`td-${ci}`}>
                    {renderInline(c, `td-${rowIdxBase}-${ri}-${ci}`)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>,
      );
      continue;
    }

    // Lista não ordenada
    if (/^[-*]\s+/.test(trim)) {
      const itens: React.ReactNode[] = [];
      while (i < linhas.length && /^[-*]\s+/.test(linhas[i].trim())) {
        const itemTxt = linhas[i].trim().replace(/^[-*]\s+/, "");
        itens.push(<li key={`ul-${i}`}>{renderInline(itemTxt, `ul-${i}`)}</li>);
        i += 1;
      }
      blocos.push(<ul key={`ul-blk-${i}`}>{itens}</ul>);
      continue;
    }

    // Lista ordenada
    if (/^\d+\.\s+/.test(trim)) {
      const itens: React.ReactNode[] = [];
      while (i < linhas.length && /^\d+\.\s+/.test(linhas[i].trim())) {
        const itemTxt = linhas[i].trim().replace(/^\d+\.\s+/, "");
        itens.push(<li key={`ol-${i}`}>{renderInline(itemTxt, `ol-${i}`)}</li>);
        i += 1;
      }
      blocos.push(<ol key={`ol-blk-${i}`}>{itens}</ol>);
      continue;
    }

    // Parágrafo
    const par: string[] = [];
    while (
      i < linhas.length &&
      linhas[i].trim() &&
      !linhas[i].trim().startsWith("```") &&
      !/^(#{1,3})\s+/.test(linhas[i].trim()) &&
      !/^[-*]\s+/.test(linhas[i].trim()) &&
      !/^\d+\.\s+/.test(linhas[i].trim())
    ) {
      par.push(linhas[i].trim());
      i += 1;
    }
    blocos.push(<p key={`p-${i}`}>{renderInline(par.join(" "), `p-${i}`)}</p>);
  }

  return <div className="lousa-md">{blocos}</div>;
};
