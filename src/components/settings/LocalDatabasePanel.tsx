import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  Lock,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  AutoBackupRecord,
  CANONICAL_TABLE_NAMES,
  LocalDbIntegrityReport,
  LocalDbStats,
} from '../../types/localDb';
import {
  getLocalDbStats,
  listAutoBackups,
  maybeCreateAutoBackup,
  restoreFromAutoBackup,
  runDatabaseIntegrityCheck,
} from '../../storage/localDb';
import {
  downloadEncryptedBackup,
  downloadFullJsonBackup,
  isEncryptedBackupText,
  restoreBackupFromText,
} from '../../storage/encryptedBackup';

export function LocalDatabasePanel() {
  const { db, replaceDatabase, markBackupCompleted, toast } = useApp();
  const [stats, setStats] = useState<LocalDbStats | null>(null);
  const [autoBackups, setAutoBackups] = useState<Omit<AutoBackupRecord, 'payload_json'>[]>([]);
  const [integrity, setIntegrity] = useState<LocalDbIntegrityReport | null>(null);
  const [passphrase, setPassphrase] = useState('');
  const [pendingEncryptedText, setPendingEncryptedText] = useState<string | null>(null);
  const [decryptPass, setDecryptPass] = useState('');
  const [showTables, setShowTables] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  const refresh = async () => {
    const [st, backups] = await Promise.all([getLocalDbStats(), listAutoBackups()]);
    setStats(st);
    setAutoBackups(backups);
  };

  useEffect(() => {
    void refresh();
  }, [db.workoutSessions.length, db.foodLogs.length, db.weightRecords.length]);

  const handleIntegrityCheck = async () => {
    setIsBusy(true);
    try {
      const report = await runDatabaseIntegrityCheck();
      setIntegrity(report);
      await refresh();
      toast(
        report.ok
          ? `Integrity check passed (${report.total_records} local records)`
          : `Integrity check found ${report.issues.length} issue(s)`,
        report.ok ? 'success' : 'warning'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleEncryptedExport = async () => {
    setIsBusy(true);
    try {
      const res = await downloadEncryptedBackup(db, passphrase);
      if (res.ok) {
        setPassphrase('');
        markBackupCompleted();
        toast('Encrypted backup exported (.bgbackup)', 'success');
      } else {
        toast(res.error || 'Could not export encrypted backup.', 'warning');
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      if (isEncryptedBackupText(reader.result)) {
        setPendingEncryptedText(reader.result);
        setDecryptPass('');
        toast('Encrypted backup detected — enter your passphrase below to restore.', 'neutral');
        return;
      }
      const res = await restoreBackupFromText(reader.result);
      if (!res.ok || !res.dbState) {
        toast(res.error || 'Invalid backup file.', 'warning');
        return;
      }
      replaceDatabase(res.dbState);
      await refresh();
      toast(
        `Restored locally${res.checksumVerified ? ' (SHA-256 verified)' : ''}`,
        'success'
      );
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDecryptAndRestore = async () => {
    if (!pendingEncryptedText) return;
    const res = await restoreBackupFromText(pendingEncryptedText, decryptPass);
    if (!res.ok || !res.dbState) {
      toast(res.error || 'Wrong passphrase or invalid file.', 'warning');
      return;
    }
    setPendingEncryptedText(null);
    setDecryptPass('');
    replaceDatabase(res.dbState);
    await refresh();
    toast('Encrypted backup decrypted & restored safely!', 'success');
  };

  return (
    <section className="space-y-3 pt-4 border-t border-[#E2E5EA] dark:border-[#262C36]">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-bold text-[#5A6270] dark:text-[#949BA6] flex items-center gap-1.5">
          <Database className="w-3.5 h-3.5 text-orange-500" /> Local-First Device Database (13 Tables)
        </h4>
        <span className="font-mono-num text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
          Schema v{stats?.schema_version || 2}
        </span>
      </div>

      <div className="rounded-xl bg-emerald-500/8 border border-emerald-500/25 p-3 text-[11px] text-[#111318] dark:text-emerald-200 flex items-start gap-2">
        <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-500 mt-0.5" />
        <span>
          Primary database lives privately on your device (<strong>IndexedDB / Dexie.js</strong> on Web; matching{' '}
          <strong>Room / SQLite</strong> schema on Android APK). Works offline with zero Firebase, Supabase, or cloud subscription required. No API keys are stored locally.
        </span>
      </div>

      <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3 text-[11px] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-[#111318] dark:text-white">
            {stats?.total_records ?? '—'} relational records · {stats?.auto_backup_count ?? 0} auto-backups
          </span>
          <button
            onClick={() => setShowTables((v) => !v)}
            className="text-orange-600 dark:text-orange-400 font-semibold hover:underline"
          >
            {showTables ? 'Hide Tables' : 'View 13 Tables'}
          </button>
        </div>

        {showTables && stats && (
          <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-[#E2E5EA] dark:border-[#262C36]">
            {CANONICAL_TABLE_NAMES.map((tbl) => (
              <div key={tbl} className="flex items-center justify-between text-[10px] px-2 py-1 rounded bg-white dark:bg-[#13161B]">
                <span className="font-mono text-[#5A6270] dark:text-[#949BA6] truncate">{tbl}</span>
                <span className="font-mono-num font-bold text-[#111318] dark:text-white">
                  {stats.table_counts[tbl]}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            onClick={() => void handleIntegrityCheck()}
            disabled={isBusy}
            className="min-h-[34px] px-3 rounded-lg border border-[#E2E5EA] dark:border-[#262C36] bg-white dark:bg-[#13161B] text-[11px] font-semibold flex items-center gap-1.5 disabled:opacity-60"
          >
            <RefreshCw className={`w-3 h-3 ${isBusy ? 'animate-spin' : ''}`} />
            Check Integrity
          </button>
          <button
            onClick={() =>
              void maybeCreateAutoBackup('manual_snapshot', true).then((r) => {
                if (r) {
                  void refresh();
                  toast('Local snapshot created', 'success');
                }
              })
            }
            className="min-h-[34px] px-3 rounded-lg border border-[#E2E5EA] dark:border-[#262C36] bg-white dark:bg-[#13161B] text-[11px] font-semibold"
          >
            Save Auto-Snapshot
          </button>
        </div>

        {integrity && (
          <div
            className={`p-2 rounded-lg text-[10px] flex items-center gap-2 ${
              integrity.ok
                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>
              {integrity.ok
                ? `All checks passed · ${integrity.duplicate_count} duplicates · ${integrity.orphan_fk_count} FK issues`
                : `${integrity.issues[0]?.message || 'Issues detected'}`}
            </span>
          </div>
        )}
      </div>

      {/* JSON & Encrypted Backups */}
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() =>
            void downloadFullJsonBackup(db).then(() => {
              markBackupCompleted();
              toast('Full 13-table JSON backup exported', 'success');
            })
          }
          className="min-h-[40px] px-3 rounded-xl bg-[#111318] dark:bg-white text-white dark:text-[#0B0D10] text-xs font-semibold flex items-center justify-center gap-1.5"
        >
          <Download className="w-3.5 h-3.5" /> Export Full JSON
        </button>
        <label className="min-h-[40px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-slate-100 dark:hover:bg-[#1C2027]">
          <Upload className="w-3.5 h-3.5" /> Restore Backup
          <input
            type="file"
            accept="application/json,.bgbackup,.json"
            onChange={handleImportFile}
            className="hidden"
          />
        </label>
      </div>

      <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3 space-y-2">
        <p className="text-[11px] font-bold flex items-center gap-1.5 text-[#111318] dark:text-white">
          <Lock className="w-3.5 h-3.5 text-orange-500" /> Encrypted Backup (AES-256-GCM)
        </p>
        <div className="flex gap-2">
          <input
            type="password"
            value={passphrase}
            onChange={(e) => setPassphrase(e.target.value)}
            placeholder="Passphrase (min 8 chars)"
            className="flex-1 min-h-[36px] px-2.5 rounded-lg bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] text-xs"
          />
          <button
            onClick={() => void handleEncryptedExport()}
            disabled={isBusy || passphrase.trim().length < 8}
            className="min-h-[36px] px-3 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-bold disabled:opacity-50 whitespace-nowrap"
          >
            Export Encrypted
          </button>
        </div>
        <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">
          Passphrase is never saved. Use this encrypted file to safely transfer your Muscle Mania database to a new phone.
        </p>
      </div>

      {pendingEncryptedText && (
        <div className="rounded-xl border border-orange-500/40 bg-orange-500/10 p-3 space-y-2">
          <p className="text-xs font-bold text-orange-700 dark:text-orange-300">
            Enter Passphrase to Decrypt Backup
          </p>
          <div className="flex gap-2">
            <input
              type="password"
              value={decryptPass}
              onChange={(e) => setDecryptPass(e.target.value)}
              placeholder="Backup passphrase"
              className="flex-1 min-h-[36px] px-2.5 rounded-lg bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] text-xs"
            />
            <button
              onClick={() => void handleDecryptAndRestore()}
              className="min-h-[36px] px-3 rounded-lg bg-orange-600 text-white text-xs font-bold"
            >
              Unlock
            </button>
            <button
              onClick={() => setPendingEncryptedText(null)}
              className="min-h-[36px] px-2.5 rounded-lg border border-[#E2E5EA] dark:border-[#262C36] text-xs"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {autoBackups.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[10px] font-bold text-[#5A6270] dark:text-[#949BA6]">
            Automatic Local Snapshots ({autoBackups.length}/5)
          </p>
          <div className="space-y-1 max-h-28 overflow-y-auto">
            {autoBackups.slice(0, 3).map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-[#E2E5EA] dark:border-[#262C36] text-[10px]"
              >
                <span className="truncate text-[#5A6270] dark:text-[#949BA6]">
                  {new Date(b.created_at).toLocaleString()} · {b.record_count} rows · {(b.size_bytes / 1024).toFixed(0)} KB
                </span>
                <button
                  onClick={() =>
                    void restoreFromAutoBackup(b.id).then((ok) =>
                      toast(ok ? 'Restored relational tables from snapshot!' : 'Snapshot integrity check failed.', ok ? 'success' : 'warning')
                    )
                  }
                  className="font-bold text-orange-600 dark:text-orange-400 shrink-0 hover:underline"
                >
                  Restore
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
