import { PhoneSignIn } from '@yellobox/core';

export default function SignIn() {
  return <PhoneSignIn appName="Customer app" intro="Use your mobile number. New numbers are registered in the next step." allowGuest />;
}
