/**
 * Plans, notifications, live partner location and station settings
 * (supabase/migrations/20261201000000_plans_reports.sql, supabase/functions/plan-checkout).
 */
import { useEffect } from 'react';

import { isoDay } from './flow';
import { supabase } from './supabase';
import type { Notification, PartnerLocation, Report, ServiceArea, Subscription } from './types';

type Result = { ok: boolean; message: string };

// ---------------------------------------------------------------- plans

/** Plans that haven't ended yet, soonest first. */
export const fetchMySubscriptions = () =>
  supabase.from('subscriptions').select('*').gte('ends_on', isoDay(new Date())).order('starts_on').returns<Subscription[]>();

/** Start an online payment. On success, open `url` (a Razorpay payment page). */
export async function buyPlanOnline(plan: string): Promise<Result & { url?: string }> {
  const { data, error } = await supabase.functions.invoke('plan-checkout', { body: { plan } });
  if (error) return { ok: false, message: 'Couldn’t reach the payment service. Try again, or pay at the station.' };
  return data;
}

/** Counter sale by station staff. */
export async function staffSellPlan(phone: string, plan: string, method: 'cash' | 'upi' | 'card'): Promise<Result> {
  const { data, error } = await supabase.rpc('staff_sell_plan', { p_phone: phone, p_plan: plan, p_method: method });
  return error ? { ok: false, message: error.message } : data;
}

// ---------------------------------------------------------------- notifications

export const fetchNotifications = () =>
  supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(50).returns<Notification[]>();

export const markAllRead = (userId: string) =>
  supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', userId).is('read_at', null);

/** Re-run `onChange` whenever the signed-in person gets a notification. */
export function useNotificationsLive(onChange: () => void) {
  useEffect(() => {
    const ch = supabase
      .channel('notes-live-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, () => onChange())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [onChange]);
}

// ---------------------------------------------------------------- live location

export const fetchPartnerLocations = () => supabase.from('partner_locations').select('*').returns<PartnerLocation[]>();
export const fetchOrderPartnerLocation = (orderId: string) =>
  supabase.from('partner_locations').select('*').eq('order_id', orderId).maybeSingle<PartnerLocation>();

export function useLocationsLive(onChange: () => void) {
  useEffect(() => {
    const ch = supabase
      .channel('loc-live-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'partner_locations' }, () => onChange())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [onChange]);
}

export const mapsLink = (lat: number, lng: number) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

/** "just now", "4 min ago", "2 h ago" */
export function ago(iso: string) {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h} h ago` : new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

// ---------------------------------------------------------------- station settings

export const fetchServiceAreas = () => supabase.from('service_areas').select('*').order('name').returns<ServiceArea[]>();

export async function fetchReport(from: string, to: string) {
  const { data, error } = await supabase.rpc('station_report', { p_from: from, p_to: to });
  return { data: (data as Report) ?? null, error };
}
