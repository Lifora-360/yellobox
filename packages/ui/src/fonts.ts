import { useFonts } from 'expo-font';

/** Loads the brand fonts. True once they are ready, or if they fail, so a font can never block the app. */
export function useBrandFonts(): boolean {
  const [loaded, error] = useFonts({
    'AnekLatin-Regular': require('../assets/fonts/AnekLatin-Regular.ttf'),
    'AnekLatin-Medium': require('../assets/fonts/AnekLatin-Medium.ttf'),
    'AnekLatin-Bold': require('../assets/fonts/AnekLatin-Bold.ttf'),
    'AnekLatin-Display': require('../assets/fonts/AnekLatin-Display.ttf'),
  });
  return loaded || !!error;
}
