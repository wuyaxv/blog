import nb from "notebookjs";

const JAVASCRIPT_MIME = "application/javascript";
const JAVASCRIPT_DISABLED = "JavaScript output is disabled for this notebook.";

export function isNotebookFile(name: string): boolean {
  return name.toLowerCase().endsWith(".ipynb");
}

/** Normalize valid output shapes and remove active JavaScript before rendering. */
function prepareOutputs(notebook: any) {
  for (const worksheet of notebook.worksheets ?? [{ cells: notebook.cells }]) {
    for (const cell of worksheet.cells ?? []) {
      for (const output of cell.outputs ?? []) {
        // nbformat allows string | string[]. notebookjs merges adjacent streams
        // with Array.concat, so normalize to arrays to avoid injected commas.
        if (output.output_type === "stream" && typeof output.text === "string") {
          output.text = [output.text];
        }
        if (output.data && Object.hasOwn(output.data, JAVASCRIPT_MIME)) {
          delete output.data[JAVASCRIPT_MIME];
          if (Object.keys(output.data).length === 0) {
            output.data["text/plain"] = JAVASCRIPT_DISABLED;
          }
        }
        if (Object.hasOwn(output, JAVASCRIPT_MIME)) {
          delete output[JAVASCRIPT_MIME];
          if (!output.data) output["text/plain"] = JAVASCRIPT_DISABLED;
        }
      }
    }
  }
}

/**
 * Render a notebook to a sanitized static HTML fragment with notebookjs.
 * No notebook JavaScript is executed at build time or in the reader's browser.
 */
export function renderNotebook(source: string, name = "notebook.ipynb"): string {
  let document: any;
  try {
    document = JSON.parse(source);
  } catch (error) {
    throw new Error(`[notebook] ${name} is not valid JSON`, { cause: error });
  }
  if (!document || typeof document !== "object" || Array.isArray(document)) {
    throw new Error(`[notebook] ${name} must contain a notebook object`);
  }
  if (!Array.isArray(document.cells) && !Array.isArray(document.worksheets)) {
    throw new Error(`[notebook] ${name} has no cells array`);
  }

  nb.executeJavaScript = false;
  try {
    prepareOutputs(document);
    return nb.parse(document).render().outerHTML;
  } catch (error) {
    throw new Error(`[notebook] Failed to render ${name}`, { cause: error });
  }
}
