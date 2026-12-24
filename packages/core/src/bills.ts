/** Order bills (supabase/migrations/20261224000000_bills_alerts_weight.sql). The database works them out. */
import { useEffect } from 'react';

import type { FlowResult } from './flow';
import { supabase } from './supabase';
import type { DueBill, OrderBill, PayMethod } from './types';

export const fetchBill = (orderId: string) => supabase.from('order_bills').select('*').eq('order_id', orderId).maybeSingle<OrderBill>();

/** Bills still to be paid, oldest first: the customer's own, or the whole station's for staff. */
export const fetchDueBills = () =>
  supabase
    .from('order_bills')
    .select('*, orders(code, service, address, pickup_date, walk_in, stage)')
    .eq('status', 'due')
    .order('created_at')
    .returns<DueBill[]>();

export function useBillsLive(onChange: () => void) {
  useEffect(() => {
    const ch = supabase
      .channel('bills-live-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_bills' }, () => onChange())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [onChange]);
}

/** Staff record money they have taken for an order. */
export async function takePayment(orderId: string, method: PayMethod): Promise<FlowResult> {
  const { data, error } = await supabase.rpc('staff_take_payment', { p_order: orderId, p_method: method });
  return error ? { ok: false, message: error.message } : data;
}

/** Staff correct a weight that was typed wrong. The bill follows, unless it is already paid. */
export async function stationSetWeight(orderId: string, kg: number): Promise<FlowResult> {
  const { data, error } = await supabase.rpc('station_set_weight', { p_order: orderId, p_weight: kg });
  return error ? { ok: false, message: error.message } : data;
}

/** Start an online payment for a bill. On success, open `url` (a Razorpay payment page). */
export async function payOrderOnline(orderId: string): Promise<{ ok: boolean; message: string; url?: string }> {
  const { data, error } = await supabase.functions.invoke('plan-checkout', { body: { order: orderId } });
  if (error) return { ok: false, message: 'Couldn’t reach the payment service. Try again, or pay in cash or UPI.' };
  return data;
}

/** The number a person typed for a weight, or 0. "2,5" counts as 2.5. */
export const parseKg = (text: string) => {
  const n = Number(text.trim().replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : 0;
};
