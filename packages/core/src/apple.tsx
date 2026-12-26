/**
 * Sign in with Apple, on iPhones only. Apple asks for it in any app that offers Google sign-in.
 * Needs the Apple provider switched on in Supabase, with the three bundle ids as its client ids.
 */
import { radius } from '@yellobox/ui';
import * as Apple from 'expo-apple-authentication';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { supabase } from './supabase';

type AppleResult = { cancelled: true } | { cancelled: false; error: string | null };

/** Ask Apple who this is, then sign in to Supabase with the answer. */
export async function appleSignIn(): Promise<AppleResult> {
  let who: Apple.AppleAuthenticationCredential;
  try {
    who = await Apple.signInAsync({ requestedScopes: [Apple.AppleAuthenticationScope.FULL_NAME, Apple.AppleAuthenticationScope.EMAIL] });
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') return { cancelled: true };
    return { cancelled: false, error: 'Apple sign-in didn’t finish. Please try again.' };
  }
  if (!who.identityToken) return { cancelled: false, error: 'Apple sign-in didn’t finish. Please try again.' };
  const { data, error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: who.identityToken });
  if (error) return { cancelled: false, error: error.message };
  // Apple gives the name only the first time, and never inside the token, so keep it now.
  const name = [who.fullName?.givenName, who.fullName?.familyName].filter(Boolean).join(' ');
  if (name && data.user) await supabase.from('profiles').update({ full_name: name }).eq('id', data.user.id).is('full_name', null);
  return { cancelled: false, error: null };
}

/** Apple's own button, as its rules ask. Shows nothing on Android. */
export function AppleButton({ onPress, busy }: { onPress: () => void; busy: boolean }) {
  const [here, setHere] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'ios') Apple.isAvailableAsync().then(setHere, () => {});
  }, []);
  if (!here) return null;
  return (
    <Apple.AppleAuthenticationButton
      buttonType={Apple.AppleAuthenticationButtonType.CONTINUE}
      buttonStyle={Apple.AppleAuthenticationButtonStyle.BLACK}
      cornerRadius={radius.md + 2}
      style={{ height: 58, opacity: busy ? 0.6 : 1 }}
      onPress={() => { if (!busy) onPress(); }}
    />
  );
}
