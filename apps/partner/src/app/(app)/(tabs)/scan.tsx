import { fetchPartnerJobs, useAuth } from '@yellobox/core';
import { SealScanner } from '@yellobox/core/src/camera';
import { Button, Notice, Screen } from '@yellobox/ui';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

/** Scan any seal to open the job it belongs to. */
export default function Scan() {
  const { profile } = useAuth();
  const [result, setResult] = useState<string | null>(null);
  const [key, setKey] = useState(0);
  useFocusEffect(useCallback(() => setKey((k) => k + 1), []));

  return (
    <Screen title="Scan a seal" subtitle="Opens the job this crate belongs to.">
      {result ? (
        <>
          <Notice tone="danger" text={result} />
          <Button title="Scan again" onPress={() => { setResult(null); setKey((k) => k + 1); }} />
        </>
      ) : (
        <SealScanner
          key={key}
          onScan={async (code) => {
            const { data } = await fetchPartnerJobs(profile!.id);
            const job = (data ?? []).find((o) => o.pickup_seal === code || o.delivery_seal === code);
            if (job) router.push({ pathname: '/job/[id]', params: { id: job.id } });
            else setResult(`Seal ${code} isn’t on any of your current jobs. Don’t take or hand over this crate. Call the station.`);
            setKey((k) => k + 1);
          }}
        />
      )}
    </Screen>
  );
}
