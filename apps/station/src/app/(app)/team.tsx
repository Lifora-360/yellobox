import { STAFF_LABEL, prettyPhone, refreshAll, supabase, toE164, useAuth, useQuery, type Profile, type StaffLevel, goBack } from '@yellobox/core';
import { Button, Card, Chips, Field, Notice, Pill, Screen, Text, space } from '@yellobox/ui';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

type Invite = { id: string; email: string | null; phone: string | null; role: 'partner' | 'staff'; staff_level: StaffLevel | null; full_name: string | null };
type Kind = 'partner' | StaffLevel;
export type Group = 'partners' | 'station' | 'admins';

/**
 * Three separate lists, so it is always clear who does what:
 *   partners  pickup and delivery partners (Partner app)
 *   station   station masters, who receive, wash and pack (Station app)
 *   admins    owners and admins, who control the station (Station app)
 * Owners manage everyone; admins (managers) manage partners and station masters.
 */
const GROUPS: Record<Group, { title: string; intro: string; kinds: Kind[]; ownerOnly?: boolean }> = {
  partners: {
    title: 'Partners',
    intro: 'Pickup and delivery partners. They use the YelloBox Partner app.',
    kinds: ['partner'],
  },
  station: {
    title: 'Station masters',
    intro: 'Station masters receive crates, wash and pack. Customers see the name and mobile number of their order’s station master while it is at the station, so add each station master’s number.',
    kinds: ['counter'],
  },
  admins: {
    title: 'Owners and admins',
    intro: 'Owners and admins control the station: partners, station masters, holidays and reports. Only owners change prices and add owners or admins.',
    kinds: ['owner', 'manager'],
    ownerOnly: true,
  },
};

const kindLabel = (k: Kind) => (k === 'partner' ? 'Partner' : STAFF_LABEL[k]);
const memberKind = (p: { role: string; staff_level: StaffLevel | null }): Kind => (p.role === 'partner' ? 'partner' : (p.staff_level ?? 'counter'));

export default function Team() {
  const { group: g } = useLocalSearchParams<{ group?: Group }>();
  const group: Group = g && g in GROUPS ? g : 'partners';
  const cfg = GROUPS[group];
  const { profile } = useAuth();
  const isOwner = profile?.staff_level === 'owner';
  const canAdd = isOwner || !cfg.ownerOnly;
  const team = useQuery(
    () => supabase.from('profiles').select('*').in('role', ['partner', 'staff']).eq('station_id', profile?.station_id ?? '').order('full_name').returns<Profile[]>(),
    [profile?.station_id],
  );
  const invites = useQuery(() => supabase.from('team_invites').select('*').order('created_at').returns<Invite[]>(), []);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [kind, setKind] = useState<Kind>(cfg.kinds[0]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [phoneFor, setPhoneFor] = useState<string | null>(null);
  const [phone, setPhone] = useState('');

  const inGroup = (k: Kind) => cfg.kinds.includes(k);
  const members = (team.data ?? []).filter((p) => inGroup(memberKind(p)));
  const waiting = (invites.data ?? []).filter((i) => inGroup(memberKind(i)));
  const canChange = (p: Profile) => p.id === profile?.id || isOwner || p.role === 'partner' || p.staff_level === 'counter';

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
    setMsg({ ok: true, text: `${name.trim()} added as ${kindLabel(kind)}. They sign in to the ${kind === 'partner' ? 'Partner' : 'Station'} app with Google, using ${mail}.` });
    setName('');
    setEmail('');
    refreshAll();
  }

  async function toggle(p: Profile) {
    const { data, error } = await supabase.rpc('set_member_active', { p_member: p.id, p_active: !p.active });
    setMsg(error ? { ok: false, text: error.message } : { ok: data.ok, text: data.message });
    team.refresh();
  }

  async function savePhone(p: Profile) {
    const e164 = toE164(phone);
    if (!e164) return setMsg({ ok: false, text: 'Enter a 10-digit Indian mobile number.' });
    const { data, error } = await supabase.rpc('set_member_phone', { p_member: p.id, p_phone: e164 });
    setMsg(error ? { ok: false, text: error.message } : { ok: data.ok, text: data.message });
    if (!error && data.ok) {
      setPhoneFor(null);
      setPhone('');
      team.refresh();
    }
  }

  return (
    <Screen onRefresh={refreshAll}>
      <Button title="Back" kind="secondary" icon="chevron-back" small onPress={() => goBack()} />
      <Text variant="title">{cfg.title}</Text>
      <Text muted>{cfg.intro}</Text>
      {msg ? <Notice tone={msg.ok ? 'success' : 'danger'} text={msg.text} /> : null}

      {canAdd ? (
        <Card>
          <Text variant="heading">{`Add ${cfg.kinds.length > 1 ? 'someone' : kindLabel(cfg.kinds[0]).toLowerCase()}`}</Text>
          <Field label="Name" value={name} onChangeText={setName} />
          <Field label="Gmail address" keyboardType="email-address" autoCapitalize="none" autoComplete="email" value={email} onChangeText={setEmail} placeholder="name@gmail.com" hint="They sign in with this Google account." />
          {cfg.kinds.length > 1 ? <Chips options={cfg.kinds.map((k) => ({ key: k, label: kindLabel(k) }))} value={kind} onChange={setKind} /> : null}
          <Button title="Add" icon="person-add-outline" loading={busy} onPress={add} />
        </Card>
      ) : (
        <Notice text="Only an owner can add or switch off owners and admins." />
      )}

      {waiting.length ? (
        <Card>
          <Text variant="heading">Waiting to sign in</Text>
          {waiting.map((i) => (
            <View key={i.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
              <Text style={{ flex: 1 }}>{`${i.full_name ?? ''} · ${i.email ?? prettyPhone(i.phone)}`}</Text>
              <Pill label={kindLabel(memberKind(i))} />
            </View>
          ))}
        </Card>
      ) : null}

      <Card>
        <Text variant="heading">{cfg.title}</Text>
        {!team.loading && !members.length ? <Text muted>No one yet.</Text> : null}
        {members.map((p) => (
          <View key={p.id} style={{ gap: space.xs, opacity: p.active ? 1 : 0.55 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
              <Text variant="strong" style={{ flex: 1 }}>{p.full_name ?? p.email ?? prettyPhone(p.phone)}</Text>
              <Pill label={p.active ? kindLabel(memberKind(p)) : 'Switched off'} tone={p.active ? 'neutral' : 'danger'} />
            </View>
            <Text variant="small" muted>{[p.email, p.phone ? prettyPhone(p.phone) : 'No mobile number yet'].filter(Boolean).join(' · ')}</Text>
            {phoneFor === p.id ? (
              <View style={{ gap: space.sm }}>
                <Field label="Mobile number" keyboardType="number-pad" maxLength={14} value={phone} onChangeText={setPhone} placeholder="Type 10 digits" />
                <View style={{ flexDirection: 'row', gap: space.sm }}>
                  <Button title="Save number" small onPress={() => savePhone(p)} />
                  <Button title="Cancel" kind="secondary" small onPress={() => setPhoneFor(null)} />
                </View>
              </View>
            ) : canChange(p) ? (
              <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
                <Button
                  title={p.phone ? 'Change number' : 'Add number'}
                  kind="secondary"
                  small
                  onPress={() => {
                    setPhoneFor(p.id);
                    setPhone(p.phone ? prettyPhone(p.phone) : '');
                  }}
                />
                {p.id !== profile?.id ? <Button title={p.active ? 'Switch off' : 'Switch on'} kind="secondary" small onPress={() => toggle(p)} /> : null}
              </View>
            ) : null}
          </View>
        ))}
      </Card>
    </Screen>
  );
}
