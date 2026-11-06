/// <reference path="../.astro/types.d.ts" />
/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly TURSO_DB_URL: string;
  readonly TURSO_AUTH_TOKEN: string;
  readonly ADMIN_PASSWORD: string;
  readonly ENCRYPTION_KEY: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module "notebookjs" {
  interface RenderedNotebook {
    render(): { outerHTML: string };
  }
  interface NotebookJs {
    parse(value: unknown): RenderedNotebook;
    executeJavaScript: boolean;
  }
  const nb: NotebookJs;
  export default nb;
}
