/** Ícones da tela do celular: traço de 2 px numa grade de 24. */
const CAMINHOS = {
  voltar: "M15 5l-7 7 7 7",
  avancar: "M9 5l7 7-7 7",
  caneta: "M4 20l4-1L19 8a2.1 2.1 0 00-3-3L5 16l-1 4zM14 7l3 3",
  mais: "M5 12h.01M12 12h.01M19 12h.01",
  quadro: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5",
  destaque: "M12 3v3M12 18v3M3 12h3M18 12h3M12 9a3 3 0 100 6 3 3 0 000-6z",
  passos: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
  trocar: "M4 8h13l-3-3M20 16H7l3 3",
  fechar: "M6 6l12 12M18 6L6 18",
  computador: "M3 5h18v11H3zM9 20h6M12 16v4",
  semSinal:
    "M3 3l18 18M8.5 12.5a5 5 0 016-.8M5 9a10 10 0 013-2M12 5a12 12 0 018 4M12 18h.01",
  recusado: "M12 3a9 9 0 100 18 9 9 0 000-18zM6 6l12 12",
  busca: "M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4",
} as const;

export type NomeIcone = keyof typeof CAMINHOS;

export const Icone = ({ nome }: { nome: NomeIcone }) => (
  <svg
    className="lousa-icone"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={nome === "mais" || nome === "passos" ? 2.6 : 2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={CAMINHOS[nome]} />
  </svg>
);
