import { render, screen } from "@testing-library/react";

import { MarkdownSimples } from "./markdownSimples";

describe("MarkdownSimples", () => {
  it("renderiza títulos, listas, negrito, código, tabela e link https", () => {
    const md = [
      "# Título 1",
      "## Subtítulo",
      "### Seção",
      "Texto com **negrito** e `codigo` e [Docs](https://exemplo.com/a).",
      "",
      "- Item A",
      "- Item B",
      "",
      "1. Primeiro",
      "2. Segundo",
      "",
      "```py",
      "print(1)",
      "```",
      "",
      "| Col A | Col B |",
      "|---|---|",
      "| X | Y |",
    ].join("\n");

    const { container } = render(<MarkdownSimples texto={md} />);
    expect(container.querySelector("h1")?.textContent).toBe("Título 1");
    expect(container.querySelector("h2")?.textContent).toBe("Subtítulo");
    expect(container.querySelector("h3")?.textContent).toBe("Seção");
    expect(container.querySelector("strong")?.textContent).toBe("negrito");
    expect(container.querySelector("pre code")?.textContent).toBe("print(1)");
    expect(container.querySelectorAll("ul li")).toHaveLength(2);
    expect(container.querySelectorAll("ol li")).toHaveLength(2);
    expect(container.querySelectorAll("table tbody tr")).toHaveLength(1);
    const link = screen.getByRole("link", { name: "Docs" });
    expect(link.getAttribute("href")).toBe("https://exemplo.com/a");
  });

  it("não executa HTML cru e bloqueia links javascript:", () => {
    const md = "Texto <b>cru</b> e [perigo](javascript:alert(1)).";
    const { container } = render(<MarkdownSimples texto={md} />);
    expect(container.querySelector("b")).toBeNull();
    expect(container.textContent).toContain("<b>cru</b>");
    expect(container.querySelector("a")).toBeNull();
    expect(container.textContent).toContain("perigo");
  });
});
