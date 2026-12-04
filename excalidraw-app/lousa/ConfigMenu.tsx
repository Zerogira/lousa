import { useEffect, useRef, useState } from "react";

import { BordaRabiscada } from "./BordaRabiscada";
import { TEMAS } from "./temas";

import type {
  LousaConfig,
  LousaPassosPosicao,
  LousaVelocidade,
} from "./config";

interface ConfigMenuProps {
  config: LousaConfig;
  compact?: boolean;
  onChange: (patch: Partial<LousaConfig>) => void;
  pastaAulas?: string;
  onChangePasta?: (pasta: string) => void;
}

const VELOCIDADES: Array<{ value: LousaVelocidade; label: string }> = [
  { value: "lenta", label: "lenta" },
  { value: "normal", label: "normal" },
  { value: "rapida", label: "rápida" },
];

const POSICOES: Array<{ value: LousaPassosPosicao; label: string }> = [
  { value: "direita", label: "painel direito" },
  { value: "esquerda", label: "card à esquerda" },
];

export const ConfigMenu = ({
  config,
  compact = false,
  onChange,
  pastaAulas,
  onChangePasta,
}: ConfigMenuProps) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const handleOutsidePointerDown = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", handleOutsidePointerDown, true);
    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener(
        "pointerdown",
        handleOutsidePointerDown,
        true,
      );
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [open]);

  const renderToggle = (
    key: keyof LousaConfig,
    label: string,
    checked: boolean,
  ) => (
    <label className="lousa-config__row">
      <span className="lousa-config__label">{label}</span>
      <input
        type="checkbox"
        className="lousa-config__check"
        checked={checked}
        onChange={(e) => onChange({ [key]: e.target.checked })}
      />
    </label>
  );

  return (
    <div ref={containerRef} className="lousa-config">
      <button
        type="button"
        className={
          compact
            ? "lousa-aulas__trigger lousa-config__trigger"
            : "lousa-aulas__trigger lousa-config__trigger"
        }
        aria-label="Configurações"
        title="Configurações"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
      >
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
        <BordaRabiscada raio={10} />
      </button>

      {open && (
        <div
          className="lousa-config__panel"
          role="dialog"
          aria-label="Configurações da lousa"
        >
          <BordaRabiscada />
          <div className="lousa-config__section-title">Molduras</div>
          {renderToggle("bordaEditor", "Borda no editor", config.bordaEditor)}
          {renderToggle(
            "bordaApresentacao",
            "Borda na apresentação",
            config.bordaApresentacao,
          )}

          <div className="lousa-config__section-title">Animações</div>
          {renderToggle("animacoes", "Animações ligadas", config.animacoes)}
          <div className="lousa-config__row lousa-config__row--stack">
            <span className="lousa-config__label">Velocidade</span>
            <div className="lousa-config__pills">
              {VELOCIDADES.map((v) => (
                <button
                  key={v.value}
                  type="button"
                  className={
                    config.velocidade === v.value
                      ? "lousa-config__pill is-active"
                      : "lousa-config__pill"
                  }
                  onClick={() => onChange({ velocidade: v.value })}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>
          {renderToggle("giz", "Giz nas peças novas", config.giz)}
          {renderToggle("fluxo", "Fluxo nas setas", config.fluxo)}
          {renderToggle("destaque", "Destaque (foco)", config.destaque)}

          <div className="lousa-config__section-title">Interface</div>
          <div className="lousa-config__row lousa-config__row--stack">
            <span className="lousa-config__label">Tema</span>
            <div className="lousa-config__pills">
              {TEMAS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={
                    config.tema === t.id
                      ? "lousa-config__pill is-active"
                      : "lousa-config__pill"
                  }
                  onClick={() => onChange({ tema: t.id })}
                >
                  {t.nome}
                </button>
              ))}
            </div>
          </div>
          {renderToggle(
            "painelPassos",
            "Painel de passos (P)",
            config.painelPassos,
          )}
          {renderToggle("barraBaixo", "Barra de baixo (B)", config.barraBaixo)}
          {renderToggle(
            "telaCheia",
            "Tela cheia ao apresentar",
            config.telaCheia,
          )}
          {renderToggle(
            "mostrarCaminho",
            "Mostrar caminho no quadro",
            config.mostrarCaminho,
          )}
          <div className="lousa-config__row lousa-config__row--stack">
            <span className="lousa-config__label">Onde ficam os passos</span>
            <div className="lousa-config__pills">
              {POSICOES.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  className={
                    config.posicaoPassos === p.value
                      ? "lousa-config__pill is-active"
                      : "lousa-config__pill"
                  }
                  onClick={() => onChange({ posicaoPassos: p.value })}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          {onChangePasta && (
            <label className="lousa-config__row lousa-config__row--stack">
              <span className="lousa-config__label">Pasta de aulas</span>
              <input
                className="lousa-config__input"
                key={pastaAulas || "aulas"}
                defaultValue={pastaAulas || "aulas"}
                spellCheck={false}
                aria-label="Pasta de aulas"
                onBlur={(e) => {
                  const pasta = e.target.value.trim();
                  if (pasta && pasta !== pastaAulas) {
                    onChangePasta(pasta);
                  }
                }}
              />
            </label>
          )}
        </div>
      )}
    </div>
  );
};
