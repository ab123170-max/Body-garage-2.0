/**
 * Shared Capacitor configuration for Body Garage 2.0 Android APK.
 * Uses the exact same compiled `dist/` bundle produced by `npm run build` for the Web App.
 * Note: Typed inline so `npm run lint` succeeds before `@capacitor/cli` is installed during APK builds.
 */
interface CapacitorSharedConfig {
  appId: string;
  appName: string;
  webDir: string;
  server?: {
    androidScheme?: 'http' | 'https';
    cleartext?: boolean;
  };
  android?: {
    allowMixedContent?: boolean;
    captureInput?: boolean;
    webContentsDebuggingEnabled?: boolean;
  };
  plugins?: Record<string, Record<string, unknown>>;
}

const config: CapacitorSharedConfig = {
  appId: 'com.bodygarage.app',
  appName: 'Body Garage',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_icon_config_sample',
      iconColor: '#EA580C',
      sound: 'beep.wav',
    },
  },
};

export default config;
