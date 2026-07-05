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
