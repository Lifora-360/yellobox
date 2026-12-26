// Sends one notification to its owner's phones: Android through Firebase Cloud Messaging, iPhones through Apple.
// The database calls this for every new row in notifications (on_notification_push in
// supabase/migrations/20261224000000_bills_alerts_weight.sql). The secret in push_config proves the call
// came from there, so deploy it without JWT checks.
// Android needs the secret FIREBASE_SERVICE_ACCOUNT: the JSON key from Firebase, Project settings > Service accounts.
// iPhone needs APPLE_PUSH_KEY (the whole .p8 file), APPLE_KEY_ID and APPLE_TEAM_ID, from Apple's developer site, Keys.
// Phones whose platform isn't set up yet are skipped.
import { createClient } from 'npm:@supabase/supabase-js@2';

type Note = { id: string; order_id: string | null; body: string };
type Result = 'sent' | 'removed' | 'failed' | 'not set up';
type Account = { project_id: string; client_email: string; private_key: string };

const b64url = (data: string | Uint8Array) => {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const pemBytes = (pem: string) => Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, '').replace(/\s/g, '')), (c) => c.charCodeAt(0));

let access: { token: string; until: number } | null = null;

/** A Google access token for the service account, kept until shortly before it runs out. */
async function accessToken(a: Account) {
  const now = Math.floor(Date.now() / 1000);
  if (access && access.until > now + 60) return access.token;
  const claim = { iss: a.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 };
  const unsigned = `${b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64url(JSON.stringify(claim))}`;
  const key = await crypto.subtle.importKey('pkcs8', pemBytes(a.private_key), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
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

async function sendAndroid(phone: string, note: Note): Promise<Result> {
  const raw = Deno.env.get('FIREBASE_SERVICE_ACCOUNT');
  if (!raw) return 'not set up';
  const account = JSON.parse(raw) as Account;
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await accessToken(account)}`, 'Content-Type': 'application/json' },
    // Data only, in the shape expo-notifications reads: it shows the alert and hands `body` to the app on tap.
    body: JSON.stringify({
      message: {
        token: phone,
        android: { priority: 'HIGH' },
        data: { title: 'YelloBox', message: note.body, channelId: 'orders', tag: note.id, body: JSON.stringify({ order_id: note.order_id }) },
      },
    }),
  });
  if (res.ok) return 'sent';
  const text = await res.text();
  if (res.status === 404 || text.includes('UNREGISTERED')) return 'removed';
  console.error('FCM', res.status, text.slice(0, 300));
  return 'failed';
}

let appleJwt: { token: string; until: number } | null = null;

/** Apple wants the same signed token reused for 20 to 60 minutes. */
async function appleToken(key: string, keyId: string, teamId: string) {
  const now = Math.floor(Date.now() / 1000);
  if (appleJwt && appleJwt.until > now) return appleJwt.token;
  const unsigned = `${b64url(JSON.stringify({ alg: 'ES256', kid: keyId }))}.${b64url(JSON.stringify({ iss: teamId, iat: now }))}`;
  const k = await crypto.subtle.importKey('pkcs8', pemBytes(key), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, new TextEncoder().encode(unsigned)));
  appleJwt = { token: `${unsigned}.${b64url(sig)}`, until: now + 40 * 60 };
  return appleJwt.token;
}

/** Each role has its own app, and Apple needs to be told which app an alert is for. */
const APP_FOR: Record<string, string> = { partner: 'app.yellobox.partner', staff: 'app.yellobox.station' };

async function sendApple(phone: string, note: Note, role: string): Promise<Result> {
  const key = Deno.env.get('APPLE_PUSH_KEY');
  const keyId = Deno.env.get('APPLE_KEY_ID');
  const teamId = Deno.env.get('APPLE_TEAM_ID');
  if (!key || !keyId || !teamId) return 'not set up';
  const res = await fetch(`https://api.push.apple.com/3/device/${phone}`, {
    method: 'POST',
    headers: {
      authorization: `bearer ${await appleToken(key, keyId, teamId)}`,
      'apns-topic': APP_FOR[role] ?? 'app.yellobox.customer',
      'apns-push-type': 'alert',
      'apns-priority': '10',
      'apns-id': note.id,
    },
    // expo-notifications hands `body` to the app when the alert is tapped.
    body: JSON.stringify({ aps: { alert: { title: 'YelloBox', body: note.body }, sound: 'default' }, body: { order_id: note.order_id } }),
  });
  if (res.ok) return 'sent';
  const text = await res.text();
  if (res.status === 410) return 'removed';
  console.error('APNs', res.status, text.slice(0, 300));
  return 'failed';
}

Deno.serve(async (req) => {
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: cfg } = await db.from('push_config').select('secret').maybeSingle();
  if (!cfg || req.headers.get('x-push-secret') !== cfg.secret) return new Response('not allowed', { status: 401 });
  const { id } = await req.json().catch(() => ({ id: null }));
  if (typeof id !== 'string') return new Response('no notification', { status: 400 });
  const { data: note } = await db.from('notifications').select('id, user_id, order_id, body, profiles(role)').eq('id', id).maybeSingle();
  if (!note) return new Response('gone');
  const { data: phones } = await db.from('push_tokens').select('token, platform').eq('user_id', note.user_id);
  if (!phones?.length) return new Response('no phones');

  const role = (note.profiles as unknown as { role: string } | null)?.role ?? 'customer';
  const results = await Promise.all(phones.map(async (p) => {
    try {
      const result = p.platform === 'ios' ? await sendApple(p.token, note, role) : await sendAndroid(p.token, note);
      // The app was removed from that phone: forget it.
      if (result === 'removed') await db.from('push_tokens').delete().eq('token', p.token);
      return result;
    } catch (e) {
      // One phone's problem must not stop the others.
      console.error(p.platform, String(e).slice(0, 300));
      return 'failed';
    }
  }));
  return Response.json({ results });
});
