/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_ADMIN_EMAIL?: string
  readonly VITE_ADMIN_PASSWORD?: string
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_ANON_KEY?: string
  readonly VITE_SUPABASE_REPORTS_BUCKET?: string
  readonly VITE_SUPABASE_REPORTS_BUCKET_PUBLIC?: string
  readonly VITE_SUPABASE_SUCCESS_STORIES_BUCKET?: string
  readonly VITE_SUPABASE_SUCCESS_STORIES_BUCKET_PUBLIC?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}