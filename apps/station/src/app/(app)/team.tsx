import { prettyPhone, supabase, useAuth, useQuery, type Profile, type StaffLevel } from '@yellobox/core';
import { Button, Card, Chips, Field, Notice, Pill, Screen, Text, space } from '@yellobox/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

type Invite = { id: string; email: string | null; phone: string | null; role: 'partner' | 'staff'; staff_level: StaffLevel | null; full_name: string | null };
type Kind = 'partner' | 'counter' | 'manager';

const KIND_LABEL: Record<Kind, string> = { partner: 'Partner', counter: 'Counter staff', manager: 'Manager' };

/** Add partners and staff by Gmail address, and switch people off. Owners manage everyone; managers manage partners and counter staff. */
export default function Team() {
  const { profile } = useAuth();
  const isOwner = profile?.staff_level === 'owner';
  const team = useQuery(
    () => supabase.from('profiles').select('*').in('role', ['partner', 'staff']).eq('station_id', profile?.station_id ?? '').order('role').order('full_name').returns<Profile[]>(),
    [profile?.station_id],
  );
  const invites = useQuery(() => supabase.from('team_invites').select('*').order('created_at').returns<Invite[]>(), []);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [kind, setKind] = useState<Kind>('partner');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const kinds: Kind[] = isOwner ? ['partner', 'counter', 'manager'] : ['partner', 'counter'];

  async function add() {
    const mail = email.trim().toLowerCase();
    if (!name.trim()) return setMsg({ ok: false, text: 'Add their name.' });
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) return setMsg({ ok: false, text: 'Enter their Gmail address, like name@gmail.com.' });
    setBusy(true);
    const { error } = await supabase.from('team_invites').insert({
      email: mail,
      full_name: name.trim(),
      role: kind === 'partner' ? 'partner' : 'staff',
      staff_level: kind === 'partner' ? null : kind,
      station_id: profile?.station_id,
    });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: error.code === '23505' ? 'That Gmail address is already added.' : error.message });
    setMsg({ ok: true, text: `${name.trim()} added. They sign in to the ${kind === 'partner' ? 'Partner' : 'Station'} app with Google, using ${mail}.` });
    setName('');
    setEmail('');
    team.refresh();
    invites.refresh();
  }

  async function toggle(p: Profile) {
    const { data, error } = await supabase.rpc('set_member_active', { p_member: p.id, p_active: !p.active });
    setMsg(error ? { ok: false, text: error.message } : { ok: data.ok, text: data.message });
    team.refresh();
  }

  const label = (p: Profile) => (p.role === 'partner' ? 'Partner' : p.staff_level ? p.staff_level[0].toUpperCase() + p.staff_level.slice(1) : 'Staff');

  return (
    <Screen>
      <Button title="Back" kind="secondary" icon="chevron-back" small onPress={() => router.back()} />
      <Text variant="title">Team</Text>
      {msg ? <Notice tone={msg.ok ? 'success' : 'danger'} text={msg.text} /> : null}

      <Card>
        <Text variant="heading">Add someone</Text>
        <Field label="Name" value={name} onChangeText={setName} />
        <Field label="Gmail address" keyboardType="email-address" autoCapitalize="none" autoComplete="email" value={email} onChangeText={setEmail} placeholder="name@gmail.com" hint="They sign in with this Google account." />
        <Chips options={kinds.map((k) => ({ key: k, label: KIND_LABEL[k] }))} value={kind} onChange={setKind} />
        <Button title="Add" icon="person-add-outline" loading={busy} onPress={add} />
      </Card>

      {invites.data?.length ? (
        <Card>
          <Text variant="heading">Waiting to sign in</Text>
          {invites.data.map((i) => (
            <View key={i.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
              <Text style={{ flex: 1 }}>{`${i.full_name ?? ''} · ${i.email ?? prettyPhone(i.phone)}`}</Text>
              <Pill label={i.role === 'partner' ? 'Partner' : i.staff_level ? i.staff_level[0].toUpperCase() + i.staff_level.slice(1) : 'Staff'} />
            </View>
          ))}
        </Card>
      ) : null}

      <Card>
        <Text variant="heading">Team</Text>
        {(team.data ?? []).map((p) => (
          <View key={p.id} style={{ gap: space.xs, opacity: p.active ? 1 : 0.55 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
              <Text variant="strong" style={{ flex: 1 }}>{p.full_name ?? p.email ?? prettyPhone(p.phone)}</Text>
              <Pill label={p.active ? label(p) : 'Switched off'} tone={p.active ? 'neutral' : 'danger'} />
            </View>
            <Text variant="small" muted>{[p.email, prettyPhone(p.phone)].filter(Boolean).join(' · ')}</Text>
            {p.id !== profile?.id && (isOwner || p.role === 'partner' || p.staff_level === 'counter') ? (
              <Button title={p.active ? 'Switch off' : 'Switch on'} kind="secondary" small onPress={() => toggle(p)} />
            ) : null}
          </View>
        ))}
      </Card>
    </Screen>
  );
}
