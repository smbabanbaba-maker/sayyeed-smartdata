import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.elsayyeedsub.app',
  appName: 'EL SAYYEED SUB',
  webDir: 'out',
  server: {
    // The Android shell opens the same production app and Supabase-backed services.
    // Keep this HTTPS origin stable for future Play Store releases.
    url: 'https://elsayyeedsub.com.ng',
    cleartext: false,
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
  },
};

export default config;
