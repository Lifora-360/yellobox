import { router, type Href } from 'expo-router';

/**
 * What every "Back" button does: go to the previous screen, or to `fallback` (Home by default)
 * when there is no previous screen, for example when the page was opened from a link or a
 * notification. Without the fallback the button does nothing.
 */
export function goBack(fallback: Href = '/') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
