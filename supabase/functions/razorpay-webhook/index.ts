// Razorpay calls this when a payment link is paid. It checks Razorpay's signature, then starts the plan or marks the order’s bill as paid.
// Set it up in Razorpay: Settings > Webhooks > URL https://<project>.supabase.co/functions/v1/razorpay-webhook,
// event "payment_link.paid", and the same secret as RAZORPAY_WEBHOOK_SECRET here.
// Deployed without JWT checks: Razorpay can't send one, the signature is the check.
import { createClient } from 'npm:@supabase/supabase-js@2';

async function hmacHex(secret: string, body: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

Deno.serve(async (req) => {
  const secret = Deno.env.get('RAZORPAY_WEBHOOK_SECRET');
  if (!secret) return new Response('not configured', { status: 503 });
  const body = await req.text();
  const given = req.headers.get('X-Razorpay-Signature') ?? '';
  if (!same(await hmacHex(secret, body), given)) return new Response('bad signature', { status: 401 });

  const event = JSON.parse(body);
  if (event.event !== 'payment_link.paid') return new Response('ignored');
  const paymentId = event.payload?.payment_link?.entity?.reference_id;
  const ref = event.payload?.payment?.entity?.id ?? event.payload?.payment_link?.entity?.id;
  if (!paymentId) return new Response('no reference', { status: 400 });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data, error } = await admin.rpc('confirm_plan_payment', { p_payment: paymentId, p_ref: ref });
  if (error) return new Response(error.message, { status: 500 });
  return new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } });
});
