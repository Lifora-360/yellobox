import type { ServiceCode, Settings, Slot, Stage, StaffLevel } from './types';
import { STAGES } from './types';

export const SERVICES: Record<ServiceCode, { name: string; blurb: string; inPlan: boolean; items: [string, number][] }> = {
  everyday: {
    name: 'Everyday wash',
    blurb: 'Thattu, kinnam, tumblers, tiffin',
    inPlan: true,
    items: [['Thattu (plate)', 0.35], ['Kinnam (bowl)', 0.2], ['Tumbler', 0.15], ['Spoon set', 0.1], ['Tiffin carrier', 0.6], ['Cup', 0.15]],
  },
  heavy: {
    name: 'Heavy cookware',
    blurb: 'Oily kadai, cooker, dosa kal',
    inPlan: true,
    items: [['Kadai', 1.2], ['Pressure cooker', 1.8], ['Kuzhambu chatti', 1], ['Dosa kal', 1.5], ['Idli pot', 1.4], ['Tawa', 1]],
  },
  pooja: {
    name: 'Pooja vessels',
    blurb: 'Brass lamps, kalasam, bells',
    inPlan: false,
    items: [['Vilakku (lamp)', 0.6], ['Kalasam', 0.5], ['Pooja plate', 0.4], ['Bell', 0.2], ['Panchapatram', 0.2]],
  },
  silver: {
    name: 'Silver care',
    blurb: 'Gentle clean for silverware',
    inPlan: false,
    items: [['Silver plate', 0.3], ['Silver tumbler', 0.15], ['Silver bowl', 0.2], ['Silver lamp', 0.5]],
  },
};

export const SLOTS: Record<Slot, string> = {
  morning: 'Morning',
  evening: 'Evening',
};

export const STAGE_LABEL: Record<Stage, string> = {
  requested: 'New request',
  pickup_assigned: 'Pickup assigned',
  collected: 'Collected and sealed',
  at_station: 'At the station',
  cleaning: 'Washing',
  cleaned: 'Clean',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

/** The six steps a customer sees, and which stages fall into each. */
export const CUSTOMER_STEPS: { label: string; detail: string; stages: Stage[] }[] = [
  { label: 'Booked', detail: 'A partner will come at your pickup time', stages: ['requested', 'pickup_assigned'] },
  { label: 'Picked up', detail: 'Counted, weighed and sealed at your door', stages: ['collected'] },
  { label: 'At the station', detail: 'Seal checked on arrival', stages: ['at_station'] },
  { label: 'Washing', detail: 'Scrubbed, washed and sanitised', stages: ['cleaning', 'cleaned'] },
  { label: 'On the way', detail: 'Packed in a fresh crate with a new seal', stages: ['out_for_delivery'] },
  { label: 'Delivered', detail: 'Seal checked at your door', stages: ['delivered'] },
];

export const stageIndex = (s: Stage) => (s === 'cancelled' ? -1 : STAGES.indexOf(s));
export const customerStep = (s: Stage) => CUSTOMER_STEPS.findIndex((c) => c.stages.includes(s));

export function estimateKg(service: ServiceCode, items: Record<string, number>) {
  return SERVICES[service].items.reduce((kg, [name, w]) => kg + (items[name] ?? 0) * w, 0);
}

export type Bill = { lines: { label: string; amount: number }[]; subtotal: number; gst: number; total: number };

/**
 * Price an order. Plan holders pay nothing for in-plan services up to their daily kg,
 * then the extra-kg rate. Everything else is per kg with a minimum.
 * GST is added only when the station has it switched on.
 */
export function priceOrder(args: {
  service: ServiceCode;
  kg: number;
  ratePerKg: number;
  planKgPerDay?: number | null;
  planName?: string | null;
  settings: Pick<Settings, 'gst_enabled' | 'gst_rate' | 'extra_kg_rate' | 'min_kg'>;
}): Bill {
  const { service, kg, ratePerKg, planKgPerDay, planName, settings } = args;
  const lines: Bill['lines'] = [];
  let subtotal = 0;
  if (planKgPerDay && SERVICES[service].inPlan) {
    lines.push({ label: `Covered by ${planName ?? 'your plan'}`, amount: 0 });
    const extra = Math.max(0, kg - planKgPerDay);
    if (extra > 0) {
      subtotal = extra * settings.extra_kg_rate;
      lines.push({ label: `Over your daily limit: ${round1(extra)} kg × ₹${settings.extra_kg_rate}`, amount: subtotal });
    }
  } else {
    const billed = Math.max(settings.min_kg, kg);
    subtotal = billed * ratePerKg;
    lines.push({ label: `${SERVICES[service].name}: ${round1(billed)} kg × ₹${ratePerKg}`, amount: subtotal });
  }
  subtotal = Math.round(subtotal);
  const gst = settings.gst_enabled ? Math.round((subtotal * settings.gst_rate) / 100) : 0;
  return { lines, subtotal, gst, total: subtotal + gst };
}

export const round1 = (n: number) => Math.round(n * 10) / 10;
export const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

/** Normalise an Indian mobile number to E.164 (+91XXXXXXXXXX), or null if invalid. */
export function toE164(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  const ten = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  return /^[6-9]\d{9}$/.test(ten) ? '+91' + ten : null;
}

export const prettyPhone = (e164: string | null) =>
  e164 ? `+91 ${e164.slice(-10, -5)} ${e164.slice(-5)}` : '';

/**
 * What each staff level is called in the apps. The database keeps 'manager' and 'counter';
 * the client calls them Admin and Station master.
 */
export const STAFF_LABEL: Record<StaffLevel, string> = {
  owner: 'Owner',
  manager: 'Admin',
  counter: 'Station master',
};
