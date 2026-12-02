import { prettyPhone, staffAddCustomer, supabase, toE164, useQuery, type Profile } from '@yellobox/core';
import { Button, Card, Empty, Field, Notice, Pill, Row, Screen, Text } from '@yellobox/ui';
import { useState } from 'react';

export default function Customers() {
  const q = useQuery(
    () => supabase.from('profiles').select('*').in('role', ['customer', 'guest']).order('full_name').returns<Profile[]>(),
    [],
  );
  const [adding, setAdding] = useState(false);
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

  const term = search.trim().toLowerCase();
  const list = (q.data ?? []).filter(
    (c) => !term || (c.full_name ?? '').toLowerCase().includes(term) || (c.phone ?? '').includes(term.replace(/\D/g, '') || '~'),
  );

  return (
    <Screen>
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
        <Button title="Add a customer" icon="person-add-outline" onPress={() => { setMsg(null); setAdding(true); }} />
      )}
      <Field label="Search" value={search} onChangeText={setSearch} placeholder="Name or mobile" />
      {q.error ? <Text muted>{q.error}</Text> : null}
      {!q.loading && !list.length ? <Empty icon="people-outline" title={term ? 'No match' : 'No customers yet'} /> : null}
      {list.map((c) => (
        <Row
          key={c.id}
          icon="person-outline"
          tone={c.role === 'guest' ? 'info' : 'accent'}
          title={c.full_name ?? 'No name yet'}
          subtitle={[prettyPhone(c.phone), c.area].filter(Boolean).join(' · ')}
          right={c.role === 'guest' ? <Pill label="Guest" tone="info" /> : undefined}
        />
      ))}
    </Screen>
  );
}
