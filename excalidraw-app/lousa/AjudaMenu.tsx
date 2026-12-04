import { useEffect, useRef, useState } from "react";

import { BordaRabiscada } from "./BordaRabiscada";

const AULA_TUTORIAL = {
  path: "tutorial-animacoes.excalidraw",
  title: "Como animar uma aula",
};

export const AjudaMenu = ({
  onAbrirTutorial,
}: {
  onAbrirTutorial: (aula: { path: string; title: string }) => void;
}) => {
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

  return (
    <div ref={containerRef} className="lousa-config lousa-ajuda">
      <button
        type="button"
        className="lousa-aulas__trigger lousa-config__trigger"
        aria-label="Ajuda"
        title="Ajuda"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
      >
        ?
        <BordaRabiscada raio={10} />
      </button>
      {open && (
        <div
          className="lousa-config__panel lousa-ajuda__panel"
          role="dialog"
          aria-label="Ajuda da lousa"
        >
          <BordaRabiscada />
          <div className="lousa-config__section-title">Passo, seção e peça</div>
          <p className="lousa-ajuda__p">
            Um <strong>passo</strong> é um quadro da aula (a moldura). Uma{" "}
            <strong>seção</strong> agrupa passos. Uma <strong>peça</strong> é
            cada forma, texto ou seta dentro do passo.
          </p>

          <div className="lousa-config__section-title">Seta</div>
          <p className="lousa-ajuda__p">
            Selecione a seta e use o painel Animação. Tipo de entrada: traçar
            (padrão), giz ou surgir. Ligue o fluxo para a bolinha; escolha cor,
            velocidade e sentido.
          </p>

          <div className="lousa-config__section-title">Card</div>
          <p className="lousa-ajuda__p">
            Selecione o card. Entrada: surgir, fade, crescer, giz (ou padrão).
            Ordem (1, 2, 3…) define quem entra primeiro. Destaque (foco) acende
            só essa peça no passo.
          </p>

          <div className="lousa-config__section-title">Quadro 2D e caminho</div>
          <p className="lousa-ajuda__p">
            No painel lateral, use os botões <strong>→ ↓ ← ↑</strong> para criar
            seções em qualquer direção do quadro sem sobreposição, e{" "}
            <strong>↑ / ↓</strong> nos passos para mudar a ordem da
            apresentação.
          </p>

          <div className="lousa-config__section-title">Aula de tutorial</div>
          <button
            type="button"
            className="lousa-ajuda__link"
            onClick={() => {
              setOpen(false);
              onAbrirTutorial(AULA_TUTORIAL);
            }}
          >
            Abrir “Como animar uma aula”
          </button>
        </div>
      )}
    </div>
  );
};
