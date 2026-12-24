/**
 * Phone alerts. Each phone saves its Firebase token against the signed-in person; the database hands every
 * new notification to supabase/functions/send-push, which sends it to that person's phones.
 * Android only for now: iPhones need an Apple developer account first.
 */
import { Button, Notice } from '@yellobox/ui';
import * as Notifications from 'expo-notifications';
import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';

import { supabase } from './supabase';

const CHANNEL = 'orders'; // send-push uses the same name
const on = Platform.OS === 'android';

if (on) {
  // Show alerts while the app is open too.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

/** This phone's token, or null when the build has no Firebase settings or Google Play services are missing. */
async function phoneToken(): Promise<string | null> {
  if (!on) return null;
  try {
    return String((await Notifications.getDevicePushTokenAsync()).data);
  } catch {
    return null;
  }
}

const save = async (token: string) => {
  const { error } = await supabase.rpc('save_push_token', { p_token: token, p_platform: 'android' });
  if (error) console.warn('[alerts] could not save this phone', error.message);
};

/** Register this phone. With `ask`, first ask for permission if the person hasn't been asked yet. */
export async function turnOnAlerts(ask: boolean) {
  const token = await phoneToken();
  if (!token) return;
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Orders', importance: Notifications.AndroidImportance.HIGH });
    let p = await Notifications.getPermissionsAsync();
    if (!p.granted && p.canAskAgain && ask) p = await Notifications.requestPermissionsAsync();
    if (p.granted) await save(token);
  } catch (e) {
    console.warn('[alerts] could not turn on alerts', e);
  }
}

/** Forget this phone, so the next person to use it doesn't get someone else's alerts. Call before signing out. */
export async function turnOffAlerts() {
  const token = await phoneToken();
  if (token) await supabase.rpc('drop_push_token', { p_token: token });
}

/** For the signed-in part of an app: registers the phone, and opens the order when an alert is tapped. */
export function usePhoneAlerts({ ask, orderPath }: { ask: boolean; orderPath: '/order/[id]' | '/job/[id]' }) {
  useEffect(() => {
    if (!on) return;
    void turnOnAlerts(ask);
    const changed = Notifications.addPushTokenListener((t) => {
      Notifications.getPermissionsAsync().then((p) => { if (p.granted) void save(String(t.data)); }, () => {});
    });
    const open = (r: Notifications.NotificationResponse | null) => {
      if (!r) return;
      const id = r.notification.request.content.data?.order_id;
      void Notifications.clearLastNotificationResponseAsync().catch(() => {});
      if (typeof id === 'string') setTimeout(() => router.push({ pathname: orderPath, params: { id } } as unknown as Href), 0);
    };
    // The alert that started the app, then any tapped while it is running.
    Notifications.getLastNotificationResponseAsync().then(open, () => {});
    const tapped = Notifications.addNotificationResponseReceivedListener(open);
    return () => {
      changed.remove();
      tapped.remove();
    };
  }, [ask, orderPath]);
}

/** Tells team members when their phone blocks alerts, because they would miss jobs. */
export function AlertsOffNotice({ text }: { text: string }) {
  const [off, setOff] = useState(false);
  useFocusEffect(
    useCallback(() => {
      if (!on) return;
      let here = true;
      (async () => {
        const p = await Notifications.getPermissionsAsync();
        const blocked = !p.granted && !p.canAskAgain && !!(await phoneToken());
        if (here) setOff(blocked);
      })().catch(() => {});
      return () => { here = false; };
    }, []),
  );
  if (!off) return null;
  return (
    <Notice tone="accent" text={text}>
      <Button title="Open phone settings" kind="secondary" small onPress={() => Linking.openSettings()} />
    </Notice>
  );
}
