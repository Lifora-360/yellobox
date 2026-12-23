import { fetchServiceAreas, goBack, refreshAll, supabase, useAuth, useQuery } from '@yellobox/core';
import { Button, Card, Empty, Field, Group, LoadError, Row, Scene, Screen, Section, Loading, type Message } from '@yellobox/ui';
import { useState } from 'react';

/** Areas and pincodes the station serves. Owner only. */
export default function Area() {
  const { profile } = useAuth();
  const areas = useQuery(fetchServiceAreas, []);
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Message | null>(null);

  async function add() {
    if (!name.trim()) return setMsg({ ok: false, text: 'Add the area name.' });
    if (pin && !/^\d{6}$/.test(pin.trim())) return setMsg({ ok: false, text: 'A pincode has 6 digits.' });
    setBusy(true);
    const { error } = await supabase.from('service_areas').insert({ station_id: profile?.station_id, name: name.trim(), pincode: pin.trim() || null });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: error.message });
    setMsg({ ok: true, text: `${name.trim()} added.` });
    setName('');
    setPin('');
    areas.refresh();
  }

  async function remove(id: string, label: string) {
    const { error } = await supabase.from('service_areas').delete().eq('id', id);
    setMsg(error ? { ok: false, text: error.message } : { ok: true, text: `${label} removed.` });
    areas.refresh();
  }

  return (
    <Screen title="Service area" subtitle="Where you pick up. Customers see this list when they book." onBack={() => goBack()} onRefresh={refreshAll} message={msg} onMessageClose={() => setMsg(null)}>
      {areas.error ? <LoadError text={areas.error} onRetry={areas.refresh} /> : null}
      {areas.loading && !areas.data ? <Loading /> : null}
      {!areas.loading && !areas.error && !areas.data?.length ? <Empty art={<Scene kind="map" size={150} />} title="No areas yet" body="Add the first area you serve below." /> : null}
      <Group>
        {(areas.data ?? []).map((a) => (
          <Row key={a.id} icon="location-outline" title={a.name} subtitle={a.pincode ?? undefined} right={<Button title="Remove" kind="secondary" small onPress={() => remove(a.id, a.name)} />} />
        ))}
      </Group>
      <Section title="Add an area">
        <Card>
          <Field label="Area" value={name} onChangeText={setName} placeholder="East Tambaram" />
          <Field label="Pincode (optional)" value={pin} onChangeText={setPin} keyboardType="number-pad" maxLength={6} placeholder="600059" />
          <Button title="Add area" loading={busy} onPress={add} />
        </Card>
      </Section>
    </Screen>
  );
}
