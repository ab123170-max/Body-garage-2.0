import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  ANDROID_APP_ID,
  ANDROID_VERSION_CODE,
  APP_RELEASE_NOTES,
  APP_VERSION,
  OFFICIAL_APK_DOWNLOAD_URL,
  OFFICIAL_RELEASE_PAGE_URL,
  detectRuntimePlatform,
} from '../config/appVersion';
import { formatBytes } from '../engines/updateChecker';
import { ApkUpdateProgress, downloadVerifyAndInstallApk } from '../engines/apkUpdater';
import { useApp } from '../context/AppContext';
import { ModalSheet } from '../components/ui/Primitives';
import { MuscleManiaLogo } from '../components/brand/MuscleManiaLogo';

/**
 * Single Official Download & Universal Update Page for Muscle Mania.
 * Every download / update button across GitHub, Vercel, Settings, and update banners
 * routes through this centralized page and the exact same latest verified release.
 */
export function DownloadPageModal() {
  const {
    showDownloadPage,
    setShowDownloadPage,
    updateInfo,
    isCheckingUpdate,
    checkForUpdatesNow,
    toast,
  } = useApp();

  const [progress, setProgress] = useState<ApkUpdateProgress>({
    stage: 'idle',
    percent: 0,
    bytesDownloaded: 0,
    totalBytes: 0,
    message: '',
  });

  const platform = detectRuntimePlatform();
  const isBusy =
    progress.stage === 'checking' ||
    progress.stage === 'downloading' ||
    progress.stage === 'verifying';

  const displayVersion = updateInfo?.latestVersion || APP_VERSION;
  const displayCode = updateInfo?.latestVersionCode || ANDROID_VERSION_CODE;
  const displayDate = updateInfo?.releasedAt
    ? new Date(updateInfo.releasedAt).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : 'Pending publication';
  const displayNotes =
    updateInfo && updateInfo.releaseNotes.length > 0 ? updateInfo.releaseNotes : APP_RELEASE_NOTES;
  const apkVerified = Boolean(updateInfo?.apkVerified);
  const releasePageUrl = updateInfo?.releasePageUrl || OFFICIAL_RELEASE_PAGE_URL;
  const canonicalUrl = updateInfo?.apkDownloadUrl || OFFICIAL_APK_DOWNLOAD_URL;

  const handleUpdateNow = async () => {
    if (!updateInfo) {
      await checkForUpdatesNow();
      return;
    }
    const res = await downloadVerifyAndInstallApk(updateInfo, setProgress);
    if (res.ok) {
      toast('Verified APK ready — open it to upgrade without losing data.', 'success');
    } else if (res.error) {
      toast(res.error, 'warning');
    }
  };

  return (
    <ModalSheet
      open={showDownloadPage}
      onClose={() => {
        if (!isBusy) setShowDownloadPage(false);
      }}
      title="Official Muscle Mania Download & Updates"
      subtitle="Train Hard. Build Muscle. Transform Yourself. · Verified release shared across GitHub, Vercel & Android"
      maxWidth="max-w-xl"
    >
      <div className="space-y-4 text-xs">
        {/* Release Summary Card */}
        <div className="rounded-2xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5">
              <MuscleManiaLogo size="sm" />
              <p className="text-[10px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                Official Latest Release
              </p>
              <h3 className="font-display text-2xl font-extrabold text-[#111318] dark:text-white">
                Muscle Mania v{displayVersion}
                <span className="ml-2 font-mono-num text-xs font-semibold text-[#5A6270] dark:text-[#949BA6]">
                  (build {displayCode})
                </span>
              </h3>
            </div>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[10px] font-bold ${
                apkVerified
                  ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-500/12 border-amber-500/35 text-amber-800 dark:text-amber-300'
              }`}
            >
              {apkVerified ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5" /> Verified Release
                </>
              ) : (
                <>
                  <AlertTriangle className="w-3.5 h-3.5" /> Awaiting Verified Build
                </>
              )}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
            <div className="rounded-xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] p-2.5">
              <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Installed</p>
              <p className="font-mono-num font-bold text-[#111318] dark:text-white">
                v{APP_VERSION} ({platform === 'android_apk' ? 'APK' : 'Web'})
              </p>
            </div>
            <div className="rounded-xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] p-2.5">
              <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Release Date</p>
              <p className="font-semibold text-[#111318] dark:text-white truncate">{displayDate}</p>
            </div>
            <div className="rounded-xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] p-2.5 col-span-2 sm:col-span-1">
              <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">APK Size</p>
              <p className="font-mono-num font-bold text-[#111318] dark:text-white">
                {formatBytes(updateInfo?.apkSizeBytes)}
              </p>
            </div>
          </div>

          <div className="space-y-1 text-[11px] text-[#5A6270] dark:text-[#949BA6] pt-1 border-t border-[#E2E5EA] dark:border-[#262C36]">
            <p className="flex items-center justify-between gap-2">
              <span>Package ID (Data-Safe Upgrade)</span>
              <span className="font-mono text-[#111318] dark:text-white font-semibold">{ANDROID_APP_ID}</span>
            </p>
            {updateInfo?.commitSha && (
              <p className="flex items-center justify-between gap-2">
                <span>Build Commit</span>
                <span className="font-mono text-[#111318] dark:text-white">{updateInfo.commitSha}</span>
              </p>
            )}
            {updateInfo?.apkSha256 && (
              <p className="flex items-center justify-between gap-2">
                <span>SHA-256 Checksum</span>
                <span className="font-mono text-[10px] text-[#111318] dark:text-white truncate max-w-[200px]" title={updateInfo.apkSha256}>
                  {updateInfo.apkSha256.slice(0, 16)}…{updateInfo.apkSha256.slice(-8)}
                </span>
              </p>
            )}
          </div>
        </div>

        {/* Update Status Banner */}
        {updateInfo?.updateAvailable ? (
          <div className="rounded-xl bg-orange-500/12 border border-orange-500/35 p-3 text-orange-800 dark:text-orange-200 flex items-start gap-2">
            <Smartphone className="w-4 h-4 shrink-0 mt-0.5 text-orange-600 dark:text-orange-400" />
            <div>
              <p className="font-bold">Update Available: v{updateInfo.latestVersion}</p>
              <p className="text-[11px] mt-0.5">
                Installing this verified update keeps your account, workouts, routines, and settings completely intact.
              </p>
            </div>
          </div>
        ) : updateInfo && !updateInfo.error ? (
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
            <span className="font-semibold">
              You are on the latest version metadata (v{APP_VERSION}). You can re-download the verified APK anytime below.
            </span>
          </div>
        ) : updateInfo?.error ? (
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-amber-800 dark:text-amber-200">
            {updateInfo.error}
          </div>
        ) : null}

        {/* Download & Verification Progress */}
        {progress.stage !== 'idle' && (
          <div
            className={`rounded-xl border p-3 space-y-2 ${
              progress.stage === 'failed'
                ? 'bg-red-500/10 border-red-500/35 text-red-700 dark:text-red-300'
                : progress.stage === 'ready_to_install'
                ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-800 dark:text-emerald-200'
                : 'bg-[#F5F6F8] dark:bg-[#171B22] border-[#E2E5EA] dark:border-[#262C36] text-[#111318] dark:text-white'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
              <span className="flex items-center gap-1.5">
                {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin text-orange-500" />}
                {progress.stage === 'ready_to_install' && <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />}
                {progress.stage === 'failed' && <AlertTriangle className="w-3.5 h-3.5 text-red-500" />}
                {progress.stage === 'checking' && 'Checking Release…'}
                {progress.stage === 'downloading' && 'Downloading Verified APK…'}
                {progress.stage === 'verifying' && 'Verifying SHA-256 & Package…'}
                {progress.stage === 'ready_to_install' && 'Verified & Ready to Install'}
                {progress.stage === 'failed' && 'Verification / Download Blocked'}
              </span>
              {progress.percent > 0 && <span className="font-mono-num">{progress.percent}%</span>}
            </div>
            {(isBusy || progress.stage === 'ready_to_install') && (
              <div className="h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    progress.stage === 'ready_to_install' ? 'bg-emerald-500' : 'bg-orange-600'
                  }`}
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
            )}
            <p className="text-[11px] leading-relaxed">{progress.message}</p>
            {progress.computedSha256 && (
              <p className="text-[10px] font-mono opacity-85 break-all">
                Verified SHA-256: {progress.computedSha256}
              </p>
            )}
          </div>
        )}

        {/* Primary Action Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            onClick={() => void handleUpdateNow()}
            disabled={isBusy || !apkVerified}
            className="min-h-[46px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition-colors"
          >
            {isBusy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            {updateInfo?.updateAvailable ? 'Update Now (Verified APK)' : 'Download Latest Verified APK'}
          </button>

          <button
            onClick={() => void checkForUpdatesNow()}
            disabled={isCheckingUpdate || isBusy}
            className="min-h-[46px] px-4 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-bold flex items-center justify-center gap-2 hover:bg-slate-100 dark:hover:bg-[#1C2027] disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isCheckingUpdate ? 'animate-spin' : ''}`} />
            {isCheckingUpdate ? 'Checking…' : 'Check for Updates'}
          </button>
        </div>

        {/* Canonical GitHub Release Reference */}
        <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3 text-[11px] space-y-1.5">
          <p className="font-semibold text-[#111318] dark:text-white">
            Canonical Official Download Source
          </p>
          <p className="font-mono text-[10px] break-all text-[#5A6270] dark:text-[#949BA6]">
            {canonicalUrl}
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <a
              href={releasePageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-orange-600 dark:text-orange-400 font-semibold inline-flex items-center gap-1 hover:underline"
            >
              View Official GitHub Release <ExternalLink className="w-3 h-3" />
            </a>
            {!apkVerified && (
              <span className="text-[10px] text-amber-700 dark:text-amber-300 font-medium">
                Published automatically once GitHub Actions passes verification
              </span>
            )}
          </div>
        </div>

        {/* Release Notes */}
        <div className="space-y-1.5">
          <h4 className="text-xs font-bold text-[#111318] dark:text-white">What’s New</h4>
          <ul className="list-disc pl-4 space-y-1 text-[11px] text-[#5A6270] dark:text-[#C5CBD6] leading-relaxed">
            {displayNotes.map((note, idx) => (
              <li key={idx}>{note}</li>
            ))}
          </ul>
        </div>

        {/* Data Safety Notice */}
        <div className="rounded-xl bg-emerald-500/8 border border-emerald-500/25 p-3 text-[11px] text-[#111318] dark:text-emerald-200 flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-500 mt-0.5" />
          <span>
            <strong>Data Safety Guarantee:</strong> Updating installs directly over the existing{' '}
            <span className="font-mono">{ANDROID_APP_ID}</span> app using Android’s package installer. Do{' '}
            <strong>not</strong> uninstall first — your account, workouts, nutrition logs, routines, and settings are preserved.
            Failed or unverified builds are never published or installed.
          </span>
        </div>
      </div>
    </ModalSheet>
  );
}
