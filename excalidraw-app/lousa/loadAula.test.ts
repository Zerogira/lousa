import { extractExcalidrawJson } from "./loadAula";

describe("extractExcalidrawJson", () => {
  it("retorna o conteúdo intacto para .excalidraw comum", () => {
    const raw = '{"type":"excalidraw","version":2,"elements":[]}';
    expect(extractExcalidrawJson(raw)).toBe(raw);
  });

  it("extrai o bloco ```json entre %% de um .excalidraw.md", () => {
    const md = [
      "---",
      "excalidraw-plugin: parsed",
      "---",
      "# Text Elements",
      "%%",
      "# Drawing",
      "```json",
      '{"type":"excalidraw","version":2,"elements":[{"id":"1"}]}',
      "```",
      "%%",
    ].join("\n");

    expect(extractExcalidrawJson(md)).toBe(
      '{"type":"excalidraw","version":2,"elements":[{"id":"1"}]}',
    );
  });

  it("lança mensagem clara para bloco compressed-json", () => {
    const md = [
      "%%",
      "# Drawing",
      "```compressed-json",
      "N4IgLgngDgpiBcIYA...",
      "```",
      "%%",
    ].join("\n");

    expect(() => extractExcalidrawJson(md)).toThrow(/compressed-json/);
  });

  it("lança erro claro quando .excalidraw.md não tem bloco json", () => {
    const md = "---\nexcalidraw-plugin: parsed\n---\n%%\nsem bloco\n%%";
    expect(() => extractExcalidrawJson(md)).toThrow(/bloco ```json/i);
  });
});
