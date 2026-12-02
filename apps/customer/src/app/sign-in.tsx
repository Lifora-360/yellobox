import { SignIn } from '@yellobox/core';

export default function SignInScreen() {
  return <SignIn appName="Customer app" intro="Sign in with your Google account. New customers are set up straight away." allowGuest />;
}
