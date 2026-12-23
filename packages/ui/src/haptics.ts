import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const run = (f: () => Promise<void>) => {
  if (Platform.OS !== 'web') f().catch(() => {});
};

/** Small touches of feedback. Silent on web and on phones without a haptic motor. */
export const buzz = {
  tick: () => run(() => Haptics.selectionAsync()),
  press: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  success: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  error: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
};
