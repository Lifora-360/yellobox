/** Mirrors supabase/migrations. Keep the two in step. */

export type Role = 'customer' | 'guest' | 'partner' | 'staff';
export type StaffLevel = 'owner' | 'manager' | 'counter';
export type AppKind = 'customer' | 'partner' | 'station';

export type ServiceCode = 'everyday' | 'heavy' | 'pooja' | 'silver';
export type Slot = 'morning' | 'evening';
export type Speed = 'regular' | 'express';

/** Order stages, in order. `cancelled` sits outside the flow. */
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
export type Stage = (typeof STAGES)[number] | 'cancelled';

export type Profile = {
  id: string;
  role: Role;
  staff_level: StaffLevel | null;
  station_id: string | null;
  full_name: string | null;
  phone: string | null;
  email: string | null;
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
  pickup_time: string | null;
  speed: Speed;
  express_fee: number;
  station_master_id: string | null;
  created_at: string;
};

export type OrderItem = { id: string; order_id: string; name: string; qty: number };

export type PhotoKind = 'pickup' | 'damage' | 'arrival' | 'cleaned' | 'packed' | 'delivery' | 'walk_in';
export type Photo = { id: string; order_id: string; kind: PhotoKind; storage_path: string; note: string | null; taken_at: string };
export type DamageReport = { id: string; order_id: string; item: string; note: string | null; photo_id: string | null; customer_approved_at: string | null; created_at: string };
export type Closure = { id: string; station_id: string; day: string; name: string };
export type OrderEvent = { id: number; order_id: string; stage: Stage; note: string | null; at: string };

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
  morning_slot: string;
  evening_slot: string;
  express_fee: number;
  express_minutes: number;
  open_time: string;
  close_time: string;
  /** Missing until the December 24 database update has run. */
  online_payments?: boolean;
};

export type PayMethod = 'cash' | 'upi' | 'card';
export type OrderBill = {
  order_id: string;
  station_id: string;
  kg: number;
  lines: { label: string; amount: number }[];
  gst: number;
  total: number;
  /** covered: the plan covers it, nothing to pay. */
  status: 'due' | 'paid' | 'covered';
  method: PayMethod | 'online' | null;
  paid_at: string | null;
  created_at: string;
};
export type DueBill = OrderBill & { orders: Pick<Order, 'code' | 'service' | 'address' | 'pickup_date' | 'walk_in' | 'stage'> | null };

export type StationService = { station_id: string; code: ServiceCode; name: string; rate_per_kg: number; in_plan: boolean };

export type Subscription = {
  id: string;
  customer_id: string;
  station_id: string;
  plan_code: string;
  starts_on: string;
  ends_on: string;
  status: 'active' | 'paused' | 'expired' | 'cancelled';
  paused_days: number;
  created_at: string;
};
export type ServiceArea = { id: string; station_id: string; name: string; pincode: string | null };
export type Notification = { id: string; user_id: string; order_id: string | null; body: string; read_at: string | null; created_at: string };
export type PartnerLocation = { partner_id: string; order_id: string | null; lat: number; lng: number; heading: number | null; updated_at: string };
export type Report = {
  orders: number;
  delivered: number;
  cancelled: number;
  walk_in: number;
  flagged: number;
  kg: number;
  by_service: Partial<Record<ServiceCode, number>>;
  revenue: number;
  gst: number;
  plans_sold: number;
  active_plans: number;
};
