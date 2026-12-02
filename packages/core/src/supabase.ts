import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

// The YelloBox project. The publishable key is public by design (it ships inside every app);
// row-level security in the database decides what each person can do. A .env file can override both.
const DEFAULT_URL = 'https://ziagdmjroqxtvcnybehj.supabase.co';
const DEFAULT_KEY = 'sb_publishable_hHiK6tjh5ce3s42thKOhKQ_Hw0mJPKq';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL || DEFAULT_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || DEFAULT_KEY;

export const isConfigured = Boolean(url && anonKey);

/**
 * One client per app. All three apps talk to the same Supabase project;
 * what each user can read or change is enforced by row-level security in the database.
 */
export const supabase = createClient(url, anonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    // Google sign-in returns a one-time code to the app, which is swapped for a session.
    flowType: 'pkce',
  },
});

// Refresh tokens only while the app is in the foreground.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
