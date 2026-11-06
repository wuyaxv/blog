import { describe, expect, it } from "vitest";
import { isNotebookFile, renderNotebook } from "./notebook";
import { prerender as postAttachmentsPrerender } from "../pages/[post]/share/[file]";
import { prerender as commonAttachmentsPrerender } from "../pages/share/[name]";

function notebook(cells: unknown[]): string {
  return JSON.stringify({
    cells,
    metadata: { kernelspec: { language: "python", name: "python3" } },
    nbformat: 4,
    nbformat_minor: 5,
  });
}

describe("isNotebookFile", () => {
  it("matches .ipynb case-insensitively", () => {
    expect(isNotebookFile("analysis.ipynb")).toBe(true);
    expect(isNotebookFile("ANALYSIS.IPYNB")).toBe(true);
    expect(isNotebookFile("analysis.ipynb.json")).toBe(false);
    expect(isNotebookFile("analysis.py")).toBe(false);
  });
});

describe("renderNotebook", () => {
  it("renders markdown, code and stream output as static HTML", () => {
    const html = renderNotebook(notebook([
      {
        cell_type: "markdown",
        source: ["# Analysis\n", "Markdown **works** with math $E=mc^2$."],
      },
      {
        cell_type: "code",
        execution_count: 3,
        source: ["print('hello')"],
        outputs: [{ output_type: "stream", name: "stdout", text: ["hello\n"] }],
      },
    ]), "analysis.ipynb");

    expect(html).toContain('class="nb-notebook"');
    expect(html).toContain('class="nb-cell nb-markdown-cell"');
    expect(html).toContain("<h1>Analysis</h1>");
    expect(html).toContain("Markdown <strong>works</strong>");
    expect(html).toContain("$E=mc^2$");
    expect(html).toContain('data-language="python"');
    expect(html).toContain('data-prompt-number="3"');
    expect(html).toContain("print('hello')");
    expect(html).toContain('<pre class="nb-stdout">hello\n</pre>');
  });

  it("merges adjacent string and array stream outputs without commas", () => {
    const html = renderNotebook(notebook([
      {
        cell_type: "code",
        execution_count: 1,
        source: "print()",
        outputs: [
          { output_type: "stream", name: "stdout", text: "first\n" },
          { output_type: "stream", name: "stdout", text: ["second\n", "third\n"] },
        ],
      },
    ]));
    expect(html).toContain("first\nsecond\nthird\n");
    expect(html).not.toContain(",third");
  });

  it("renders embedded PNG output without external execution", () => {
    const html = renderNotebook(notebook([
      {
        cell_type: "code",
        execution_count: 1,
        source: "plot()",
        outputs: [{
          output_type: "display_data",
          data: { "image/png": ["iVBORw0KGgo=", "\n"] },
        }],
      },
    ]));
    expect(html).toContain('class="nb-image-output"');
    expect(html).toContain('src="data:image/png;base64,iVBORw0KGgo="');
  });

  it("sanitizes notebook HTML and removes JavaScript outputs", () => {
    const html = renderNotebook(notebook([
      {
        cell_type: "markdown",
        source: "<script>alert('markdown')</script><img src=\"x\" onerror=\"alert('event')\">",
      },
      {
        cell_type: "code",
        source: "display()",
        outputs: [
          {
            output_type: "display_data",
            data: { "text/html": "<strong>Safe</strong><script>alert('html')</script>" },
          },
          {
            output_type: "display_data",
            data: { "application/javascript": "alert('output')" },
          },
        ],
      },
    ]));

    expect(html).toContain("<strong>Safe</strong>");
    expect(html).not.toContain("<script");
    expect(html).not.toContain("onerror");
    expect(html).not.toContain("alert('output')");
    expect(html).toContain("JavaScript output is disabled for this notebook.");
  });

  it("keeps a text alternative when an output also contains JavaScript", () => {
    const html = renderNotebook(notebook([
      {
        cell_type: "code",
        source: "display()",
        outputs: [{
          output_type: "display_data",
          data: {
            "application/javascript": "alert('hidden')",
            "text/plain": "Safe textual result",
          },
        }],
      },
    ]));
    expect(html).toContain("Safe textual result");
    expect(html).not.toContain("alert('hidden')");
  });

  it("rejects malformed JSON and objects without cells", () => {
    expect(() => renderNotebook("not json", "broken.ipynb")).toThrow(
      "[notebook] broken.ipynb is not valid JSON",
    );
    expect(() => renderNotebook("{}", "empty.ipynb")).toThrow(
      "[notebook] empty.ipynb has no cells array",
    );
    expect(() => renderNotebook("[]", "array.ipynb")).toThrow(
      "[notebook] array.ipynb must contain a notebook object",
    );
  });
});

describe("SSR attachment routes", () => {
  it("prerenders raw attachments so absPath props are available", () => {
    expect(postAttachmentsPrerender).toBe(true);
    expect(commonAttachmentsPrerender).toBe(true);
  });
});
