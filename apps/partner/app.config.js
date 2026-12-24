const fs = require('fs');
const path = require('path');

// Phone alerts on Android need Firebase's google-services.json (one file covers all three apps). It sits in
// the main folder, or the build writes it there from the GOOGLE_SERVICES_JSON secret. Without it the app
// still builds and runs, with alerts off.
const firebase = path.resolve(__dirname, '../../google-services.json');

module.exports = ({ config }) =>
  fs.existsSync(firebase) ? { ...config, android: { ...config.android, googleServicesFile: '../../google-services.json' } } : config;
