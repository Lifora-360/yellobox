import { useCallback, useEffect, useState } from 'react';

import { supabase } from './supabase';
import type { Order, Plan, Settings } from './types';

/** Small fetch hook with refresh, used by list screens. */
export function useQuery<T>(fn: () => PromiseLike<{ data: T | null; error: { message: string } | null }>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps);
  const refresh = useCallback(async () => {
    setLoading(true);
    const res = await run();
    setData(res.data);
    setError(res.error ? res.error.message : null);
    setLoading(false);
  }, [run]);
  useEffect(() => {
    refresh();
  }, [refresh]);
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
