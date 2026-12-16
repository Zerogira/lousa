import { useEffect, useState } from "react";

import { FundoAguasVivas } from "./FundoAguasVivas";
import { QrDoVinculo } from "./VinculoCelular";
import { fetchAulasList } from "./loadAula";
import { MODO_PUBLICO, buscarEstadoLocal } from "./pastaAulas";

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
  const [publicas, setPublicas] = useState<AulaInfo[]>([]);

  useEffect(() => {
    if (!MODO_PUBLICO) {
      return;
    }
    fetchAulasList()
      .then(setPublicas)
      .catch(() => {
        // sem index.json, a lista fica vazia
      });
  }, []);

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
      <FundoAguasVivas />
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
            Abrir arquivo…
          </button>
          {!MODO_PUBLICO && (
            <button
              type="button"
              className="lousa-inicio__btn"
              onClick={onAbrirPasta}
              disabled={!pronta}
            >
              Escolher aula da pasta
            </button>
          )}
          <button
            type="button"
            className="lousa-inicio__btn"
            onClick={onNovoQuadro}
            disabled={!pronta}
          >
            Novo quadro em branco
          </button>
        </div>
        <QrDoVinculo />
        {publicas.length > 0 && (
          <div className="lousa-inicio__recentes">
            <div className="lousa-inicio__recentes-titulo">Aulas</div>
            <ul>
              {publicas.map((aula) => (
                <li key={aula.path}>
                  <button
                    type="button"
                    className="lousa-inicio__recente"
                    disabled={!pronta}
                    onClick={() => onAbrirRecente(aula)}
                  >
                    <span>{aula.title}</span>
                    {aula.passos ? <time>{aula.passos} passos</time> : null}
                  </button>
                </li>
              ))}
            </ul>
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
