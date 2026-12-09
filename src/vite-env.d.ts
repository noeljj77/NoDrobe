/// <reference types="vite/client" />

declare const __APP_VERSION__: string

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_ANON_KEY?: string
  /** "true" once the Google provider is set up in Supabase (see DEPLOYMENT.md). */
  readonly VITE_GOOGLE_SIGN_IN?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
