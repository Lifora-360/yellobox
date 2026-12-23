import { IconButton, Text, buzz, radius, space, useTheme } from '@yellobox/ui';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

const pad = (n: number) => String(n).padStart(2, '0');
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** A month to pick one day from, up to a year ahead. Past days and `closed` days can't be picked. */
export function MonthPicker({ today, value, closed, onChange }: { today: string; value: string; closed: string[]; onChange: (day: string) => void }) {
  const t = useTheme();
  const [ahead, setAhead] = useState(0);
  const [y, m] = today.split('-').map(Number);
  const first = new Date(y, m - 1 + ahead, 1);
  const count = new Date(y, m + ahead, 0).getDate();
  const blanks = (first.getDay() + 6) % 7;
  const iso = (d: number) => `${first.getFullYear()}-${pad(first.getMonth() + 1)}-${pad(d)}`;
  const cells = [...Array<null>(blanks).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);

  return (
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ opacity: ahead ? 1 : 0.3 }}>
          <IconButton plain icon="chevron-back" label="Month before" onPress={() => setAhead(Math.max(0, ahead - 1))} />
        </View>
        <Text variant="heading">{first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</Text>
        <View style={{ opacity: ahead < 12 ? 1 : 0.3 }}>
          <IconButton plain icon="chevron-forward" label="Next month" onPress={() => setAhead(Math.min(12, ahead + 1))} />
        </View>
      </View>
      <View style={{ flexDirection: 'row' }}>
        {WEEK.map((w) => <Text key={w} variant="small" muted style={{ flex: 1, textAlign: 'center' }}>{w}</Text>)}
      </View>
      {Array.from({ length: cells.length / 7 }, (_, r) => (
        <View key={r} style={{ flexDirection: 'row' }}>
          {cells.slice(r * 7, r * 7 + 7).map((d, i) => {
            if (!d) return <View key={`x${i}`} style={{ flex: 1 }} />;
            const day = iso(d);
            const on = day === value;
            const shut = closed.includes(day);
            const off = day < today || shut;
            return (
              <Pressable
                key={day}
                disabled={off}
                accessibilityRole="button"
                accessibilityState={{ selected: on, disabled: off }}
                accessibilityLabel={`${first.toLocaleDateString('en-IN', { month: 'long' })} ${d}${shut ? ', already closed' : ''}`}
                onPress={() => { buzz.tick(); onChange(day); }}
                style={{ flex: 1, height: 44, marginHorizontal: 1, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.primary : shut ? t.dangerSoft : 'transparent' }}>
                <Text variant={off ? 'body' : 'strong'} color={on ? t.onPrimary : shut ? t.danger : off ? t.textMuted : t.text} style={{ opacity: off && !shut ? 0.55 : 1 }}>{String(d)}</Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}
