import { dayLabel, fetchClosures, goBack, isoDay, refreshAll, supabase, useAuth, useQuery } from '@yellobox/core';
import { Button, Card, Field, Group, LoadError, Row, Screen, Section, Skeleton, Text, type Message } from '@yellobox/ui';
import { useState } from 'react';

import { MonthPicker } from '../../components/MonthPicker';

/** Days the station is closed. Customers can't book a pickup on these days. Owners and managers. */
export default function Holidays() {
  const { profile } = useAuth();
  const closures = useQuery(fetchClosures, []);
  const [day, setDay] = useState('');
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<Message | null>(null);
  const [busy, setBusy] = useState(false);
  const list = closures.data ?? [];

  async function add() {
    if (!day) return setMsg({ ok: false, text: 'Tap the day you want to close.' });
    if (!name.trim()) return setMsg({ ok: false, text: 'Say what the holiday is, for example Diwali.' });
    setBusy(true);
    const { error } = await supabase.from('closures').insert({ station_id: profile?.station_id, day, name: name.trim() });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: error.code === '23505' ? 'That day is already closed.' : error.message });
    setMsg({ ok: true, text: `Closed on ${dayLabel(day)}. Customers can’t book that day.` });
    setDay('');
    setName('');
    closures.refresh();
  }

  async function remove(id: string, on: string) {
    const { error } = await supabase.from('closures').delete().eq('id', id);
    setMsg(error ? { ok: false, text: error.message } : { ok: true, text: `Open again on ${dayLabel(on)}.` });
    closures.refresh();
  }

  return (
    <Screen title="Holidays" subtitle="Customers can’t book a pickup on these days." onBack={() => goBack()} onRefresh={refreshAll} message={msg} onMessageClose={() => setMsg(null)}>
      {closures.error ? <LoadError text={closures.error} onRetry={closures.refresh} /> : null}
      <Section title="Close a day">
        <Card>
          <MonthPicker today={isoDay(new Date())} value={day} closed={list.map((c) => c.day)} onChange={setDay} />
          <Field label="What is the holiday?" value={name} onChangeText={setName} placeholder="Bhogi" />
          <Button title={day ? `Close ${dayLabel(day)}` : 'Close this day'} loading={busy} onPress={add} />
        </Card>
      </Section>
      <Section title="Coming up">
        {closures.loading && !closures.data ? <Skeleton rows={2} height={64} /> : null}
        {closures.data && !list.length ? <Text muted>No closures planned.</Text> : null}
        <Group>
          {list.map((c) => (
            <Row key={c.id} title={c.name} subtitle={dayLabel(c.day)} right={<Button title="Reopen" kind="secondary" small onPress={() => remove(c.id, c.day)} />} />
          ))}
        </Group>
      </Section>
    </Screen>
  );
}
