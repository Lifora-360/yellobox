import { bookableDays, dayLabel, fetchClosures, supabase, useAuth, useQuery } from '@yellobox/core';
import { Button, Card, Chips, Field, Notice, Screen, Text, space } from '@yellobox/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

/** Days the station is closed. Customers can't book a pickup on these days. Owners and managers. */
export default function Holidays() {
  const { profile } = useAuth();
  const closures = useQuery(fetchClosures, []);
  const [day, setDay] = useState('');
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const next = bookableDays(closures.data ?? [], 60).filter((d) => !d.closed);

  async function add() {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return setMsg({ ok: false, text: 'Pick a day, or type it as YYYY-MM-DD.' });
    if (!name.trim()) return setMsg({ ok: false, text: 'Say what the holiday is, for example Diwali.' });
    setBusy(true);
    const { error } = await supabase.from('closures').insert({ station_id: profile?.station_id, day, name: name.trim() });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: error.code === '23505' ? 'That day is already closed.' : error.message });
    setMsg({ ok: true, text: `Closed on ${dayLabel(day)}. Customers can't book that day.` });
    setDay('');
    setName('');
    closures.refresh();
  }

  async function remove(id: string) {
    const { error } = await supabase.from('closures').delete().eq('id', id);
    setMsg(error ? { ok: false, text: error.message } : { ok: true, text: 'Open again that day.' });
    closures.refresh();
  }

  return (
    <Screen>
      <Button title="Back" kind="secondary" icon="chevron-back" small onPress={() => router.back()} />
      <Text variant="title">Holidays</Text>
      {msg ? <Notice tone={msg.ok ? 'success' : 'danger'} text={msg.text} /> : null}
      <Card>
        <Text variant="heading">Close a day</Text>
        <Chips options={next.slice(0, 10).map((d) => ({ key: d.day, label: dayLabel(d.day) }))} value={day || null} onChange={setDay} />
        <Field label="Or type a date" value={day} onChangeText={setDay} placeholder="2027-01-14" autoCapitalize="none" />
        <Field label="Holiday" value={name} onChangeText={setName} placeholder="Bhogi" />
        <Button title="Close this day" icon="calendar-outline" loading={busy} onPress={add} />
      </Card>
      <Card>
        <Text variant="heading">Coming up</Text>
        {!closures.loading && !closures.data?.length ? <Text muted>No closures planned.</Text> : null}
        {(closures.data ?? []).map((c) => (
          <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <Text style={{ flex: 1 }}>{`${dayLabel(c.day)} · ${c.name}`}</Text>
            <Button title="Reopen" kind="secondary" small onPress={() => remove(c.id)} />
          </View>
        ))}
      </Card>
    </Screen>
  );
}
