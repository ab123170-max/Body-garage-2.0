/**
 * Shared Capacitor configuration for Muscle Mania Android APK.
 * Uses the exact same compiled `dist/` bundle produced by `npm run build` for the Web App.
 * Android applicationId (`com.bodygarage.app`) is preserved so existing installations update safely.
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
    backgroundColor?: string;
  };
  plugins?: Record<string, Record<string, unknown>>;
}

const config: CapacitorSharedConfig = {
  appId: 'com.bodygarage.app',
  appName: 'Muscle Mania',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
    backgroundColor: '#0B0D10',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      backgroundColor: '#0B0D10',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_icon_config_sample',
      iconColor: '#EA580C',
      sound: 'beep.wav',
    },
  },
};

export default config;
