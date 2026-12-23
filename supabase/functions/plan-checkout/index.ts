// Turns a plan purchase, or the bill for an order, into a Razorpay payment link.
// The customer app calls this with { plan } or { order } and with the signed-in user's token; it returns { ok, message, url }.
// Needs the secrets RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET. Without them it says online payment is off.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const reply = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return reply({});
  const keyId = Deno.env.get('RAZORPAY_KEY_ID');
  const keySecret = Deno.env.get('RAZORPAY_KEY_SECRET');
  if (!keyId || !keySecret) {
    return reply({ ok: false, message: 'Online payment isn’t switched on yet. Pay at the station in cash or UPI.' });
  }

  const { plan, order } = await req.json().catch(() => ({}));
  if (typeof plan !== 'string' && typeof order !== 'string') return reply({ ok: false, message: 'Choose a plan.' }, 400);

  const url = Deno.env.get('SUPABASE_URL')!;
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const started = typeof order === 'string'
    ? await asUser.rpc('start_order_payment', { p_order: order })
    : await asUser.rpc('start_plan_payment', { p_plan: plan });
  if (started.error) return reply({ ok: false, message: started.error.message });
  const p = started.data as { ok: boolean; message: string; payment_id: string; amount: number; phone: string | null; name: string | null; plan?: string; code?: string };
  if (!p.ok) return reply(p);

  const res = await fetch('https://api.razorpay.com/v1/payment_links', {
    method: 'POST',
    headers: { Authorization: 'Basic ' + btoa(`${keyId}:${keySecret}`), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      amount: Math.round(Number(p.amount) * 100),
      currency: 'INR',
      description: p.code ? `YelloBox order ${p.code}` : `YelloBox ${p.plan} plan, 30 days`,
      reference_id: p.payment_id,
      customer: { contact: p.phone ?? undefined, name: p.name ?? undefined },
      notify: { sms: false, email: false },
      reminder_enable: false,
      expire_by: Math.floor(Date.now() / 1000) + 60 * 60,
      notes: { payment_id: p.payment_id },
    }),
  });
  const link = await res.json();
  if (!res.ok) return reply({ ok: false, message: link?.error?.description ?? 'Razorpay could not start the payment.' }, 502);

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  await admin.from('payments').update({ provider_ref: link.id, link_url: link.short_url }).eq('id', p.payment_id);
  return reply({ ok: true, message: 'Opening payment…', url: link.short_url, payment_id: p.payment_id });
});
