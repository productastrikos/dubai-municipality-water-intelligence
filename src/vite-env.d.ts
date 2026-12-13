/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Optional. When set, the asset panel shows a Street View button. Put it in .env.local; never in source. */
  readonly VITE_GOOGLE_MAPS_KEY?: string;
  /** Backend REST base URL (reserved; frontend-only today). Set in .env.production. */
  readonly VITE_API_URL?: string;
  /** Backend websocket URL (reserved). Same host as the API. */
  readonly VITE_SOCKET_URL?: string;
}
interface ImportMeta { readonly env: ImportMetaEnv }
