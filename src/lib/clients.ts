import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'
import { createClient } from '@supabase/supabase-js'

import { appConfig } from './config'

const firebaseApp = initializeApp(appConfig.firebase)

export const auth = getAuth(firebaseApp)

export const db = getFirestore(firebaseApp)

export const supabase = createClient(
  appConfig.supabase.url,
  appConfig.supabase.anonKey,
)