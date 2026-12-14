import { prettyPhone, staffAddCustomer, staffLinkCustomer, supabase, toE164, useQuery, type Profile, refreshAll } from '@yellobox/core';
import { Button, Card, Empty, Field, Notice, Pill, Row, Screen, Text } from '@yellobox/ui';
import { useState } from 'react';

export default function Customers() {
  const q = useQuery(
    () => supabase.from('profiles').select('*').in('role', ['customer', 'guest']).order('full_name').returns<Profile[]>(),
    [],
  );
  const [adding, setAdding] = useState(false);
  const [linking, setLinking] = useState(false);
  const [linkPhone, setLinkPhone] = useState('');
  const [linkEmail, setLinkEmail] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [search, setSearch] = useState('');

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
      setAdding(false);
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
      setLinking(false);
      q.refresh();
    }
  }

  const term = search.trim().toLowerCase();
  const list = (q.data ?? []).filter(
    (c) => c.active && (!term || (c.email ?? '').toLowerCase().includes(term) || (c.full_name ?? '').toLowerCase().includes(term) || (c.phone ?? '').includes(term.replace(/\D/g, '') || '~')),
  );

  return (
    <Screen onRefresh={refreshAll}>
      <Text variant="title">Customers</Text>
      {msg ? <Notice tone={msg.ok ? 'success' : 'danger'} text={msg.text} /> : null}
      {adding ? (
        <Card>
          <Text variant="heading">Add a customer</Text>
          <Field label="Name" value={name} onChangeText={setName} />
          <Field label="Mobile number" keyboardType="number-pad" maxLength={14} value={phone} onChangeText={setPhone} placeholder="Type 10 digits" hint="For example 98765 43210" />
          <Field label="Address (optional)" value={address} onChangeText={setAddress} multiline />
          <Button title="Add customer" icon="person-add-outline" loading={busy} onPress={add} />
          <Button title="Cancel" kind="secondary" onPress={() => setAdding(false)} />
        </Card>
      ) : (
        <Button title="Add a customer" icon="person-add-outline" onPress={() => { setMsg(null); setLinking(false); setAdding(true); }} />
      )}
      {linking ? (
        <Card>
          <Text variant="heading">Link a Google account</Text>
          <Text variant="small" muted>For a customer who came to the counter before and now signs in with Google. Their earlier orders and plan move to the Google account. Do this with the customer in front of you.</Text>
          <Field label="Mobile number from their visits" keyboardType="number-pad" maxLength={14} value={linkPhone} onChangeText={setLinkPhone} placeholder="Type 10 digits" />
          <Field label="Gmail address they sign in with" keyboardType="email-address" autoCapitalize="none" autoComplete="email" value={linkEmail} onChangeText={setLinkEmail} placeholder="name@gmail.com" />
          <Button title="Link" icon="link-outline" loading={busy} onPress={link} />
          <Button title="Cancel" kind="secondary" onPress={() => setLinking(false)} />
        </Card>
      ) : !adding ? (
        <Button title="Link a Google account" icon="link-outline" kind="secondary" onPress={() => { setMsg(null); setLinking(true); }} />
      ) : null}
      <Field label="Search" value={search} onChangeText={setSearch} placeholder="Name, mobile or Gmail" />
      {q.error ? <Text muted>{q.error}</Text> : null}
      {!q.loading && !list.length ? <Empty icon="people-outline" title={term ? 'No match' : 'No customers yet'} /> : null}
      {list.map((c) => (
        <Row
          key={c.id}
          icon="person-outline"
          tone={c.role === 'guest' ? 'info' : 'accent'}
          title={c.full_name ?? 'No name yet'}
          subtitle={[prettyPhone(c.phone), c.email, c.area].filter(Boolean).join(' · ')}
          right={c.role === 'guest' ? <Pill label="Guest" tone="info" /> : undefined}
        />
      ))}
    </Screen>
  );
}
