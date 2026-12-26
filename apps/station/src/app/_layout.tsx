import { AuthProvider, CrashScreen, StartingScreen, useAuth } from '@yellobox/core';
import { useBrandFonts } from '@yellobox/ui';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

SplashScreen.preventAutoHideAsync();

// A page that crashes shows a message and a Try again button instead of a blank screen.
export const ErrorBoundary = CrashScreen;

function Navigator() {
  const { profile, loading: signingIn } = useAuth();
  const fonts = useBrandFonts();
  const loading = signingIn || !fonts;
  useEffect(() => {
    if (!loading) SplashScreen.hideAsync();
  }, [loading]);
  if (loading) return <StartingScreen />;
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!!profile}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={!profile}>
        {/* Its backdrop is dark in light mode too, so the phone's clock and icons are white. */}
        <Stack.Screen name="sign-in" options={{ statusBarStyle: 'light' }} />
        <Stack.Screen name="auth" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider app="station">
      <StatusBar style="auto" />
      <Navigator />
    </AuthProvider>
  );
}
