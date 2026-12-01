import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.daybook.app',
  appName: 'Daybook',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    appStartPath: '/app/index.html',
  },
};

export default config;

