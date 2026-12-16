import { useEffect } from "react";

import { QrCode } from "../presentation/TelaControle";
import { linkDoControle } from "../presentation/controleRemoto";
import { useVinculo, vinculo } from "../presentation/vinculoCelular";

import "./VinculoCelular.scss";

/** QR da tela inicial: abre a sala e mostra o estado do vínculo. */
export const QrDoVinculo = () => {
  const { sala, status } = useVinculo();
  useEffect(() => {
    vinculo.ligar();
  }, []);
  return (
    <div className="lousa-vinculo">
      {sala ? (
        <QrCode texto={linkDoControle(sala)} tamanho={132} />
      ) : (
        <div className="lousa-vinculo__vazio" />
      )}
      <div className="lousa-vinculo__texto">
        <strong>Celular</strong>
        <span>
          {status === "conectado"
            ? "Vinculado. Escolha a aula pelo celular."
            : status === "erro"
            ? "Sem conexão com o servidor de vínculo."
            : "Aponte a câmera para escolher e controlar a aula pelo celular."}
        </span>
        {status === "conectado" && (
          <button type="button" onClick={() => vinculo.novaSala()}>
            Desvincular
          </button>
        )}
      </div>
    </div>
  );
};

/** Pergunta no computador antes de um celular novo assumir o controle. */
export const ConfirmacaoVinculo = () => {
  const { pedido } = useVinculo();
  if (!pedido) {
    return null;
  }
  return (
    <div
      className="lousa-vinculo-pedido"
      role="alertdialog"
      aria-live="assertive"
    >
      <strong>Um celular quer controlar esta Lousa</strong>
      <span>Aceite só se for o seu.</span>
      <div>
        <button type="button" className="is-sim" onClick={pedido.aceitar}>
          Aceitar
        </button>
        <button type="button" onClick={pedido.recusar}>
          Recusar
        </button>
      </div>
    </div>
  );
};
