/**
 * Single shared version & platform configuration for BOTH Body Garage 2.0 Web App
 * and Body Garage 2.0 Android APK (Capacitor wrapper over the exact same dist/).
 */

export const APP_VERSION = '2.1.0';
export const ANDROID_VERSION_CODE = 210;
export const SCHEMA_COMPAT_VERSION = 11;

export const APP_RELEASE_NOTES = [
  'Unified Daily Routine Planner with pause, rearrange, custom items, and smart adaptation.',
  'AI Smart Workout Planner with 7-day editable schedule and scientific 6-stage exercise ordering.',
  'AI Workout Monitoring System with manual, motion-sensor, and opt-in on-device camera modes.',
  'Shared version manifest, conflict-free offline sync engine, and in-app APK update checker.',
];

export type RuntimePlatform = 'android_apk' | 'web';

export function detectRuntimePlatform(): RuntimePlatform {
  if (typeof window === 'undefined') return 'web';
  const w = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string };
  };
  if (w.Capacitor?.isNativePlatform?.() && w.Capacitor.getPlatform?.() === 'android') {
    return 'android_apk';
  }
  return 'web';
}

export function getEnvConfig() {
  const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};
  return {
    versionCheckUrl: metaEnv.VITE_VERSION_CHECK_URL || '/version.json',
    apkDownloadUrl: metaEnv.VITE_APK_DOWNLOAD_URL || '',
    supabaseUrl: metaEnv.VITE_SUPABASE_URL || '',
    supabaseAnonKey: metaEnv.VITE_SUPABASE_ANON_KEY || '',
    syncEndpointUrl: metaEnv.VITE_SYNC_API_URL || '',
  };
}

export function isCloudBackendConfigured(): boolean {
  const cfg = getEnvConfig();
  return Boolean((cfg.supabaseUrl && cfg.supabaseAnonKey) || cfg.syncEndpointUrl);
}
