import { useEffect, useState } from "react";

import { fetchAulasList } from "./loadAula";
import { buscarEstadoLocal } from "./pastaAulas";

import "./TelaInicial.scss";

import type { AulaInfo } from "./loadAula";
import type { AulaRecente } from "./pastaAulas";

interface TelaInicialProps {
  pronta?: boolean;
  onAbrirAula: () => void;
  onAbrirPasta: () => void;
  onNovoQuadro: () => void;
  onAbrirRecente: (aula: AulaInfo) => void;
  onDispensar: () => void;
}

const formatarData = (iso: string): string => {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) {
    return "";
  }
  return data.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const nomeDaAula = (caminho: string): string =>
  caminho
    .split("/")
    .pop()
    ?.replace(/\.excalidraw(\.md)?$/, "") || caminho;

export const TelaInicial = ({
  pronta = true,
  onAbrirAula,
  onAbrirPasta,
  onNovoQuadro,
  onAbrirRecente,
  onDispensar,
}: TelaInicialProps) => {
  const [recentes, setRecentes] = useState<AulaRecente[]>([]);
  // "Abrir pasta de aulas": lista a pasta lousa/aulas aqui mesmo
  const [aulasDaPasta, setAulasDaPasta] = useState<AulaInfo[] | null>(null);
  const [erroPasta, setErroPasta] = useState<string | null>(null);

  const mostrarPastaDeAulas = async () => {
    if (aulasDaPasta) {
      setAulasDaPasta(null);
      return;
    }
    setErroPasta(null);
    try {
      setAulasDaPasta(await fetchAulasList());
    } catch (error: any) {
      setErroPasta(
        error instanceof Error
          ? error.message
          : "Não foi possível listar a pasta de aulas.",
      );
    }
  };

  useEffect(() => {
    let ativo = true;
    buscarEstadoLocal()
      .then((estado) => {
        if (ativo) {
          setRecentes(estado.recentes);
        }
      })
      .catch(() => {
        // sem o serviço local, a lista fica vazia
      });
    return () => {
      ativo = false;
    };
  }, []);

  useEffect(() => {
    const aoTeclar = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "o") {
        onDispensar();
      }
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [onDispensar]);

  return (
    <div className="lousa-inicio">
      <div className="lousa-inicio__caixa">
        <h1 className="lousa-inicio__titulo">Lousa</h1>
        <p className="lousa-inicio__frase">
          O quadro para montar e apresentar a aula.
        </p>
        <div className="lousa-inicio__acoes">
          <button
            type="button"
            className="lousa-inicio__btn is-primary"
            onClick={onAbrirAula}
            disabled={!pronta}
          >
            Abrir aula
          </button>
          <button
            type="button"
            className="lousa-inicio__btn"
            onClick={mostrarPastaDeAulas}
            disabled={!pronta}
            aria-expanded={aulasDaPasta !== null}
          >
            Abrir pasta de aulas
          </button>
          <button
            type="button"
            className="lousa-inicio__btn"
            onClick={onNovoQuadro}
            disabled={!pronta}
          >
            Novo quadro em branco
          </button>
        </div>
        {erroPasta && <p className="lousa-inicio__erro">{erroPasta}</p>}
        {aulasDaPasta && (
          <div className="lousa-inicio__recentes lousa-inicio__pasta">
            <div className="lousa-inicio__recentes-titulo">
              Pasta de aulas
              <button
                type="button"
                className="lousa-inicio__link"
                onClick={onAbrirPasta}
                title="Abrir a pasta no Explorador de Arquivos"
              >
                abrir no Explorador
              </button>
            </div>
            {aulasDaPasta.length === 0 ? (
              <p className="lousa-inicio__vazio">Nenhuma aula na pasta.</p>
            ) : (
              <ul>
                {aulasDaPasta.map((aula) => (
                  <li key={aula.path}>
                    <button
                      type="button"
                      className="lousa-inicio__recente"
                      disabled={!pronta}
                      title={aula.path}
                      onClick={() => onAbrirRecente(aula)}
                    >
                      <span>{nomeDaAula(aula.path)}</span>
                      {aula.path.includes("/") && (
                        <span className="lousa-inicio__arquivo">
                          {aula.path.slice(0, aula.path.lastIndexOf("/"))}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {recentes.length > 0 && (
          <div className="lousa-inicio__recentes">
            <div className="lousa-inicio__recentes-titulo">Aulas recentes</div>
            <ul>
              {recentes.map((aula) => (
                <li key={aula.path}>
                  <button
                    type="button"
                    className="lousa-inicio__recente"
                    disabled={!pronta}
                    onClick={() =>
                      onAbrirRecente({
                        path: aula.path,
                        title: nomeDaAula(aula.path),
                      })
                    }
                  >
                    <span>{nomeDaAula(aula.path)}</span>
                    <time dateTime={aula.abertoEm}>
                      {formatarData(aula.abertoEm)}
                    </time>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};
