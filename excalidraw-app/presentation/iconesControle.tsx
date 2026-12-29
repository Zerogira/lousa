/** Ícones da tela do celular, do pack Lontra Icons. */
import {
  ArrowLeftRight,
  Ban,
  ChevronLeft,
  ChevronRight,
  Focus,
  List,
  Maximize,
  Monitor,
  MoreHorizontal,
  Pencil,
  Search,
  WifiOff,
  X,
} from "../lousa/lontra-icons";

const ICONES = {
  voltar: ChevronLeft,
  avancar: ChevronRight,
  caneta: Pencil,
  mais: MoreHorizontal,
  quadro: Maximize,
  destaque: Focus,
  passos: List,
  trocar: ArrowLeftRight,
  fechar: X,
  computador: Monitor,
  semSinal: WifiOff,
  recusado: Ban,
  busca: Search,
} as const;

export type NomeIcone = keyof typeof ICONES;

export const Icone = ({ nome }: { nome: NomeIcone }) => {
  const Desenho = ICONES[nome];
  return (
    <Desenho
      className="lousa-icone"
      strokeWidth={nome === "mais" || nome === "passos" ? 2.6 : 2}
    />
  );
};
