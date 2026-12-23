import { dialable, prettyPhone, refreshAll, staffAddCustomer, staffLinkCustomer, supabase, toE164, useQuery, type Profile } from '@yellobox/core';
import { Button, Card, Empty, Field, Group, IconButton, LoadError, Pill, Row, Screen, SearchField, Section, Skeleton, space, type Message } from '@yellobox/ui';
import { useState } from 'react';
import { Linking, View } from 'react-native';

export default function Customers() {
  const q = useQuery(
    () => supabase.from('profiles').select('*').in('role', ['customer', 'guest']).order('full_name').returns<Profile[]>(),
    [],
  );
  const [form, setForm] = useState<'add' | 'link' | null>(null);
  const [linkPhone, setLinkPhone] = useState('');
  const [linkEmail, setLinkEmail] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Message | null>(null);
  const [search, setSearch] = useState('');
  const show = (f: typeof form) => { setMsg(null); setForm(f); };

  async function add() {
    const e164 = toE164(phone);
    if (!name.trim()) return setMsg({ ok: false, text: 'Add the customer’s name.' });
    if (!e164) return setMsg({ ok: false, text: 'Enter a 10-digit Indian mobile number.' });
    setBusy(true);
    const r = await staffAddCustomer(e164, name.trim(), address.trim() || undefined);
    setBusy(false);
    setMsg({ ok: r.ok, text: r.message });
    if (r.ok) {
      setName('');
      setPhone('');
      setAddress('');
      setForm(null);
      q.refresh();
    }
  }

  async function link() {
    const e164 = toE164(linkPhone);
    if (!e164) return setMsg({ ok: false, text: 'Enter the 10-digit mobile number from their earlier visits.' });
    if (!/^\S+@\S+\.\S+$/.test(linkEmail.trim())) return setMsg({ ok: false, text: 'Enter the Gmail address they sign in with.' });
    setBusy(true);
    const r = await staffLinkCustomer(e164, linkEmail.trim());
    setBusy(false);
    setMsg({ ok: r.ok, text: r.message });
    if (r.ok) {
      setLinkPhone('');
      setLinkEmail('');
      setForm(null);
      q.refresh();
    }
  }

  const term = search.trim().toLowerCase();
  const active = (q.data ?? []).filter((c) => c.active);
  const list = active.filter(
    (c) => !term || (c.email ?? '').toLowerCase().includes(term) || (c.full_name ?? '').toLowerCase().includes(term) || (c.phone ?? '').includes(term.replace(/\D/g, '') || '~'),
  );

  return (
    <Screen title="Customers" subtitle={q.data ? `${active.length} in total` : undefined} onRefresh={refreshAll} message={msg} onMessageClose={() => setMsg(null)}>
      {form === 'add' ? (
        <Section title="Add a customer">
          <Card>
            <Field label="Name" value={name} onChangeText={setName} />
            <Field label="Mobile number" keyboardType="number-pad" maxLength={16} value={phone} onChangeText={setPhone} placeholder="Type 10 digits" hint="For example 98765 43210" />
            <Field label="Address (optional)" value={address} onChangeText={setAddress} multiline />
            <Button title="Add customer" loading={busy} onPress={add} />
            <Button title="Cancel" kind="quiet" onPress={() => show(null)} />
          </Card>
        </Section>
      ) : form === 'link' ? (
        <Section title="Link a Google account" note="For a customer who came to the counter before and now signs in with Google. Their earlier orders and plan move to the Google account. Do this with the customer in front of you.">
          <Card>
            <Field label="Mobile number from their visits" keyboardType="number-pad" maxLength={16} value={linkPhone} onChangeText={setLinkPhone} placeholder="Type 10 digits" />
            <Field label="Gmail address they sign in with" keyboardType="email-address" autoCapitalize="none" autoComplete="email" value={linkEmail} onChangeText={setLinkEmail} placeholder="name@gmail.com" />
            <Button title="Link" loading={busy} onPress={link} />
            <Button title="Cancel" kind="quiet" onPress={() => show(null)} />
          </Card>
        </Section>
      ) : (
        <Group>
          <Row icon="person-add-outline" title="Add a customer" onPress={() => show('add')} />
          <Row icon="link-outline" title="Link a Google account" subtitle="Joins counter visits to their app sign-in" onPress={() => show('link')} />
        </Group>
      )}
      <View style={{ gap: space.md }}>
        <SearchField value={search} onChangeText={setSearch} placeholder="Name, mobile or Gmail" />
        {q.error ? <LoadError text={q.error} onRetry={q.refresh} /> : null}
        {q.loading && !q.data ? <Skeleton rows={4} /> : null}
        {!q.loading && !q.error && !list.length ? <Empty title={term ? 'No match' : 'No customers yet'} /> : null}
        <Group>
          {list.map((c) => (
            <Row
              key={c.id}
              title={c.full_name?.trim() || 'No name yet'}
              aside={c.role === 'guest' ? <Pill label="Guest" tone="info" /> : undefined}
              subtitle={[c.phone ? prettyPhone(c.phone) : null, c.email, c.area].filter(Boolean).join('\n') || 'No contact details'}
              right={c.phone ? <IconButton icon="call-outline" label={`Call ${c.full_name ?? 'customer'}`} plain onPress={() => Linking.openURL(`tel:${dialable(c.phone!)}`)} /> : undefined}
            />
          ))}
        </Group>
      </View>
    </Screen>
  );
}
