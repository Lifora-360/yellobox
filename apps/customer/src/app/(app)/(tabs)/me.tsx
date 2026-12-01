import { UpdatesCard, prettyPhone, supabase, useAuth } from '@yellobox/core';
import { Button, Card, Field, Screen, Text, useTheme } from '@yellobox/ui';
import { useState } from 'react';

export default function Me() {
  const t = useTheme();
  const { profile, refreshProfile, signOut } = useAuth();
  const [name, setName] = useState(profile?.full_name ?? '');
  const [address, setAddress] = useState(profile?.address ?? '');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const save = async () => {
    if (!profile) return;
    setSaving(true);
    const { error } = await supabase.from('profiles').update({ full_name: name.trim(), address: address.trim() }).eq('id', profile.id);
    setSaving(false);
    setMsg(error ? error.message : 'Saved');
    if (!error) refreshProfile();
  };

  return (
    <Screen>
      <Text variant="title">Me</Text>
      <Card>
        {profile?.role === 'guest' ? (
          <Text muted>You’re using YelloBox as a guest. Sign in with your mobile number to keep your orders and get a plan.</Text>
        ) : (
          <Text muted>{prettyPhone(profile?.phone ?? null)}</Text>
        )}
        <Field label="Your name" value={name} onChangeText={setName} autoComplete="name" />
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
