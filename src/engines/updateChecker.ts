import {
  APP_VERSION,
  ANDROID_APP_ID,
  ANDROID_VERSION_CODE,
  OFFICIAL_APK_DOWNLOAD_URL,
  OFFICIAL_RELEASE_PAGE_URL,
  SCHEMA_COMPAT_VERSION,
  detectRuntimePlatform,
  getEnvConfig,
  isOfficialApkUrl,
} from '../config/appVersion';

export interface RemoteVersionManifest {
  appName: string;
  appId?: string;
  version: string;
  androidVersionCode: number;
  schemaVersion: number;
  minSupportedSchemaVersion?: number;
  releasedAt: string;
  commitSha?: string;
  apkAssetName?: string;
  apkDownloadUrl?: string;
  apkChecksumUrl?: string;
  releasePageUrl?: string;
  apkSha256?: string;
  apkSizeBytes?: number;
  apkSignedRelease?: boolean;
  verified?: boolean;
  source?: 'github_release' | 'local_manifest';
  releaseNotes: string[];
}

export interface UpdateCheckResult {
  checkedAt: string;
  installedVersion: string;
  installedVersionCode: number;
  appId: string;
  platform: 'web' | 'android_apk';
  latestVersion: string | null;
  latestVersionCode: number | null;
  releasedAt: string | null;
  commitSha: string | null;
  updateAvailable: boolean;
  schemaCompatible: boolean;
  releaseNotes: string[];
  apkDownloadUrl: string;
  apkChecksumUrl: string;
  releasePageUrl: string;
  apkSha256: string;
  apkSizeBytes: number;
  apkSignedRelease: boolean;
  apkVerified: boolean;
  source: 'github_release' | 'local_manifest' | 'offline' | 'error';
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

export function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return 'Pending release';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function buildResultFromManifest(
  manifest: RemoteVersionManifest,
  platform: 'web' | 'android_apk',
  checkedAt: string
): UpdateCheckResult {
  const cfg = getEnvConfig();
  const updateAvailable =
    compareSemver(manifest.version, APP_VERSION) > 0 ||
    (platform === 'android_apk' && Number(manifest.androidVersionCode) > ANDROID_VERSION_CODE);
  const minCompat = manifest.minSupportedSchemaVersion ?? 1;
  const schemaCompatible = SCHEMA_COMPAT_VERSION >= minCompat;

  const candidateUrl = manifest.apkDownloadUrl || cfg.apkDownloadUrl || OFFICIAL_APK_DOWNLOAD_URL;
  const safeApkUrl = isOfficialApkUrl(candidateUrl) ? candidateUrl : OFFICIAL_APK_DOWNLOAD_URL;

  return {
    checkedAt,
    installedVersion: APP_VERSION,
    installedVersionCode: ANDROID_VERSION_CODE,
    appId: manifest.appId || ANDROID_APP_ID,
    platform,
    latestVersion: manifest.version,
    latestVersionCode: Number(manifest.androidVersionCode) || ANDROID_VERSION_CODE,
    releasedAt: manifest.releasedAt || null,
    commitSha: manifest.commitSha || null,
    updateAvailable,
    schemaCompatible,
    releaseNotes: Array.isArray(manifest.releaseNotes) ? manifest.releaseNotes : [],
    apkDownloadUrl: safeApkUrl,
    apkChecksumUrl: manifest.apkChecksumUrl || `${safeApkUrl}.sha256`,
    releasePageUrl: manifest.releasePageUrl || OFFICIAL_RELEASE_PAGE_URL,
    apkSha256: manifest.apkSha256 || '',
    apkSizeBytes: Number(manifest.apkSizeBytes) || 0,
    apkSignedRelease: Boolean(manifest.apkSignedRelease),
    apkVerified: Boolean(manifest.verified),
    source: manifest.source || 'local_manifest',
  };
}

/**
 * Checks the centralized release endpoint (/api/releases/latest) first, then falls back
 * cleanly to cache-busted /version.json so both Web App and Android APK see the exact
 * same official latest release metadata.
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
      appId: ANDROID_APP_ID,
      platform,
      latestVersion: null,
      latestVersionCode: null,
      releasedAt: null,
      commitSha: null,
      updateAvailable: false,
      schemaCompatible: true,
      releaseNotes: [],
      apkDownloadUrl: OFFICIAL_APK_DOWNLOAD_URL,
      apkChecksumUrl: `${OFFICIAL_APK_DOWNLOAD_URL}.sha256`,
      releasePageUrl: OFFICIAL_RELEASE_PAGE_URL,
      apkSha256: '',
      apkSizeBytes: 0,
      apkSignedRelease: false,
      apkVerified: false,
      source: 'offline',
      error: 'Offline — reconnect to check for newer releases.',
    };
  }

  const urlsToTry = [cfg.versionCheckUrl, cfg.fallbackVersionUrl].filter(
    (u, idx, arr) => Boolean(u) && arr.indexOf(u) === idx
  );

  let lastError = 'Unable to reach release server.';
  for (const baseUrl of urlsToTry) {
    try {
      const bustUrl = `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}t=${Date.now()}`;
      const res = await fetch(bustUrl, { cache: 'no-store' });
      if (!res.ok) {
        lastError = `HTTP ${res.status}`;
        continue;
      }
      const manifest = (await res.json()) as RemoteVersionManifest;
      if (!manifest || !manifest.version) {
        lastError = 'Invalid release manifest format.';
        continue;
      }
      return buildResultFromManifest(manifest, platform, checkedAt);
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Unable to reach release server.';
    }
  }

  return {
    checkedAt,
    installedVersion: APP_VERSION,
    installedVersionCode: ANDROID_VERSION_CODE,
    appId: ANDROID_APP_ID,
    platform,
    latestVersion: null,
    latestVersionCode: null,
    releasedAt: null,
    commitSha: null,
    updateAvailable: false,
    schemaCompatible: true,
    releaseNotes: [],
    apkDownloadUrl: OFFICIAL_APK_DOWNLOAD_URL,
    apkChecksumUrl: `${OFFICIAL_APK_DOWNLOAD_URL}.sha256`,
    releasePageUrl: OFFICIAL_RELEASE_PAGE_URL,
    apkSha256: '',
    apkSizeBytes: 0,
    apkSignedRelease: false,
    apkVerified: false,
    source: 'error',
    error: lastError,
  };
}
