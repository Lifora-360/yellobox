import { useAuth } from '@yellobox/core';
import { Redirect } from 'expo-router';

/**
 * Google sends the person back to <app>://auth. The sign-in screen finishes the job.
 * This screen only sends them on: home once signed in, otherwise to sign-in.
 */
export default function AuthReturn() {
  const { profile } = useAuth();
  return <Redirect href={profile ? '/' : '/sign-in'} />;
}
