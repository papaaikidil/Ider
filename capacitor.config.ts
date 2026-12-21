import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'id.ider.app',
  appName: 'Ider',
  webDir: 'dist',
  android: { allowMixedContent: false },
};

export default config;
