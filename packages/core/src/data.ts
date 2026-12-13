import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { supabase } from './supabase';
import type { Order, Plan, Settings } from './types';

// Every query on screen registers here, so one pull-to-refresh (or the refresh button)
// reloads everything visible, including cards with their own queries.
const mounted = new Set<() => Promise<void>>();

/** Reload every query that is on screen. Used by the refresh button and pull-to-refresh. */
export async function refreshAll() {
  await Promise.all([...mounted].map((r) => r()));
}

// Phones drop the live connection while an app is in the background, so changes made meanwhile
// never arrive. Reload when the app comes back to the front.
let lastState: string = AppState.currentState ?? 'active';
AppState.addEventListener('change', (next) => {
  if (lastState.match(/inactive|background/) && next === 'active') void refreshAll();
  lastState = next;
});

/** Small fetch hook with refresh, used by list screens. Reloads when its screen comes back into view. */
export function useQuery<T>(fn: () => PromiseLike<{ data: T | null; error: { message: string } | null }>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps);
  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await run();
      setData(res.data);
      setError(res.error ? res.error.message : null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t load. Pull down to try again.');
    } finally {
      setLoading(false);
    }
  }, [run]);
  useEffect(() => {
    refresh();
    mounted.add(refresh);
    return () => {
      mounted.delete(refresh);
    };
  }, [refresh]);
  // Coming back to this screen (for example Back from an order) reloads it. Skip the first focus:
  // the effect above has just loaded it.
  const seen = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (seen.current) void refresh();
      seen.current = true;
    }, [refresh]),
  );
  return { data, error, loading, refresh };
}

/** Re-run `onChange` whenever orders change. Row-level security limits which rows arrive. */
export function useOrdersLive(onChange: () => void) {
  useEffect(() => {
    const ch = supabase
      .channel('orders-live-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => onChange())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [onChange]);
}

export const fetchMyOrders = () =>
  supabase.from('orders').select('*').order('created_at', { ascending: false }).returns<Order[]>();

export const fetchPartnerJobs = (partnerId: string) =>
  supabase
    .from('orders')
    .select('*')
    .or(`and(stage.in.(pickup_assigned,collected),pickup_partner_id.eq.${partnerId}),and(stage.eq.out_for_delivery,delivery_partner_id.eq.${partnerId})`)
    .order('pickup_date')
    .returns<Order[]>();

export const fetchStationOrders = () =>
  supabase.from('orders').select('*').not('stage', 'in', '(delivered,cancelled)').order('created_at').returns<Order[]>();

export const fetchPlans = () => supabase.from('plans').select('*').eq('active', true).order('price_inr').returns<Plan[]>();

export const fetchSettings = (stationId: string) =>
  supabase.from('station_settings').select('*').eq('station_id', stationId).single<Settings>();
