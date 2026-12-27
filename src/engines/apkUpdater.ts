import { ANDROID_APP_ID, isOfficialApkUrl } from '../config/appVersion';
import { UpdateCheckResult } from './updateChecker';

export type ApkUpdateStage =
  | 'idle'
  | 'checking'
  | 'downloading'
  | 'verifying'
  | 'ready_to_install'
  | 'failed';

export interface ApkUpdateProgress {
  stage: ApkUpdateStage;
  percent: number;
  bytesDownloaded: number;
  totalBytes: number;
  message: string;
  computedSha256?: string;
  verified?: boolean;
  error?: string;
}

const MIN_VALID_APK_BYTES = 100 * 1024; // Reject empty/HTML error pages (<100 KB)

async function computeSha256Hex(buffer: ArrayBuffer): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Secure SHA-256 verification is unavailable in this browser.');
  }
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  const bytes = new Uint8Array(digest);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hasValidZipHeader(bytes: Uint8Array): boolean {
  // Every valid Android APK is a ZIP archive starting with PK\x03\x04
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  );
}

/**
 * Downloads the official verified Muscle Mania APK via the centralized same-origin proxy
 * (/api/releases/apk, which enforces the official GitHub host allowlist), verifies
 * APK archive magic bytes, file size, and SHA-256 checksum (when published), and hands
 * the verified package to the Android Package Installer WITHOUT uninstalling or clearing
 * any existing app data under com.bodygarage.app.
 */
export async function downloadVerifyAndInstallApk(
  release: UpdateCheckResult,
  onProgress: (progress: ApkUpdateProgress) => void
): Promise<{ ok: boolean; error?: string; computedSha256?: string }> {
  try {
    onProgress({
      stage: 'checking',
      percent: 5,
      bytesDownloaded: 0,
      totalBytes: release.apkSizeBytes || 0,
      message: 'Checking official release source and integrity metadata…',
    });

    if (!release.apkVerified) {
      throw new Error(
        'No verified APK release is published yet on GitHub Releases. Wait for the release workflow to finish before downloading.'
      );
    }

    if (!isOfficialApkUrl(release.apkDownloadUrl)) {
      throw new Error('Blocked unverified APK download host. Only official GitHub releases are allowed.');
    }

    // Use same-origin proxy first (CORS-safe + strict SSRF host allowlist)
    const downloadEndpoint = `/api/releases/apk?t=${Date.now()}`;
    onProgress({
      stage: 'downloading',
      percent: 10,
      bytesDownloaded: 0,
      totalBytes: release.apkSizeBytes || 0,
      message: 'Downloading official latest Muscle Mania APK…',
    });

    const response = await fetch(downloadEndpoint, { cache: 'no-store' });
    if (!response.ok) {
      const errBody = (await response.json().catch(() => null)) as { error?: string } | null;
      throw new Error(errBody?.error || `Official APK download failed (HTTP ${response.status}).`);
    }

    const contentLengthHeader = response.headers.get('content-length');
    const totalBytes = Number(contentLengthHeader) || release.apkSizeBytes || 0;

    let fullBuffer: ArrayBuffer;
    if (response.body) {
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          received += value.byteLength;
          const pct = totalBytes > 0 ? Math.min(82, Math.round(10 + (received / totalBytes) * 72)) : 50;
          onProgress({
            stage: 'downloading',
            percent: pct,
            bytesDownloaded: received,
            totalBytes,
            message: 'Downloading verified APK package…',
          });
        }
      }

      const merged = new Uint8Array(received);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
      }
      fullBuffer = merged.buffer;
    } else {
      fullBuffer = await response.arrayBuffer();
    }

    onProgress({
      stage: 'verifying',
      percent: 88,
      bytesDownloaded: fullBuffer.byteLength,
      totalBytes: totalBytes || fullBuffer.byteLength,
      message: 'Verifying APK package structure & SHA-256 checksum…',
    });

    if (fullBuffer.byteLength < MIN_VALID_APK_BYTES) {
      throw new Error('Downloaded file is too small to be a valid Android APK. Refusing to install.');
    }

    if (release.apkSizeBytes > 0 && fullBuffer.byteLength !== release.apkSizeBytes) {
      throw new Error(
        `APK file size mismatch (expected ${release.apkSizeBytes} bytes, got ${fullBuffer.byteLength}). Refusing to install.`
      );
    }

    const rawBytes = new Uint8Array(fullBuffer);
    if (!hasValidZipHeader(rawBytes)) {
      throw new Error('Downloaded file failed APK archive header verification. Refusing to install.');
    }

    const computedSha256 = await computeSha256Hex(fullBuffer);
    if (release.apkSha256) {
      const expected = release.apkSha256.trim().toLowerCase();
      if (computedSha256 !== expected) {
        throw new Error(
          `SHA-256 checksum mismatch! Expected ${expected.slice(0, 12)}…, got ${computedSha256.slice(0, 12)}…. Refusing to install unverified APK.`
        );
      }
    }

    // Trigger Android Package Installer / browser download WITHOUT touching existing app data
    const blob = new Blob([fullBuffer], { type: 'application/vnd.android.package-archive' });
    const objectUrl = URL.createObjectURL(blob);

    // Optional native Capacitor plugin bridge if bundled in future signed APK
    const capWindow = window as unknown as {
      Capacitor?: {
        Plugins?: {
          AppUpdater?: { installApk?: (opts: { appId: string; url: string; sha256: string }) => Promise<void> };
        };
      };
    };
    const nativeInstaller = capWindow.Capacitor?.Plugins?.AppUpdater?.installApk;
    if (nativeInstaller) {
      await nativeInstaller({
        appId: ANDROID_APP_ID,
        url: release.apkDownloadUrl,
        sha256: computedSha256,
      });
    } else {
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = `BodyGarage-v${release.latestVersion || 'latest'}.apk`;
      anchor.rel = 'noopener noreferrer';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    }

    onProgress({
      stage: 'ready_to_install',
      percent: 100,
      bytesDownloaded: fullBuffer.byteLength,
      totalBytes: fullBuffer.byteLength,
      computedSha256,
      verified: true,
      message: `Verified! Open the downloaded APK to upgrade ${ANDROID_APP_ID} in place — your workouts, profile, and settings will be preserved.`,
    });

    return { ok: true, computedSha256 };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to verify and download update.';
    onProgress({
      stage: 'failed',
      percent: 0,
      bytesDownloaded: 0,
      totalBytes: 0,
      verified: false,
      message,
      error: message,
    });
    return { ok: false, error: message };
  }
}
