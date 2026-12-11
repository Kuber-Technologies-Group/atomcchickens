/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Public origin of the API, e.g. https://api.atomcchickens.co.zw. Empty: same origin as the site. */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
