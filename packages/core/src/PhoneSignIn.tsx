import { Button, Card, Emblem, Field, Screen, Text, Wordmark, space, useTheme } from '@yellobox/ui';
import { useState } from 'react';
import { View } from 'react-native';

import { useAuth } from './auth';
import { BUILD } from './build';
import { prettyPhone, toE164 } from './domain';
import { isConfigured } from './supabase';

/**
 * Sign-in shared by all three apps: Continue with Google. Each app passes its own wording.
 * The mobile-number code is kept behind a small link for the older test accounts.
 */
export function SignIn({ appName, intro, allowGuest }: { appName: string; intro: string; allowGuest?: boolean }) {
  const t = useTheme();
  const { signInWithGoogle, sendCode, verifyCode, continueAsGuest, notice, app } = useAuth();
  const [usePhone, setUsePhone] = useState(false);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (fn: () => Promise<string | null>, after?: () => void) => {
    setBusy(true);
    setError(null);
    const err = await fn();
    setBusy(false);
    if (err) setError(err);
    else after?.();
  };

  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: space.md, paddingTop: space.xl }}>
        <Emblem size={88} onDark={app !== 'customer'} />
        <Wordmark />
        <Text variant="label" muted>
          {BUILD ? `${appName} · build ${BUILD}` : appName}
        </Text>
      </View>
      <Card>
        <Text variant="title">{sent ? 'Enter the code' : 'Sign in'}</Text>
        <Text muted>{sent ? `We sent a 6-digit code to ${prettyPhone(toE164(phone)) || phone} by SMS.` : usePhone ? 'Use the mobile number the station registered.' : intro}</Text>
        {!isConfigured ? (
          <Text variant="small" color={t.danger}>
            The app isn’t connected to the database yet. Add the Supabase URL and key to this app’s .env file.
          </Text>
        ) : null}
        {notice ? <Text variant="small" color={t.danger}>{notice}</Text> : null}
        {!usePhone ? (
          <>
            {error ? <Text variant="small" color={t.danger}>{error}</Text> : null}
            <Button title="Continue with Google" icon="logo-google" loading={busy} onPress={() => run(signInWithGoogle)} />
          </>
        ) : !sent ? (
          <>
            <Field
              label="Mobile number"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              autoComplete="tel"
              placeholder="10-digit mobile"
              maxLength={14}
              error={error ?? undefined}
            />
            <Button title="Send code" loading={busy} onPress={() => run(() => sendCode(phone), () => setSent(true))} />
          </>
        ) : (
          <>
            <Field
              label="Code"
              value={code}
              onChangeText={setCode}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              maxLength={6}
              placeholder="6-digit code"
              error={error ?? undefined}
            />
            <Button title="Verify and continue" loading={busy} disabled={code.trim().length < 6} onPress={() => run(() => verifyCode(phone, code))} />
            <Button title="Change number" kind="secondary" onPress={() => { setSent(false); setCode(''); setError(null); }} />
          </>
        )}
        <Button
          title={usePhone ? 'Back to Google sign-in' : 'Use a mobile number instead'}
          kind="secondary"
          small
          onPress={() => { setUsePhone(!usePhone); setSent(false); setCode(''); setError(null); }}
        />
      </Card>
      {allowGuest && !sent ? (
        <Card flat>
          <Text variant="heading">Just once?</Text>
          <Text muted>Book a single pickup without an account. You pay by weight.</Text>
          <Button title="Continue as guest" kind="secondary" icon="person-outline" loading={busy} onPress={() => run(continueAsGuest)} />
        </Card>
      ) : null}
    </Screen>
  );
}

/** Old name, kept so nothing breaks. */
export const PhoneSignIn = SignIn;
