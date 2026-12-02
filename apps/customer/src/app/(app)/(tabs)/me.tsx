import { UpdatesCard, prettyPhone, setMyPhone, supabase, toE164, useAuth } from '@yellobox/core';
import { Button, Card, Field, Screen, Text, useTheme } from '@yellobox/ui';
import { useState } from 'react';

export default function Me() {
  const t = useTheme();
  const { profile, refreshProfile, signOut } = useAuth();
  const [name, setName] = useState(profile?.full_name ?? '');
  const [address, setAddress] = useState(profile?.address ?? '');
  const [phone, setPhone] = useState(profile?.phone ? prettyPhone(profile.phone) : '');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const save = async () => {
    if (!profile) return;
    const e164 = phone.trim() ? toE164(phone) : null;
    if (phone.trim() && !e164) return setMsg('Enter a 10-digit Indian mobile number.');
    setSaving(true);
    const { error } = await supabase.from('profiles').update({ full_name: name.trim(), address: address.trim() }).eq('id', profile.id);
    const ph = !error && e164 && e164 !== profile.phone ? await setMyPhone(e164) : null;
    setSaving(false);
    setMsg(error ? error.message : ph && !ph.ok ? ph.message : 'Saved');
    if (!error) refreshProfile();
  };

  return (
    <Screen>
      <Text variant="title">Me</Text>
      <Card>
        {profile?.role === 'guest' ? (
          <Text muted>You’re using YelloBox as a guest. Sign out and sign in with Google to keep your orders and get a plan.</Text>
        ) : profile?.email ? (
          <Text muted>{`Signed in as ${profile.email}`}</Text>
        ) : null}
        <Field label="Your name" value={name} onChangeText={setName} autoComplete="name" />
        {profile?.role !== 'guest' ? (
          <Field label="Mobile number" value={phone} onChangeText={setPhone} keyboardType="number-pad" maxLength={14} placeholder="Type 10 digits" hint="So the partner can call you. No code needed." autoComplete="tel" />
        ) : null}
        <Field label="Pickup and delivery address" value={address} onChangeText={setAddress} multiline style={{ minHeight: 72, textAlignVertical: 'top' }} />
        {msg ? <Text variant="small" color={msg === 'Saved' ? t.success : t.danger}>{msg}</Text> : null}
        <Button title="Save" loading={saving} onPress={save} />
      </Card>
      <UpdatesCard />
      <Card flat>
        <Text variant="heading">Help</Text>
        <Text muted>Call or WhatsApp the station: +91 96 00 66 11 45</Text>
      </Card>
      <Button title="Sign out" kind="secondary" icon="log-out-outline" onPress={signOut} />
    </Screen>
  );
}
