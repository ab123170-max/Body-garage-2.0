import {
  APP_VERSION,
  ANDROID_VERSION_CODE,
  SCHEMA_COMPAT_VERSION,
  detectRuntimePlatform,
  getEnvConfig,
} from '../config/appVersion';

export interface RemoteVersionManifest {
  appName: string;
  version: string;
  androidVersionCode: number;
  schemaVersion: number;
  minSupportedSchemaVersion?: number;
  releasedAt: string;
  apkDownloadUrl?: string;
  releaseNotes: string[];
}

export interface UpdateCheckResult {
  checkedAt: string;
  installedVersion: string;
  installedVersionCode: number;
  platform: 'web' | 'android_apk';
  latestVersion: string | null;
  latestVersionCode: number | null;
  updateAvailable: boolean;
  schemaCompatible: boolean;
  releaseNotes: string[];
  apkDownloadUrl: string;
  error?: string;
}

/**
 * Compares two semver strings (e.g. "2.1.0" vs "2.2.0").
 * Returns >0 if a > b, <0 if a < b, 0 if equal.
 */
export function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length, 3); i++) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va !== vb) return va > vb ? 1 : -1;
  }
  return 0;
}

/**
 * Checks the published version manifest without claiming an APK updated itself.
 * Users explicitly open the official APK download URL and preserve data via same appId/versionCode upgrade.
 */
export async function checkForAppUpdate(): Promise<UpdateCheckResult> {
  const cfg = getEnvConfig();
  const platform = detectRuntimePlatform();
  const checkedAt = new Date().toISOString();

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      checkedAt,
      installedVersion: APP_VERSION,
      installedVersionCode: ANDROID_VERSION_CODE,
      platform,
      latestVersion: null,
      latestVersionCode: null,
      updateAvailable: false,
      schemaCompatible: true,
      releaseNotes: [],
      apkDownloadUrl: cfg.apkDownloadUrl,
      error: 'Offline — reconnect to check for newer releases.',
    };
  }

  try {
    const url = `${cfg.versionCheckUrl}${cfg.versionCheckUrl.includes('?') ? '&' : '?'}t=${Date.now()}`;
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const manifest = (await res.json()) as RemoteVersionManifest;
    const updateAvailable =
      compareSemver(manifest.version, APP_VERSION) > 0 ||
      (platform === 'android_apk' && manifest.androidVersionCode > ANDROID_VERSION_CODE);
    const minCompat = manifest.minSupportedSchemaVersion ?? 1;
    const schemaCompatible = SCHEMA_COMPAT_VERSION >= minCompat;

    return {
      checkedAt,
      installedVersion: APP_VERSION,
      installedVersionCode: ANDROID_VERSION_CODE,
      platform,
      latestVersion: manifest.version,
      latestVersionCode: manifest.androidVersionCode,
      updateAvailable,
      schemaCompatible,
      releaseNotes: Array.isArray(manifest.releaseNotes) ? manifest.releaseNotes : [],
      apkDownloadUrl: manifest.apkDownloadUrl || cfg.apkDownloadUrl || '',
    };
  } catch (err) {
    return {
      checkedAt,
      installedVersion: APP_VERSION,
      installedVersionCode: ANDROID_VERSION_CODE,
      platform,
      latestVersion: null,
      latestVersionCode: null,
      updateAvailable: false,
      schemaCompatible: true,
      releaseNotes: [],
      apkDownloadUrl: cfg.apkDownloadUrl,
      error: err instanceof Error ? err.message : 'Unable to reach update server.',
    };
  }
}
