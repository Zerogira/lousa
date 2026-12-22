import { useEffect, useRef, useState } from "react";

import { CamadaRabisco } from "./CamadaRabisco";

import { passoDoDeslize } from "./controleRemoto";
import { CORES_CANETA } from "./efeitos/caneta";
import { EspelhoAula } from "./EspelhoAula";
import { Icone } from "./iconesControle";

import type { Rabisco } from "./CamadaRabisco";
import type { CameraTela } from "./EspelhoAula";

import type { ComandoControle, EstadoControle } from "./controleRemoto";

const TINTAS = CORES_CANETA.filter((c) =>
  ["Giz", "Amarelo", "Verde", "Vermelho"].includes(c.nome),
);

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
  const [caneta, setCaneta] = useState(false);
  const [cor, setCor] = useState(CORES_CANETA[0].hex);
  const [riscos, setRiscos] = useState<Rabisco[]>([]);
  const [camera, setCamera] = useState<CameraTela | null>(null);
  // como a caneta do computador: o rabisco é do passo
  useEffect(() => setRiscos([]), [estado.passo, estado.aula]);
  const desenhando = caneta && !!aula;

  const escolher = (cmd: ComandoControle) => {
    setMenu(false);
    enviar(cmd);
  };

  return (
    <div className="lousa-aula">
      <div
        className="lousa-aula__palco"
        onPointerDown={(e) => {
          setMenu(false);
          toqueRef.current = { x: e.clientX, y: e.clientY, em: Date.now() };
        }}
        onPointerUp={(e) => {
          const ini = toqueRef.current;
          toqueRef.current = null;
          if (!ini || desenhando) {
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
          <>
            <EspelhoAula
              estado={{ ...estado, aula }}
              aoMoverCamera={setCamera}
              aoFalhar={() => setFalhou(true)}
            />
            <CamadaRabisco
              ativa={desenhando}
              cor={cor}
              camera={camera}
              riscos={riscos}
              aoTerminar={(risco, mensagens) => {
                setRiscos((r) => [...r, risco]);
                mensagens.forEach(enviar);
              }}
            />
          </>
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
        {desenhando && (
          <div
            className="lousa-aula__tintas"
            onPointerDown={(e) => e.stopPropagation()}
          >
            {TINTAS.map((t) => (
              <button
                key={t.hex}
                type="button"
                aria-label={`Cor ${t.nome}`}
                aria-pressed={cor === t.hex}
                style={{ "--tinta": t.hex } as React.CSSProperties}
                onClick={() => setCor(t.hex)}
              />
            ))}
            <button
              type="button"
              className="lousa-aula__apagar"
              onClick={() => {
                setRiscos([]);
                enviar({ tipo: "apagar-tracos" });
              }}
            >
              Apagar
            </button>
          </div>
        )}
      </div>

      <nav className="lousa-aula__barra">
        <button
          type="button"
          aria-label="Passo anterior"
          onClick={() => enviar({ tipo: "anterior" })}
        >
          <Icone nome="voltar" />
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
          <Icone nome="avancar" />
        </button>
        <button
          type="button"
          className="lousa-aula__caneta"
          aria-label="Caneta"
          aria-pressed={desenhando}
          disabled={!aula}
          onClick={() => setCaneta((v) => !v)}
        >
          <Icone nome="caneta" />
        </button>
        <button
          type="button"
          aria-label="Mais opções"
          aria-expanded={menu}
          onClick={() => setMenu((v) => !v)}
        >
          <Icone nome="mais" />
        </button>
      </nav>

      {menu && (
        <div className="lousa-aula__menu">
          <button
            type="button"
            aria-pressed={estado.quadroInteiro}
            onClick={() => escolher({ tipo: "quadro" })}
          >
            <Icone nome="quadro" />
            Quadro inteiro
          </button>
          <button
            type="button"
            aria-pressed={estado.destaque}
            onClick={() => escolher({ tipo: "destaque" })}
          >
            <Icone nome="destaque" />
            Destaque
          </button>
          <button
            type="button"
            onClick={() => {
              setMenu(false);
              setVerPassos(true);
            }}
          >
            <Icone nome="passos" />
            Passos
          </button>
          <button type="button" onClick={() => escolher({ tipo: "sair" })}>
            <Icone nome="trocar" />
            Trocar aula
          </button>
        </div>
      )}

      {verPassos && (
        <div className="lousa-aula__passos">
          <button type="button" onClick={() => setVerPassos(false)}>
            <Icone nome="fechar" />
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
