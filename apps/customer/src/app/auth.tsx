import { Redirect } from 'expo-router';

/** Google sends the person back to <app>://auth. The sign-in screen finishes the job; this just goes home. */
export default function AuthReturn() {
  return <Redirect href="/" />;
}
