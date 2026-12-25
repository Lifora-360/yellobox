import { Button, Crate, Emblem, Field, Notice, Text, Wordmark, brand, radius, space, useTheme, type InCrate } from '@yellobox/ui';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { AppleButton } from './apple';
import { useAuth } from './auth';
import { BUILD } from './build';
import { prettyPhone, toE164 } from './domain';
import { isConfigured } from './supabase';
import type { AppKind } from './types';

/** Each app has its own backdrop, so people who hold two of them can tell which one is open. */
const LOOK: Record<AppKind, { bg: string | null; vessels: InCrate[] }> = {
  customer: {
    bg: null,
    vessels: [
      { id: 'a', kind: 'tumbler' },
      { id: 'b', kind: 'plate' },
      { id: 'c', kind: 'tiffin' },
      { id: 'd', kind: 'kadai' },
      { id: 'e', kind: 'cup' },
    ],
  },
  partner: { bg: brand.banyan, vessels: [{ id: 'a', kind: 'tiffin' }, { id: 'b', kind: 'plate' }, { id: 'c', kind: 'cooker' }] },
  station: { bg: '#1F3A4A', vessels: [{ id: 'a', kind: 'pot' }, { id: 'b', kind: 'plate' }, { id: 'c', kind: 'lamp' }, { id: 'd', kind: 'tumbler' }] },
};

function GoogleButton({ onPress, loading }: { onPress: () => void; loading: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy: loading }}
      disabled={loading}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 58,
        borderRadius: radius.md + 2,
        backgroundColor: '#FFFFFF',
        flexDirection: 'row',
        gap: space.md,
        alignItems: 'center',
        justifyContent: 'center',
        transform: [{ scale: pressed ? 0.975 : 1 }],
      })}>
      {loading ? (
        <ActivityIndicator color={brand.ink} />
      ) : (
        <>
          <Svg width={22} height={22} viewBox="0 0 48 48">
            <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
            <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
            <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
            <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
          </Svg>
          <Text variant="heading" color={brand.ink}>Continue with Google</Text>
        </>
      )}
    </Pressable>
  );
}

/**
 * Sign-in shared by all three apps: Continue with Google, and with Apple on iPhones. Each app passes its own wording.
 * The mobile-number code is kept behind a small link for the older test accounts.
 */
export function SignIn({ appName, headline, intro, allowGuest }: { appName: string; headline: string; intro: string; allowGuest?: boolean }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { signInWithGoogle, signInWithApple, sendCode, verifyCode, continueAsGuest, notice, app } = useAuth();
  const [usePhone, setUsePhone] = useState(false);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState<'google' | 'apple' | 'guest' | 'phone' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const look = LOOK[app];
  const onDark = !!look.bg;
  const text = onDark ? '#FFFFFF' : t.text;

  const run = async (what: NonNullable<typeof busy>, fn: () => Promise<string | null>, after?: () => void) => {
    setBusy(what);
    setError(null);
    const err = await fn();
    setBusy(null);
    if (err) setError(err);
    else after?.();
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: look.bg ?? t.bg }}>
      {onDark ? <StatusBar style="light" /> : null}
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === 'ios' ? 'on-drag' : 'none'} showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + space.xl }}>
        <View style={{ paddingHorizontal: space.xl, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <Emblem size={58} tone={onDark ? 'onGreen' : 'auto'} />
          <View>
            <Wordmark color={text} size={25} />
            {app !== 'customer' ? <Text variant="small" color={text}>{appName}</Text> : null}
          </View>
        </View>

        <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: space.xl, paddingVertical: space.xl }}>
          {!usePhone ? <Text variant="hero" color={text}>{headline}</Text> : null}
        </View>

        <Crate square size={102} vessels={usePhone ? [] : look.vessels} bodyStyle={{ marginHorizontal: 0, paddingHorizontal: space.xl, paddingBottom: Math.max(insets.bottom, space.lg) + space.sm, gap: space.md }}>
          <Text variant={usePhone ? 'title' : 'body'} color={brand.ink} style={{ marginVertical: 4 }}>
            {!usePhone ? intro : sent ? 'Enter the code' : 'Your mobile number'}
          </Text>
          {!isConfigured ? <Notice tone="danger" text="The app isn’t connected to the database yet. Add the Supabase URL and key to this app’s .env file." /> : null}
          {notice ? <Notice tone="danger" text={notice} /> : null}
          {error && !usePhone ? <Notice tone="danger" text={error} /> : null}

          {!usePhone ? (
            <>
              <GoogleButton loading={busy === 'google'} onPress={() => run('google', signInWithGoogle)} />
              <AppleButton busy={busy === 'apple'} onPress={() => run('apple', signInWithApple)} />
              {allowGuest ? <Button title="Continue as guest" kind="secondary" onCrate loading={busy === 'guest'} onPress={() => run('guest', continueAsGuest)} /> : null}
            </>
          ) : (
            <View style={{ backgroundColor: t.surface, borderRadius: radius.lg, padding: space.lg, gap: space.lg }}>
              {!sent ? (
                <>
                  <Field
                    label="Mobile number"
                    value={phone}
                    onChangeText={setPhone}
                    keyboardType="phone-pad"
                    autoComplete="tel"
                    placeholder="10-digit mobile"
                    maxLength={16}
                    error={error ?? undefined}
                    hint={app === 'customer' ? undefined : 'Use the number the station registered.'}
                  />
                  <Button title="Send code" loading={busy === 'phone'} onPress={() => run('phone', () => sendCode(phone), () => setSent(true))} />
                </>
              ) : (
                <>
                  <Field
                    label={`Sent by SMS to ${prettyPhone(toE164(phone)) || phone}`}
                    value={code}
                    onChangeText={setCode}
                    keyboardType="number-pad"
                    autoComplete="one-time-code"
                    textContentType="oneTimeCode"
                    maxLength={6}
                    placeholder="6-digit code"
                    error={error ?? undefined}
                  />
                  <Button title="Verify and continue" loading={busy === 'phone'} disabled={code.trim().length < 6} onPress={() => run('phone', () => verifyCode(phone, code))} />
                  <Button title="Change number" kind="quiet" onPress={() => { setSent(false); setCode(''); setError(null); }} />
                </>
              )}
            </View>
          )}
          <Button
            title={usePhone ? 'Back to Google sign-in' : 'Use a mobile number instead'}
            kind="quiet"
            onCrate
            small
            style={{ alignSelf: 'center' }}
            onPress={() => { setUsePhone(!usePhone); setSent(false); setCode(''); setError(null); }}
          />
          {BUILD ? <Text variant="small" color={brand.ink} style={{ textAlign: 'center' }}>{`build ${BUILD}`}</Text> : null}
        </Crate>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
