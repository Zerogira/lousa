import { ConexaoReserva, lerEnvelope, topicoDoPc } from "./canalReserva";

describe("canalReserva", () => {
  it("lê só mensagens com envelope válido", () => {
    const msg = JSON.stringify({ celular: "abc", dado: { tipo: "ola" } });
    expect(lerEnvelope(msg)).toEqual({ celular: "abc", dado: { tipo: "ola" } });
    expect(lerEnvelope(JSON.stringify({ outro: 1 }))).toBeNull();
    expect(lerEnvelope("{")).toBeNull();
    expect(topicoDoPc("x1")).toBe("lousa/x1/pc");
  });

  it("imita a conexão do PeerJS: abre, recebe, envia e fecha", () => {
    const enviados: unknown[] = [];
    const recebidos: unknown[] = [];
    let fechou = false;
    const c = new ConexaoReserva("cel", (d) => enviados.push(d));
    c.on("data", (d) => recebidos.push(d));
    c.on("close", () => {
      fechou = true;
    });
    c.send({ tipo: "antes" });
    c.emitir("open");
    c.emitir("data", { tipo: "proximo" });
    c.send({ tipo: "estado" });
    c.close();
    expect(enviados).toEqual([{ tipo: "estado" }, { tipo: "tchau" }]);
    expect(recebidos).toEqual([{ tipo: "proximo" }]);
    expect(fechou).toBe(true);
    expect(c.open).toBe(false);
  });
});
