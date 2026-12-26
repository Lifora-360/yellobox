import type { Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { appleSignIn } from './apple';
import { toE164 } from './domain';
import { turnOffAlerts } from './push';
import { supabase } from './supabase';
import type { AppKind, Profile, Role } from './types';

/** Which roles may use which app. Anyone else is signed out with a clear message. */
const ALLOWED: Record<AppKind, Role[]> = {
  customer: ['customer', 'guest'],
  partner: ['partner'],
  station: ['staff'],
};

const WRONG_APP: Record<AppKind, string> = {
  customer: 'This account belongs to a YelloBox team member. Please use the partner or station app.',
  partner: 'This account isn’t registered as a YelloBox partner. Ask the station to add the email address you sign in with, or use the customer app.',
  station: 'This account isn’t registered as station staff. Ask the owner to add the email address you sign in with.',
};

type AuthState = {
  app: AppKind;
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  notice: string | null;
  signInWithGoogle: () => Promise<string | null>;
  signInWithApple: () => Promise<string | null>;
  sendCode: (phone: string) => Promise<string | null>;
  verifyCode: (phone: string, code: string) => Promise<string | null>;
  continueAsGuest: () => Promise<string | null>;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ app, children }: { app: AppKind; children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  const loadProfile = useCallback(
    async (s: Session | null) => {
      if (!s) {
        setProfile(null);
        return;
      }
      let data: Profile | null = null;
      let error: unknown = null;
      try {
        ({ data, error } = await withTimeout(
          supabase.from('profiles').select('*').eq('id', s.user.id).single<Profile>(),
          STARTUP_TIMEOUT_MS,
        ));
      } catch (e) {
        error = e;
      }
      if (error || !data) {
        if (error) console.warn('[auth] could not load profile', error);
        setProfile(null);
        setNotice('We couldn’t load your account. Check your connection and try again.');
        return;
      }
      if (!data.active || !ALLOWED[app].includes(data.role)) {
        setNotice(data.active ? WRONG_APP[app] : 'This account has been switched off. Contact the station.');
        await supabase.auth.signOut();
        setProfile(null);
        return;
      }
      setProfile(data);
    },
    [app],
  );

  useEffect(() => {
    let alive = true;
    // The app shows nothing but its start screen until this finishes, so it must always finish:
    // a failed or slow session check (no network, an old saved session) falls through to sign-in.
    (async () => {
      try {
        const { data } = await withTimeout(supabase.auth.getSession(), STARTUP_TIMEOUT_MS);
        if (!alive) return;
        setSession(data.session);
        await loadProfile(data.session);
      } catch (e) {
        console.warn('[auth] could not restore the saved session', e);
        if (alive) setNotice('We couldn’t reach YelloBox. Check your internet and sign in again.');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      // Supabase's advice: don't call Supabase from inside this callback, or the client can lock up.
      // Run it straight after instead.
      setTimeout(() => void loadProfile(s), 0);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const value = useMemo<AuthState>(
    () => ({
      app,
      session,
      profile,
      loading,
      notice,
      async signInWithGoogle() {
        setNotice(null);
        const redirectTo = Linking.createURL('auth');
        const { data, error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
        });
        if (error || !data?.url) return friendly(error?.message ?? 'Google sign-in isn’t available right now.');
        const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
        if (res.type !== 'success') return null; // closed the Google window
        const back = new URL(res.url);
        const params = new URLSearchParams(back.search || back.hash.replace(/^#/, ''));
        const failed = params.get('error_description') ?? params.get('error');
        if (failed) return friendly(failed);
        const code = params.get('code');
        if (!code) return 'Google sign-in didn’t finish. Please try again.';
        const { error: swapError } = await supabase.auth.exchangeCodeForSession(code);
        return swapError ? friendly(swapError.message) : null;
      },
      async signInWithApple() {
        setNotice(null);
        const r = await appleSignIn();
        if (r.cancelled) return null;
        if (r.error) return /provider|audience/i.test(r.error) ? 'Apple sign-in isn’t switched on yet. Please use Google.' : friendly(r.error);
        // The name is saved just after sign-in, so read the profile again.
        const { data } = await supabase.auth.getSession();
        await loadProfile(data.session);
        return null;
      },
      async sendCode(phone) {
        setNotice(null);
        const e164 = toE164(phone);
        if (!e164) return 'Enter a 10-digit Indian mobile number.';
        // Anyone may get a code. The database gives an invited phone its partner or staff role
        // on first sign-in; anyone else becomes a customer and is turned away by the team apps.
        const { error } = await supabase.auth.signInWithOtp({ phone: e164, options: { shouldCreateUser: true } });
        return error ? friendly(error.message) : null;
      },
      async verifyCode(phone, code) {
        const e164 = toE164(phone);
        if (!e164) return 'Enter a 10-digit Indian mobile number.';
        const { error } = await supabase.auth.verifyOtp({ phone: e164, token: code.trim(), type: 'sms' });
        return error ? friendly(error.message) : null;
      },
      async continueAsGuest() {
        if (app !== 'customer') return 'Guest access is only in the customer app.';
        const { error } = await supabase.auth.signInAnonymously();
        return error ? friendly(error.message) : null;
      },
      async refreshProfile() {
        await loadProfile(session);
      },
      async signOut() {
        // Never let a slow connection keep someone signed in.
        await withTimeout(turnOffAlerts(), 4000).catch(() => {});
        await supabase.auth.signOut();
      },
    }),
    [app, session, profile, loading, notice, loadProfile],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside <AuthProvider>');
  return v;
}

const STARTUP_TIMEOUT_MS = 12000;

function withTimeout<T>(p: PromiseLike<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms);
    Promise.resolve(p).then(
      (v) => { clearTimeout(timer); resolve(v); },
      (e) => { clearTimeout(timer); reject(e); },
    );
  });
}

function friendly(msg: string) {
  if (/signups not allowed|user not found/i.test(msg)) return 'This number isn’t registered for this app.';
  if (/expired|invalid/i.test(msg)) return 'That code didn’t work. Check it or ask for a new one.';
  if (/rate|too many/i.test(msg)) return 'Too many attempts. Please wait a minute and try again.';
  if (/phone provider|sms provider|error sending/i.test(msg)) return 'We couldn’t send a code right now. Please try again later.';
  if (/anonymous sign-ins are disabled/i.test(msg)) return 'Guest checkout isn’t available yet. Please sign in with Google.';
  if (/provider is not enabled|unsupported provider/i.test(msg)) return 'Google sign-in isn’t switched on yet. The station is setting it up.';
  return msg;
}
