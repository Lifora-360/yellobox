/** Which build this is (the commit it was built from), set by the Android build workflow. Empty in development. */
export const BUILD = (process.env.EXPO_PUBLIC_BUILD ?? '').slice(0, 7);
