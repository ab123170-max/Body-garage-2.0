import { useEffect, useState } from 'react';
import {
  Cloud,
  CloudOff,
  Database,
  Download,
  ExternalLink,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { EXERCISES } from '../data/exercises';
import { extractYouTubeIdFromInput } from '../engines/videoSearch';
import { downloadBackupFile, estimateStorageBytes, parseImportJSON } from '../storage/database';
import { getStorageEstimateInfo, StorageEstimateInfo } from '../storage/indexedDb';
import {
  ANDROID_VERSION_CODE,
  APP_RELEASE_NOTES,
  APP_VERSION,
  detectRuntimePlatform,
} from '../config/appVersion';
import { getSyncStatusLabel } from '../engines/syncEngine';
import { ModalSheet } from '../components/ui/Primitives';

export function SettingsModal() {
  const {
    db,
    showSettings,
    setShowSettings,
    setShowOnboarding,
    updateSettings,
    replaceDatabase,
    markBackupCompleted,
    resetAllData,
    toast,
    syncMeta,
    isSyncing,
    triggerManualSync,
    updateInfo,
    isCheckingUpdate,
    checkForUpdatesNow,
    saveVideoOverride,
    removeVideoOverride,
    setSopBeginnerMode,
  } = useApp();

  const [confirmClear, setConfirmClear] = useState(false);
  const [storageInfo, setStorageInfo] = useState<StorageEstimateInfo | null>(null);
  const [selectedVideoExId, setSelectedVideoExId] = useState(EXERCISES[0]?.id || '');
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [videoTitleInput, setVideoTitleInput] = useState('');
  const [videoVariationInput, setVideoVariationInput] = useState<'all' | 'beginner' | 'advanced' | 'warmup' | 'cooldown'>('all');
  const platform = detectRuntimePlatform();
  const syncLabel = getSyncStatusLabel(syncMeta.status);
  const videoOverrideList = Object.values(db.videoOverrides || {});

  const handleSaveVideoMapping = () => {
    const ex = EXERCISES.find((e) => e.id === selectedVideoExId);
    if (!ex) return;
    const ytId = extractYouTubeIdFromInput(videoUrlInput);
    if (!ytId) {
      toast('Please enter a valid YouTube URL or 11-character video ID.', 'warning');
      return;
    }
    saveVideoOverride({
      exerciseKey: ex.id,
      exerciseName: ex.name,
      youtubeId: ytId,
      title: videoTitleInput.trim() || `${ex.name} Verified Demonstration`,
      channelTitle: 'Admin Verified Mapping',
      variation: videoVariationInput,
    });
    setVideoUrlInput('');
    setVideoTitleInput('');
  };

  const storageKb = (estimateStorageBytes(db) / 1024).toFixed(1);

  useEffect(() => {
    if (!showSettings) return;
    let active = true;
    void getStorageEstimateInfo().then((info) => {
      if (active) setStorageInfo(info);
    });
    return () => {
      active = false;
    };
  }, [showSettings, db.progressPhotos.length, db.workoutSessions.length]);

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const parsed = parseImportJSON(reader.result);
      if (!parsed) {
        toast('Invalid backup JSON file.', 'warning');
        return;
      }
      replaceDatabase(parsed);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <ModalSheet
      open={showSettings}
      onClose={() => {
        setConfirmClear(false);
        setShowSettings(false);
      }}
      title="Settings & Data Management"
      subtitle="Offline-first preferences, audio feedback, and local backups"
      maxWidth="max-w-lg"
    >
      <div className="space-y-6 text-sm">
        {/* Appearance & Units */}
        <section className="space-y-3">
          <h4 className="text-xs font-bold text-[#5A6270] dark:text-[#949BA6]">Preferences</h4>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs space-y-1">
              <span className="font-semibold">Theme</span>
              <select
                value={db.settings.theme}
                onChange={(e) => updateSettings({ theme: e.target.value as 'dark' | 'light' })}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36]"
              >
                <option value="dark">Premium Dark</option>
                <option value="light">Clean Light</option>
              </select>
            </label>
            <label className="text-xs space-y-1">
              <span className="font-semibold">Measurement Units</span>
              <select
                value={db.settings.units}
                onChange={(e) => updateSettings({ units: e.target.value as 'metric' | 'imperial' })}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36]"
              >
                <option value="metric">Metric (kg / cm / km)</option>
                <option value="imperial">Imperial (lb / in / mi)</option>
              </select>
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs space-y-1">
              <span className="font-semibold">Default Rest Timer (s)</span>
              <input
                type="number"
                step="15"
                min={15}
                max={300}
                value={db.settings.defaultRestSec}
                onChange={(e) => updateSettings({ defaultRestSec: Number(e.target.value) || 90 })}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num"
              />
            </label>
            <label className="text-xs space-y-1">
              <span className="font-semibold">Daily Step Goal</span>
              <input
                type="number"
                step="500"
                min={2000}
                max={30000}
                value={db.settings.stepTargetDaily}
                onChange={(e) => updateSettings({ stepTargetDaily: Number(e.target.value) || 10000 })}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num"
              />
            </label>
          </div>
        </section>

        {/* Sound & Interaction */}
        <section className="space-y-2.5 pt-4 border-t border-[#E2E5EA] dark:border-[#262C36]">
          <h4 className="text-xs font-bold text-[#5A6270] dark:text-[#949BA6]">Sound & Interaction</h4>
          {[
            { key: 'soundEnabled' as const, label: 'Sound Effects', desc: 'Workout start, set complete, rest timer chimes' },
            { key: 'vibrationEnabled' as const, label: 'Vibration Haptics', desc: 'Tactile pulse on supported mobile devices' },
            { key: 'voiceEnabled' as const, label: 'Voice Guidance', desc: 'Spoken rest timer & workout cues' },
          ].map((item) => (
            <label key={item.key} className="flex items-center justify-between gap-3 py-1.5 cursor-pointer">
              <div>
                <p className="text-xs font-semibold">{item.label}</p>
                <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">{item.desc}</p>
              </div>
              <input
                type="checkbox"
                checked={db.settings[item.key]}
                onChange={(e) => updateSettings({ [item.key]: e.target.checked })}
                className="w-4 h-4 accent-orange-600"
              />
            </label>
          ))}
          <label className="flex items-center justify-between gap-3 py-1.5 cursor-pointer border-t border-[#E2E5EA]/70 dark:border-[#262C36]/70 mt-1 pt-2.5">
            <div>
              <p className="text-xs font-semibold">Beginner Coaching Mode</p>
              <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                One-step-at-a-time cues, breathing reminders, conservative weights &amp; extra calm rest (+30s, min 90s)
              </p>
            </div>
            <input
              type="checkbox"
              checked={db.sopProgress.beginnerMode}
              onChange={(e) => setSopBeginnerMode(e.target.checked)}
              className="w-4 h-4 accent-emerald-600"
            />
          </label>
        </section>

        {/* Profile */}
        <section className="pt-4 border-t border-[#E2E5EA] dark:border-[#262C36]">
          <button
            onClick={() => {
              setShowSettings(false);
              setShowOnboarding(true);
            }}
            className="w-full min-h-[42px] rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold hover:bg-slate-100 dark:hover:bg-[#1C2027]"
          >
            Edit Fitness Profile & Goals
          </button>
        </section>

        {/* Backup, Export, Restore & Privacy */}
        <section className="space-y-3 pt-4 border-t border-[#E2E5EA] dark:border-[#262C36]">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-[#5A6270] dark:text-[#949BA6]">Offline Storage & Backups</h4>
            <span className="font-mono-num text-[11px] text-[#5A6270]">{storageKb} KB used</span>
          </div>

          <div className="rounded-xl bg-emerald-500/8 border border-emerald-500/25 p-3 text-[11px] text-[#111318] dark:text-emerald-200 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-500 mt-0.5" />
            <span>
              Your profile, workouts, nutrition logs, and progress photos stay stored locally on this device. No account or external upload is required.
            </span>
          </div>

          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3 text-[11px] space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold flex items-center gap-1.5 text-[#111318] dark:text-white">
                <Database className="w-3.5 h-3.5 text-orange-500" /> IndexedDB Local Mirror
              </span>
              <span className="font-mono-num text-[#5A6270] dark:text-[#949BA6]">
                {storageInfo
                  ? !storageInfo.indexedDbSupported
                    ? 'Unsupported in browser'
                    : storageInfo.indexedDbSynced
                    ? 'Synced'
                    : 'Pending first sync'
                  : 'Checking…'}
              </span>
            </div>
            {storageInfo && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[#5A6270] dark:text-[#949BA6]">
                <span>{storageInfo.photoCountStored} progress photo{storageInfo.photoCountStored === 1 ? '' : 's'} mirrored</span>
                {storageInfo.usageBytes !== null && storageInfo.quotaBytes !== null && (
                  <span className="font-mono-num">
                    {(storageInfo.usageBytes / (1024 * 1024)).toFixed(2)} MB / {(storageInfo.quotaBytes / (1024 * 1024)).toFixed(0)} MB browser quota
                  </span>
                )}
              </div>
            )}
            {storageInfo?.lastSyncedAt && (
              <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">
                Last IndexedDB snapshot: {new Date(storageInfo.lastSyncedAt).toLocaleString()}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={() => {
                downloadBackupFile(db);
                markBackupCompleted();
              }}
              className="min-h-[42px] px-3 rounded-xl bg-[#111318] dark:bg-white text-white dark:text-[#0B0D10] text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Download className="w-4 h-4" /> Export Backup
            </button>
            <label className="min-h-[42px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-slate-100 dark:hover:bg-[#1C2027]">
              <Upload className="w-4 h-4" /> Import JSON
              <input type="file" accept="application/json" onChange={handleImportFile} className="hidden" />
            </label>
          </div>
          {db.lastBackupAt && (
            <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
              Last exported: {new Date(db.lastBackupAt).toLocaleString()}
            </p>
          )}
        </section>

        {/* Version, Sync & APK Updates */}
        <section className="space-y-3 pt-4 border-t border-[#E2E5EA] dark:border-[#262C36]">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold text-[#5A6270] dark:text-[#949BA6] flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5" /> Version, Sync & APK Updates
            </h4>
            <span className="font-mono-num text-[11px] font-semibold text-[#111318] dark:text-white">
              v{APP_VERSION} ({ANDROID_VERSION_CODE})
            </span>
          </div>

          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3 text-[11px] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#5A6270] dark:text-[#949BA6]">Platform</span>
              <span className="font-semibold text-[#111318] dark:text-white">
                {platform === 'android_apk' ? 'Android APK (Capacitor)' : 'Web App'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#5A6270] dark:text-[#949BA6] flex items-center gap-1">
                {syncMeta.isOnline ? (
                  <Cloud className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <CloudOff className="w-3.5 h-3.5 text-amber-500" />
                )}
                Sync Status
              </span>
              <span
                className={`font-semibold ${
                  syncMeta.status === 'online_synced'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : syncMeta.status === 'failed'
                    ? 'text-red-600 dark:text-red-400'
                    : syncMeta.status === 'offline' || syncMeta.status === 'pending'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-[#5A6270] dark:text-[#949BA6]'
                }`}
              >
                {syncLabel}
              </span>
            </div>
            {syncMeta.cloudConfigured && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#5A6270] dark:text-[#949BA6]">Pending Changes</span>
                <span className="font-mono-num font-semibold">{syncMeta.pendingCount}</span>
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#5A6270] dark:text-[#949BA6]">Last Successful Sync</span>
              <span className="font-mono-num text-[#111318] dark:text-white">
                {syncMeta.lastSyncedAt ? new Date(syncMeta.lastSyncedAt).toLocaleString() : 'Never'}
              </span>
            </div>
            {updateInfo && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#5A6270] dark:text-[#949BA6]">Latest Published Version</span>
                <span className="font-mono-num font-semibold text-[#111318] dark:text-white">
                  {updateInfo.latestVersion
                    ? `v${updateInfo.latestVersion}${
                        updateInfo.latestVersionCode ? ` (${updateInfo.latestVersionCode})` : ''
                      }`
                    : 'Unavailable'}
                </span>
              </div>
            )}
            {syncMeta.lastError && (
              <p className="text-[11px] text-red-600 dark:text-red-400 pt-1">{syncMeta.lastError}</p>
            )}
            {updateInfo?.error && (
              <p className="text-[11px] text-amber-600 dark:text-amber-400 pt-1">{updateInfo.error}</p>
            )}
            {!syncMeta.cloudConfigured && (
              <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] pt-1 leading-relaxed">
                Running in Local-Only Mode. To enable cross-device sync between Web and Android APK, configure
                <span className="font-mono"> VITE_SUPABASE_URL </span> +
                <span className="font-mono"> VITE_SUPABASE_ANON_KEY </span> (with the included
                <span className="font-mono"> supabase/migrations/001_body_garage_sync.sql </span>
                RLS schema) or <span className="font-mono"> VITE_SYNC_API_URL</span>.
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={() => void checkForUpdatesNow()}
              disabled={isCheckingUpdate}
              className="min-h-[42px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-slate-100 dark:hover:bg-[#1C2027] disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isCheckingUpdate ? 'animate-spin' : ''}`} />
              {isCheckingUpdate ? 'Checking…' : 'Check for Updates'}
            </button>
            <button
              onClick={() => void triggerManualSync()}
              disabled={isSyncing || !syncMeta.isOnline}
              className="min-h-[42px] px-3 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Cloud className={`w-3.5 h-3.5 ${isSyncing ? 'animate-pulse' : ''}`} />
              {isSyncing ? 'Syncing…' : syncMeta.lastError ? 'Retry Sync' : 'Sync Now'}
            </button>
          </div>

          {updateInfo?.updateAvailable && (
            <div className="rounded-xl bg-orange-500/10 border border-orange-500/35 p-3 text-[11px] space-y-2">
              <p className="font-semibold text-orange-700 dark:text-orange-300">
                New release v{updateInfo.latestVersion} is available.
                {!updateInfo.schemaCompatible && ' Please update before syncing newer data.'}
              </p>
              {updateInfo.releaseNotes.length > 0 && (
                <ul className="list-disc pl-4 space-y-0.5 text-[#111318] dark:text-[#E2E5EA]">
                  {updateInfo.releaseNotes.map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                </ul>
              )}
              {updateInfo.apkDownloadUrl ? (
                <a
                  href={updateInfo.apkDownloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[38px] px-3.5 rounded-lg bg-orange-600 text-white font-semibold items-center gap-1.5 hover:bg-orange-500"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Update APK (keeps local data)
                </a>
              ) : (
                <p className="text-[#5A6270] dark:text-[#949BA6]">
                  Official APK download URL is not yet set in <span className="font-mono">/version.json</span>.
                  Installing over the same app ID (<span className="font-mono">com.bodygarage.app</span>) preserves your saved data.
                </p>
              )}
            </div>
          )}

          {(!updateInfo || !updateInfo.updateAvailable) && (
            <div className="text-[11px] text-[#5A6270] dark:text-[#949BA6] space-y-1">
              <p className="font-semibold text-[#111318] dark:text-[#D1D5DB]">
                Current release highlights (v{APP_VERSION})
              </p>
              <ul className="list-disc pl-4 space-y-0.5">
                {APP_RELEASE_NOTES.map((note, idx) => (
                  <li key={idx}>{note}</li>
                ))}
              </ul>
              <p className="pt-1 text-[10px]">
                Android upgrades sharing package ID <span className="font-mono">com.bodygarage.app</span> preserve local workouts, profiles, and logs.
              </p>
            </div>
          )}
        </section>

        {/* Admin Exercise Video Mappings */}
        <section className="space-y-3 pt-4 border-t border-[#E2E5EA] dark:border-[#262C36]">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold text-[#5A6270] dark:text-[#949BA6] flex items-center gap-1.5">
              <Video className="w-3.5 h-3.5 text-orange-500" /> Exercise Video Mappings
            </h4>
            <span className="font-mono-num text-[11px] text-[#5A6270]">
              {videoOverrideList.length} custom
            </span>
          </div>
          <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
            Map verified YouTube demonstration URLs directly to exercises. Custom mappings override auto-search and sync across Web and Android APK.
          </p>
          <div className="space-y-2 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3">
            <select
              aria-label="Select exercise for video mapping"
              value={selectedVideoExId}
              onChange={(e) => setSelectedVideoExId(e.target.value)}
              className="w-full min-h-[38px] px-2.5 rounded-lg bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] text-xs"
            >
              {EXERCISES.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name} ({ex.primaryMuscle} · {ex.equipment})
                </option>
              ))}
            </select>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={videoUrlInput}
                onChange={(e) => setVideoUrlInput(e.target.value)}
                placeholder="YouTube URL or 11-char ID"
                className="min-h-[38px] px-2.5 rounded-lg bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] text-xs"
              />
              <select
                aria-label="Video variation"
                value={videoVariationInput}
                onChange={(e) => setVideoVariationInput(e.target.value as typeof videoVariationInput)}
                className="min-h-[38px] px-2.5 rounded-lg bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] text-xs"
              >
                <option value="all">Default Form Guide</option>
                <option value="beginner">Beginner Variation</option>
                <option value="advanced">Advanced Variation</option>
                <option value="warmup">Warm-up Video</option>
                <option value="cooldown">Cool-down / Stretch</option>
              </select>
            </div>
            <input
              type="text"
              value={videoTitleInput}
              onChange={(e) => setVideoTitleInput(e.target.value)}
              placeholder="Optional title label (e.g. Jeff Nippard Bench Guide)"
              className="w-full min-h-[38px] px-2.5 rounded-lg bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] text-xs"
            />
            <button
              onClick={handleSaveVideoMapping}
              className="w-full min-h-[38px] rounded-lg bg-[#111318] dark:bg-white text-white dark:text-[#0B0D10] text-xs font-bold hover:opacity-90"
            >
              Save Verified Mapping
            </button>
          </div>
          {videoOverrideList.length > 0 && (
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {videoOverrideList.map((ov) => (
                <div
                  key={ov.exerciseKey}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[#E2E5EA] dark:border-[#262C36] text-[11px]"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#111318] dark:text-white truncate">
                      {ov.exerciseName}
                    </p>
                    <p className="text-[#5A6270] dark:text-[#949BA6] truncate">
                      ID: <span className="font-mono">{ov.youtubeId}</span> · {ov.variation || 'all'}
                    </p>
                  </div>
                  <button
                    onClick={() => removeVideoOverride(ov.exerciseKey)}
                    aria-label={`Remove mapping for ${ov.exerciseName}`}
                    className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Danger Zone */}
        <section className="pt-4 border-t border-[#E2E5EA] dark:border-[#262C36]">
          {!confirmClear ? (
            <button
              onClick={() => setConfirmClear(true)}
              className="w-full min-h-[40px] rounded-xl text-xs font-semibold text-red-600 dark:text-red-400 border border-red-500/30 hover:bg-red-500/10 flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Clear All Local Data
            </button>
          ) : (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 space-y-2">
              <p className="text-xs text-red-700 dark:text-red-300 font-semibold">
                Permanently erase all workouts, logs, measurements, and photos on this device?
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => setConfirmClear(false)}
                  className="flex-1 min-h-[36px] rounded-lg border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    resetAllData();
                    setConfirmClear(false);
                    setShowSettings(false);
                  }}
                  className="flex-1 min-h-[36px] rounded-lg bg-red-600 text-white text-xs font-semibold"
                >
                  Confirm Reset
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </ModalSheet>
  );
}
