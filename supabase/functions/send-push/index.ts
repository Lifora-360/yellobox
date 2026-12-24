// Sends one notification to its owner's phones through Firebase Cloud Messaging.
// The database calls this for every new row in notifications (on_notification_push in
// supabase/migrations/20261224000000_bills_alerts_weight.sql). The secret in push_config proves the call
// came from there, so deploy it without JWT checks.
// Needs the secret FIREBASE_SERVICE_ACCOUNT: the JSON key from Firebase, Project settings > Service accounts.
import { createClient } from 'npm:@supabase/supabase-js@2';

type Account = { project_id: string; client_email: string; private_key: string };

const b64url = (data: string | Uint8Array) => {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

let access: { token: string; until: number } | null = null;

/** A Google access token for the service account, kept until shortly before it runs out. */
async function accessToken(a: Account) {
  const now = Math.floor(Date.now() / 1000);
  if (access && access.until > now + 60) return access.token;
  const claim = { iss: a.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 };
  const unsigned = `${b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64url(JSON.stringify(claim))}`;
  const der = Uint8Array.from(atob(a.private_key.replace(/-----[^-]+-----/g, '').replace(/\s/g, '')), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned)));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${b64url(sig)}` }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`Google sign-in failed: ${body.error_description ?? body.error}`);
  access = { token: body.access_token, until: now + Number(body.expires_in) };
  return access.token;
}

Deno.serve(async (req) => {
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: cfg } = await db.from('push_config').select('secret').maybeSingle();
  if (!cfg || req.headers.get('x-push-secret') !== cfg.secret) return new Response('not allowed', { status: 401 });
  const raw = Deno.env.get('FIREBASE_SERVICE_ACCOUNT');
  if (!raw) return new Response('Firebase is not set up yet', { status: 503 });
  const account = JSON.parse(raw) as Account;

  const { id } = await req.json().catch(() => ({ id: null }));
  if (typeof id !== 'string') return new Response('no notification', { status: 400 });
  const { data: note } = await db.from('notifications').select('id, user_id, order_id, body').eq('id', id).maybeSingle();
  if (!note) return new Response('gone');
  const { data: phones } = await db.from('push_tokens').select('token').eq('user_id', note.user_id).eq('platform', 'android');
  if (!phones?.length) return new Response('no phones');

  const token = await accessToken(account);
  const results = await Promise.all(phones.map(async (p) => {
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      // Data only, in the shape expo-notifications reads: it shows the alert and hands `body` to the app on tap.
      body: JSON.stringify({
        message: {
          token: p.token,
          android: { priority: 'HIGH' },
          data: { title: 'YelloBox', message: note.body, channelId: 'orders', tag: note.id, body: JSON.stringify({ order_id: note.order_id }) },
        },
      }),
    });
    if (res.ok) return 'sent';
    const text = await res.text();
    // The app was removed from that phone: forget it.
    if (res.status === 404 || text.includes('UNREGISTERED')) {
      await db.from('push_tokens').delete().eq('token', p.token);
      return 'removed';
    }
    console.error('FCM', res.status, text.slice(0, 300));
    return 'failed';
  }));
  return Response.json({ results });
});
