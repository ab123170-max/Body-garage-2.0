/**
 * Single shared version, release, and platform configuration for BOTH Muscle Mania Web App
 * and Muscle Mania Android APK (Capacitor wrapper over the exact same dist/).
 *
 * All download buttons, update checks, and GitHub Actions releases reference these
 * exact canonical constants so outdated APK links are never distributed.
 */

export const APP_VERSION = '2.1.0';
export const ANDROID_VERSION_CODE = 210;
export const SCHEMA_COMPAT_VERSION = 11;
export const ANDROID_APP_ID = 'com.bodygarage.app';

export const OFFICIAL_GITHUB_REPO = 'ab123170-max/Body-garage-2.0';
export const OFFICIAL_APK_ASSET_NAME = 'BodyGarage-latest.apk';
export const OFFICIAL_RELEASE_PAGE_URL = `https://github.com/${OFFICIAL_GITHUB_REPO}/releases/latest`;
export const OFFICIAL_APK_DOWNLOAD_URL = `https://github.com/${OFFICIAL_GITHUB_REPO}/releases/latest/download/${OFFICIAL_APK_ASSET_NAME}`;
export const OFFICIAL_CHECKSUM_URL = `https://github.com/${OFFICIAL_GITHUB_REPO}/releases/latest/download/${OFFICIAL_APK_ASSET_NAME}.sha256`;
export const OFFICIAL_RELEASE_MANIFEST_URL = `https://github.com/${OFFICIAL_GITHUB_REPO}/releases/latest/download/latest-release.json`;
export const OFFICIAL_DOWNLOAD_PAGE_PATH = '/download';

export const ALLOWED_APK_HOSTS = new Set([
  'github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
]);

export const APP_RELEASE_NOTES = [
  'Rebranded to MUSCLE MANIA — Train Hard. Build Muscle. Transform Yourself. — across web and Android with new logo, launcher icon, and animated splash screen.',
  'Preserves existing Android package ID (com.bodygarage.app) and all local user data for seamless in-place upgrades.',
  'Centralized official release system ensuring GitHub, Vercel, and in-app downloads serve the exact same verified version.',
  'Upgraded Stickman Exercise Demonstration Engine with front/side/back angles, muscle contraction highlights, mistake comparisons, and voice coaching.',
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

export function isOfficialApkUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  if (rawUrl.startsWith('/api/releases/apk')) return true;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    return ALLOWED_APK_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function getEnvConfig() {
  const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};
  return {
    versionCheckUrl: metaEnv.VITE_VERSION_CHECK_URL || '/api/releases/latest',
    fallbackVersionUrl: '/version.json',
    apkDownloadUrl: metaEnv.VITE_APK_DOWNLOAD_URL || OFFICIAL_APK_DOWNLOAD_URL,
    supabaseUrl: metaEnv.VITE_SUPABASE_URL || '',
    supabaseAnonKey: metaEnv.VITE_SUPABASE_ANON_KEY || '',
    syncEndpointUrl: metaEnv.VITE_SYNC_API_URL || '',
  };
}

export function isCloudBackendConfigured(): boolean {
  const cfg = getEnvConfig();
  return Boolean((cfg.supabaseUrl && cfg.supabaseAnonKey) || cfg.syncEndpointUrl);
}
