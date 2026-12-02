/**
 * The order flow. Every hand-over goes through a database function that checks the caller,
 * the stage and the seal (supabase/migrations/20261128010000_order_flow.sql).
 */
import { supabase } from './supabase';
import type { Speed, StationService, Closure, DamageReport, Order, OrderEvent, OrderItem, Photo, PhotoKind, Profile, ServiceCode, Slot, Stage } from './types';

export type FlowResult = { ok: boolean; message: string; order?: Order | null };

async function call(fn: string, args: Record<string, unknown>): Promise<FlowResult> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) return { ok: false, message: error.message };
  return data as FlowResult;
}

export const bookOrder = (a: {
  service: ServiceCode;
  date: string;
  slot: Slot;
  address: string;
  items: { name: string; qty: number }[];
  crates: number;
  fragile: boolean;
  fragileNote?: string;
  estKg?: number;
  time?: string | null;
  speed?: Speed;
}) =>
  call('book_order', {
    p_service: a.service,
    p_date: a.date,
    p_slot: a.slot,
    p_address: a.address,
    p_items: a.items,
    p_crates: a.crates,
    p_fragile: a.fragile,
    p_fragile_note: a.fragileNote ?? null,
    p_est_kg: a.estKg ?? null,
    p_time: a.time ?? null,
    p_speed: a.speed ?? 'regular',
  });

/** A customer at the counter: finds or adds them by mobile, and checks the order in at the station. */
export const stationWalkIn = (a: {
  phone: string;
  name: string;
  service: ServiceCode;
  items: { name: string; qty: number }[];
  weightKg?: number;
  crates: number;
  fragile: boolean;
  fragileNote?: string;
  speed: Speed;
}) =>
  call('station_walk_in', {
    p_phone: a.phone,
    p_name: a.name,
    p_service: a.service,
    p_items: a.items,
    p_weight: a.weightKg ?? null,
    p_crates: a.crates,
    p_fragile: a.fragile,
    p_fragile_note: a.fragileNote ?? null,
    p_speed: a.speed,
  });
export const stationHandBack = (orderId: string, seal: string) => call('station_hand_back', { p_order: orderId, p_seal: seal });

export async function staffAddCustomer(phone: string, name: string, address?: string): Promise<{ ok: boolean; message: string }> {
  const { data, error } = await supabase.rpc('staff_add_customer', { p_phone: phone, p_name: name, p_address: address ?? null });
  return error ? { ok: false, message: error.message } : data;
}

/** The customer's own mobile number. No SMS code; a number already on another account is linked at the counter. */
export async function setMyPhone(phone: string): Promise<{ ok: boolean; message: string }> {
  const { data, error } = await supabase.rpc('set_my_phone', { p_phone: phone });
  return error ? { ok: false, message: error.message } : data;
}

/** Staff move a customer's earlier phone record (walk-ins, counter plans) onto the Google account they now use. */
export async function staffLinkCustomer(phone: string, email: string): Promise<{ ok: boolean; message: string }> {
  const { data, error } = await supabase.rpc('staff_link_customer', { p_phone: phone, p_email: email });
  return error ? { ok: false, message: error.message } : data;
}

export const cancelOrder = (orderId: string) => call('cancel_order', { p_order: orderId });
export const acknowledgeDamage = (reportId: string) => call('acknowledge_damage', { p_report: reportId });
export const assignPartner = (orderId: string, partnerId: string, leg: 'pickup' | 'delivery') =>
  call('assign_partner', { p_order: orderId, p_partner: partnerId, p_leg: leg });
export const stationReceive = (orderId: string, seal: string, weightKg?: number) =>
  call('station_receive', { p_order: orderId, p_seal: seal, p_weight: weightKg ?? null });
export const stationAdvance = (orderId: string, stage: Extract<Stage, 'cleaning' | 'cleaned'>) =>
  call('station_advance', { p_order: orderId, p_stage: stage });
export const stationDispatch = (orderId: string, seal: string) => call('station_dispatch', { p_order: orderId, p_seal: seal });
export const clearFlag = (orderId: string) => call('clear_flag', { p_order: orderId });
export const partnerCollect = (orderId: string, seal: string, weightKg?: number) =>
  call('partner_collect', { p_order: orderId, p_seal: seal, p_weight: weightKg ?? null });
export const partnerDeliver = (orderId: string, seal: string) => call('partner_deliver', { p_order: orderId, p_seal: seal });

/** Seal QR codes read "YBSEAL:<code>". */
export const cleanSeal = (raw: string) => raw.replace(/^\s*YBSEAL:/i, '').replace(/\s/g, '').toUpperCase();

// ---------------------------------------------------------------- reads

export const fetchOrder = (id: string) => supabase.from('orders').select('*').eq('id', id).single<Order>();
export const fetchOrderItems = (id: string) => supabase.from('order_items').select('*').eq('order_id', id).returns<OrderItem[]>();
export const fetchOrderEvents = (id: string) =>
  supabase.from('order_events').select('*').eq('order_id', id).order('at').returns<OrderEvent[]>();
export const fetchDamage = (id: string) =>
  supabase.from('damage_reports').select('*').eq('order_id', id).order('created_at').returns<DamageReport[]>();
export const fetchClosures = () =>
  supabase.from('closures').select('*').gte('day', isoDay(new Date())).order('day').returns<Closure[]>();
export const fetchServices = () => supabase.from('services').select('*').returns<StationService[]>();
export const fetchPartners = () =>
  supabase.from('profiles').select('*').eq('role', 'partner').eq('active', true).order('full_name').returns<Profile[]>();

/** Photos for an order, each with a short-lived link (the bucket is private). */
export async function fetchPhotos(orderId: string) {
  const { data, error } = await supabase.from('photos').select('*').eq('order_id', orderId).order('taken_at').returns<Photo[]>();
  if (error || !data?.length) return { data: [] as (Photo & { url: string })[], error };
  const signed = await supabase.storage.from('evidence').createSignedUrls(data.map((p) => p.storage_path), 60 * 60);
  const urls = new Map((signed.data ?? []).map((s) => [s.path, s.signedUrl]));
  return { data: data.map((p) => ({ ...p, url: urls.get(p.storage_path) ?? '' })), error: signed.error };
}

// ---------------------------------------------------------------- evidence

/**
 * Upload a photo taken with the in-app camera and record it against the order.
 * Returns the new photo's id, or an error message.
 */
export async function uploadEvidence(orderId: string, uri: string, kind: PhotoKind, note?: string) {
  const body = await (await fetch(uri)).arrayBuffer();
  const path = `${orderId}/${Date.now()}-${kind}.jpg`;
  const up = await supabase.storage.from('evidence').upload(path, body, { contentType: 'image/jpeg' });
  if (up.error) return { id: null, error: up.error.message };
  const row = await supabase
    .from('photos')
    .insert({ order_id: orderId, kind, storage_path: path, note: note ?? null })
    .select('id')
    .single<{ id: string }>();
  return { id: row.data?.id ?? null, error: row.error?.message ?? null };
}

/** Record existing damage found at pickup, with its photo. */
export async function reportDamage(orderId: string, item: string, note: string, photoUri: string) {
  const photo = await uploadEvidence(orderId, photoUri, 'damage', `${item}: ${note}`);
  if (photo.error) return photo.error;
  const { error } = await supabase.from('damage_reports').insert({ order_id: orderId, item, note, photo_id: photo.id });
  return error?.message ?? null;
}

// ---------------------------------------------------------------- dates

/** yyyy-mm-dd in India time. */
export function isoDay(d: Date) {
  const ist = new Date(d.getTime() + (330 + d.getTimezoneOffset()) * 60_000);
  return `${ist.getFullYear()}-${String(ist.getMonth() + 1).padStart(2, '0')}-${String(ist.getDate()).padStart(2, '0')}`;
}

/** The next `days` days with closures marked. */
export function bookableDays(closures: Closure[], days = 14) {
  const closed = new Map(closures.map((c) => [c.day, c.name]));
  return Array.from({ length: days }, (_, i) => {
    const day = isoDay(new Date(Date.now() + i * 864e5));
    return { day, closed: closed.get(day) ?? null };
  });
}
