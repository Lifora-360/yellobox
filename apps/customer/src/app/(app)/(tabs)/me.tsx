import { prettyPhone, setMyPhone, supabase, toE164, useAuth, whatsappLink } from '@yellobox/core';
import { Button, Card, Field, Group, Notice, Row, Screen, Section, type Message } from '@yellobox/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking } from 'react-native';

const STATION_PHONE = '+919600661145';

export default function Me() {
  const { profile, refreshProfile, signOut } = useAuth();
  const [name, setName] = useState(profile?.full_name ?? '');
  const [address, setAddress] = useState(profile?.address ?? '');
  const [phone, setPhone] = useState(profile?.phone ? prettyPhone(profile.phone) : '');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<Message | null>(null);
  const [phoneError, setPhoneError] = useState<string>();
  const guest = profile?.role === 'guest';

  const save = async () => {
    if (!profile) return;
    setPhoneError(undefined);
    const e164 = phone.trim() ? toE164(phone) : null;
    if (phone.trim() && !e164) return setPhoneError('Enter a 10-digit Indian mobile number.');
    setSaving(true);
    const { error } = await supabase.from('profiles').update({ full_name: name.trim(), address: address.trim() }).eq('id', profile.id);
    const ph = !error && e164 && e164 !== profile.phone ? await setMyPhone(e164) : null;
    setSaving(false);
    setMsg(error ? { ok: false, text: error.message } : ph && !ph.ok ? { ok: false, text: ph.message } : { ok: true, text: 'Saved' });
    if (!error) refreshProfile();
  };

  // A guest has no way back into their orders after signing out, so say so first.
  const leave = () =>
    guest
      ? Alert.alert('Sign out as a guest?', 'You can’t get back to these orders after signing out.', [
          { text: 'Stay', style: 'cancel' },
          { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
        ])
      : void signOut();

  return (
    <Screen title={profile?.full_name?.trim() || 'Your details'} subtitle={guest ? 'Guest' : (profile?.email ?? undefined)} message={msg} onMessageClose={() => setMsg(null)}>
      {guest ? <Notice text="You’re using YelloBox as a guest. To keep your orders and get a plan, sign out and continue with Google." /> : null}
      <Card>
        <Field label="Your name" value={name} onChangeText={setName} autoComplete="name" />
        {!guest ? (
          <Field label="Mobile number" value={phone} onChangeText={setPhone} keyboardType="number-pad" maxLength={16} placeholder="Type 10 digits" hint="So the partner can call you. No code needed." autoComplete="tel" error={phoneError} />
        ) : null}
        <Field label="Pickup and delivery address" value={address} onChangeText={setAddress} multiline placeholder="House, street, area" />
        <Button title="Save" loading={saving} onPress={save} />
      </Card>
      <Section title="Help">
        <Group>
          <Row icon="call-outline" title="Call the station" subtitle={prettyPhone(STATION_PHONE)} onPress={() => Linking.openURL(`tel:${STATION_PHONE}`)} />
          <Row icon="logo-whatsapp" title="WhatsApp the station" onPress={() => Linking.openURL(whatsappLink(STATION_PHONE, 'Hi YelloBox, '))} />
          <Row icon="notifications-outline" title="Updates" onPress={() => router.push('/updates')} />
        </Group>
      </Section>
      <Button title="Sign out" kind="secondary" icon="log-out-outline" onPress={leave} />
    </Screen>
  );
}
