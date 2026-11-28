import { prettyPhone, supabase, useQuery, type Profile } from '@yellobox/core';
import { Empty, Pill, Row, Screen, Text } from '@yellobox/ui';

export default function Customers() {
  const q = useQuery(
    () => supabase.from('profiles').select('*').in('role', ['customer', 'guest']).order('full_name').returns<Profile[]>(),
    [],
  );
  const list = q.data ?? [];
  return (
    <Screen>
      <Text variant="title">Customers</Text>
      {q.error ? <Text muted>{q.error}</Text> : null}
      {!q.loading && !list.length ? <Empty icon="people-outline" title="No customers yet" /> : null}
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
