const env = import.meta.env

const parseBoolean = (value: string | undefined, fallback: boolean) => {
  if (value === undefined) {
    return fallback
  }

  return value.toLowerCase() === 'true'
}

export const appConfig = {
  adminEmail: env.VITE_ADMIN_EMAIL ?? 'admin@gmail.com',
  adminPassword: env.VITE_ADMIN_PASSWORD ?? '123456',
  firebase: {
    apiKey: 'AIzaSyDoJumJxsvqOcEDOgAOQ6DvxPZNGQaY53g',
    authDomain: 'healtrack-2a168.firebaseapp.com',
    projectId: 'healtrack-2a168',
    storageBucket: 'healtrack-2a168.firebasestorage.app',
    messagingSenderId: '578288858034',
    appId: '1:578288858034:web:73ed7c6b9af40b40486aab',
    measurementId: 'G-XP5MN69HLL',
  },
  supabase: {
    url: env.VITE_SUPABASE_URL ?? 'https://lxcxlszzcioestdoesmk.supabase.co',
    anonKey:
      env.VITE_SUPABASE_ANON_KEY ??
      'sb_publishable_wAAoTChOCvPo2IeOBNrwUQ__bYKKrZV',
    reportsBucket: env.VITE_SUPABASE_REPORTS_BUCKET ?? 'report-evidence',
    reportsBucketPublic: parseBoolean(
      env.VITE_SUPABASE_REPORTS_BUCKET_PUBLIC,
      true,
    ),
    storiesBucket:
      env.VITE_SUPABASE_SUCCESS_STORIES_BUCKET ?? 'success-stories',
    storiesBucketPublic: parseBoolean(
      env.VITE_SUPABASE_SUCCESS_STORIES_BUCKET_PUBLIC,
      true,
    ),
  },
} as const