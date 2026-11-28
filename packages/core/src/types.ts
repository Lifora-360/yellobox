/** Mirrors supabase/migrations/0001_init.sql. Keep the two in step. */

export type Role = 'customer' | 'guest' | 'partner' | 'staff';
export type StaffLevel = 'owner' | 'manager' | 'counter';
export type AppKind = 'customer' | 'partner' | 'station';

export type ServiceCode = 'everyday' | 'heavy' | 'pooja' | 'silver';
export type Slot = 'morning' | 'evening';

/** Order stages, in order. The numeric index is stored as `orders.stage`. */
export const STAGES = [
  'requested',
  'pickup_assigned',
  'collected',
  'at_station',
  'cleaning',
  'cleaned',
  'out_for_delivery',
  'delivered',
] as const;
export type Stage = (typeof STAGES)[number];

export type Profile = {
  id: string;
  role: Role;
  staff_level: StaffLevel | null;
  station_id: string | null;
  full_name: string | null;
  phone: string | null;
  address: string | null;
  area: string | null;
  referral_code: string | null;
  active: boolean;
};

export type Order = {
  id: string;
  code: string;
  station_id: string;
  customer_id: string;
  service: ServiceCode;
  stage: Stage;
  pickup_date: string;
  slot: Slot;
  crates: number;
  fragile: boolean;
  fragile_note: string | null;
  address: string;
  est_kg: number | null;
  weight_kg: number | null;
  pickup_partner_id: string | null;
  delivery_partner_id: string | null;
  pickup_seal: string | null;
  delivery_seal: string | null;
  walk_in: boolean;
  flag: string | null;
  created_at: string;
};

export type OrderItem = { order_id: string; name: string; qty: number };

export type Plan = {
  code: string;
  name: string;
  price_inr: number;
  kg_per_day: number;
  pickups_per_day: number;
  people: string;
  perk: string;
  active: boolean;
};

export type Settings = {
  station_id: string;
  gst_enabled: boolean;
  gst_rate: number;
  gstin: string | null;
  require_scan: boolean;
  turnaround_min_hours: number;
  turnaround_max_hours: number;
  extra_kg_rate: number;
  min_kg: number;
};
