const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

// Android turns its memory checker (GWP-ASan) on for a small random share of app starts. The checker
// can't walk the separate stack that Hermes, the JavaScript engine, runs on, and it crashed the
// partner app while it was opening (seen in the emulator tests, Android 14). It only gathers reports
// for developers, so it is switched off.
module.exports = (config) =>
  withAndroidManifest(config, (c) => {
    AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults).$['android:gwpAsanMode'] = 'never';
    return c;
  });
