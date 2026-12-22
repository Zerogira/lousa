import { useEffect, useRef, useState } from "react";

import { passoDoDeslize } from "./controleRemoto";
import { EspelhoAula } from "./EspelhoAula";

import type { ComandoControle, EstadoControle } from "./controleRemoto";

/** Celular controlando uma aula: espelho em cima, barra fina embaixo. */
export const ModoAula = ({
  estado,
  enviar,
}: {
  estado: EstadoControle;
  enviar: (cmd: ComandoControle) => void;
}) => {
  const [menu, setMenu] = useState(false);
  const [verPassos, setVerPassos] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const toqueRef = useRef<{ x: number; y: number; em: number } | null>(null);
  useEffect(() => setFalhou(false), [estado.aula]);
  const aula = falhou ? null : estado.aula;

  const escolher = (cmd: ComandoControle) => {
    setMenu(false);
    enviar(cmd);
  };

  return (
    <div className="lousa-aula">
      <div
        className="lousa-aula__palco"
        onPointerDown={(e) => {
          toqueRef.current = { x: e.clientX, y: e.clientY, em: Date.now() };
        }}
        onPointerUp={(e) => {
          const ini = toqueRef.current;
          toqueRef.current = null;
          if (!ini || estado.quadroInteiro) {
            return;
          }
          const passo = passoDoDeslize(
            e.clientX - ini.x,
            e.clientY - ini.y,
            Date.now() - ini.em,
          );
          if (passo) {
            enviar({ tipo: passo === 1 ? "proximo" : "anterior" });
          }
        }}
      >
        {aula ? (
          <EspelhoAula
            estado={{ ...estado, aula }}
            aoMoverCamera={() => {}}
            aoFalhar={() => setFalhou(true)}
          />
        ) : (
          <div className="lousa-aula__sem-espelho">
            {estado.secao && <small>{estado.secao}</small>}
            <strong>{estado.nome}</strong>
            <p>
              Esta aula está só no computador; o espelho funciona com as aulas
              do site.
            </p>
          </div>
        )}
      </div>

      <nav className="lousa-aula__barra">
        <button
          type="button"
          aria-label="Passo anterior"
          onClick={() => enviar({ tipo: "anterior" })}
        >
          ←
        </button>
        <span className="lousa-aula__conta">
          {estado.passo + 1} / {estado.total}
        </span>
        <button
          type="button"
          className="is-principal"
          aria-label="Próximo passo"
          onClick={() => enviar({ tipo: "proximo" })}
        >
          →
        </button>
        <button
          type="button"
          aria-label="Mais opções"
          aria-expanded={menu}
          onClick={() => setMenu((v) => !v)}
        >
          ⋯
        </button>
      </nav>

      {menu && (
        <div className="lousa-aula__menu">
          <button
            type="button"
            aria-pressed={estado.quadroInteiro}
            onClick={() => escolher({ tipo: "quadro" })}
          >
            Quadro inteiro
          </button>
          <button
            type="button"
            aria-pressed={estado.destaque}
            onClick={() => escolher({ tipo: "destaque" })}
          >
            Destaque
          </button>
          <button
            type="button"
            onClick={() => {
              setMenu(false);
              setVerPassos(true);
            }}
          >
            Passos
          </button>
          <button type="button" onClick={() => escolher({ tipo: "sair" })}>
            Trocar aula
          </button>
        </div>
      )}

      {verPassos && (
        <div className="lousa-aula__passos">
          <button type="button" onClick={() => setVerPassos(false)}>
            Fechar
          </button>
          <ol className="lousa-controle__passos">
            {estado.passos.map((p, i) => (
              <li key={i}>
                <button
                  type="button"
                  className={i === estado.passo ? "is-atual" : ""}
                  onClick={() => {
                    enviar({ tipo: "ir", passo: i });
                    setVerPassos(false);
                  }}
                >
                  <span>{i + 1}</span>
                  <span>
                    {p.nome}
                    {p.secao && <small>{p.secao}</small>}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
};
