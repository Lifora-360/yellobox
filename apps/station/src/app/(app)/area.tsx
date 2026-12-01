import { fetchServiceAreas, supabase, useAuth, useQuery } from '@yellobox/core';
import { Button, Card, Field, Notice, Screen, Text, space } from '@yellobox/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

/** Areas and pincodes the station serves. Owner only. */
export default function Area() {
  const { profile } = useAuth();
  const areas = useQuery(fetchServiceAreas, []);
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function add() {
    if (!name.trim()) return setMsg({ ok: false, text: 'Add the area name.' });
    if (pin && !/^\d{6}$/.test(pin.trim())) return setMsg({ ok: false, text: 'A pincode has 6 digits.' });
    const { error } = await supabase.from('service_areas').insert({ station_id: profile?.station_id, name: name.trim(), pincode: pin.trim() || null });
    if (error) return setMsg({ ok: false, text: error.message });
    setMsg({ ok: true, text: `${name.trim()} added.` });
    setName('');
    setPin('');
    areas.refresh();
  }

  async function remove(id: string) {
    const { error } = await supabase.from('service_areas').delete().eq('id', id);
    setMsg(error ? { ok: false, text: error.message } : { ok: true, text: 'Removed.' });
    areas.refresh();
  }

  return (
    <Screen>
      <Button title="Back" kind="secondary" icon="chevron-back" small onPress={() => router.back()} />
      <Text variant="title">Service area</Text>
      <Text muted>The areas you pick up from. Customers see this list when they book.</Text>
      {msg ? <Notice tone={msg.ok ? 'success' : 'danger'} text={msg.text} /> : null}
      <Card>
        <Field label="Area" value={name} onChangeText={setName} placeholder="East Tambaram" />
        <Field label="Pincode (optional)" value={pin} onChangeText={setPin} keyboardType="number-pad" placeholder="600059" />
        <Button title="Add area" icon="add" onPress={add} />
      </Card>
      <Card>
        <Text variant="heading">Areas served</Text>
        {!areas.loading && !areas.data?.length ? <Text muted>No areas yet.</Text> : null}
        {(areas.data ?? []).map((a) => (
          <View key={a.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <Text style={{ flex: 1 }}>{a.pincode ? `${a.name} · ${a.pincode}` : a.name}</Text>
            <Button title="Remove" kind="secondary" small onPress={() => remove(a.id)} />
          </View>
        ))}
      </Card>
    </Screen>
  );
}
