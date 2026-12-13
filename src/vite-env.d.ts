/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Optional. When set, the asset panel shows a Street View button. Put it in .env.local; never in source. */
  readonly VITE_GOOGLE_MAPS_KEY?: string;
}
interface ImportMeta { readonly env: ImportMetaEnv }
