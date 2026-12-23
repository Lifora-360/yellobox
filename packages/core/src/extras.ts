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

/** Opens turn-by-turn directions to an address, near Chennai unless the address says otherwise. */
export const directionsLink = (address: string) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(/chennai/i.test(address) ? address : `${address}, Chennai`)}`;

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

// ---------------------------------------------------------------- station master
// (supabase/migrations/20261213000000_client_feedback.sql)

export type StationContact = { name: string; phone: string | null; station: string; personal: boolean };

/** The customer's contact for an order at the station: its station master, or the station's number. */
export async function fetchStationContact(orderId: string) {
  const { data, error } = await supabase.rpc('order_station_contact', { p_order: orderId });
  return { data: (data as StationContact | null) ?? null, error };
}

/** A staff member takes over an order as its station master. */
export async function claimStationMaster(orderId: string): Promise<Result> {
  const { data, error } = await supabase.rpc('claim_station_master', { p_order: orderId });
  return error ? { ok: false, message: error.message } : data;
}

/** Digits only, for tel: and WhatsApp links. */
export const dialable = (e164: string) => e164.replace(/[^\d+]/g, '');
export const whatsappLink = (e164: string, text: string) =>
  `https://wa.me/${e164.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;

// ---------------------------------------------------------------- feedback

export type FeedbackAbout = 'overall' | 'pickup' | 'delivery' | 'station';
export type Feedback = {
  id: string;
  order_id: string;
  rating: number;
  about: FeedbackAbout;
  complaint: boolean;
  comment: string | null;
  resolved_at: string | null;
  created_at: string;
};

export const fetchOrderFeedback = (orderId: string) =>
  supabase.from('feedback').select('*').eq('order_id', orderId).maybeSingle<Feedback>();

export async function giveFeedback(a: { orderId: string; rating: number; comment?: string; complaint?: boolean; about?: FeedbackAbout }): Promise<Result> {
  const { data, error } = await supabase.rpc('give_feedback', {
    p_order: a.orderId,
    p_rating: a.rating,
    p_comment: a.comment ?? null,
    p_complaint: a.complaint ?? false,
    p_about: a.about ?? 'overall',
  });
  return error ? { ok: false, message: error.message } : data;
}

export async function resolveFeedback(id: string): Promise<Result> {
  const { data, error } = await supabase.rpc('resolve_feedback', { p_feedback: id });
  return error ? { ok: false, message: error.message } : data;
}

// ---------------------------------------------------------------- customer-wise and partner-wise reports

export type CustomerPlanRow = {
  customer_id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  plan: string;
  kg_per_day: number;
  first_subscribed: string;
  starts_on: string;
  ends_on: string;
  renew_on: string;
  renewed_until: string | null;
  days_left: number;
  days_total: number;
  pickups: number;
  kg_used: number;
  kg_allowed: number;
  kg_left: number;
  status: 'active' | 'ending' | 'ended' | 'renewed';
};

export async function fetchCustomerPlanReport() {
  const { data, error } = await supabase.rpc('customer_plan_report');
  return { data: (data as CustomerPlanRow[]) ?? null, error };
}

export type PartnerFeedback = {
  id: string;
  code: string;
  customer: string | null;
  rating: number;
  about: FeedbackAbout;
  complaint: boolean;
  comment: string | null;
  at: string;
  resolved: boolean;
  leg: 'pickup' | 'delivery' | 'both';
};
export type PartnerRow = {
  partner_id: string;
  name: string | null;
  phone: string | null;
  active: boolean;
  pending_pickups: number;
  to_station: number;
  pending_deliveries: number;
  pickups: number;
  deliveries: number;
  periods: { period: string; pickups: number; deliveries: number }[];
  rating: number | null;
  ratings: number;
  complaints: number;
  feedback: PartnerFeedback[];
};

export async function fetchPartnerReport(from: string, to: string, group: 'day' | 'month') {
  const { data, error } = await supabase.rpc('partner_report', { p_from: from, p_to: to, p_group: group });
  return { data: (data as PartnerRow[]) ?? null, error };
}
