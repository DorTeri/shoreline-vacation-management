/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the API. Defaults to `/api`, which the Vite dev server proxies to the backend. */
  readonly VITE_API_BASE_URL?: string
  /** Where the Vite dev server proxies `/api` (read by vite.config.ts). Defaults to http://localhost:3000. */
  readonly VITE_API_PROXY_TARGET?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
