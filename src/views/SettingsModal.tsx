import { useState } from 'react';
import { Download, RotateCcw, ShieldCheck, Upload } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { downloadBackupFile, estimateStorageBytes, parseImportJSON } from '../storage/database';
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
  } = useApp();

  const [confirmClear, setConfirmClear] = useState(false);

  const storageKb = (estimateStorageBytes(db) / 1024).toFixed(1);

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
