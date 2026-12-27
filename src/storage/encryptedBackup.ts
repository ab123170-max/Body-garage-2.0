import { DatabaseState } from '../types/fitness';
import { LOCAL_DB_SCHEMA_VERSION, LocalDbExportTables } from '../types/localDb';
import { exportAllTables, importAllTables, sha256Hex } from './localDb';
import { parseImportJSON } from './database';
import { todayISO } from '../engines/science';

const BACKUP_FORMAT = 'body_garage_local_backup';
const ENCRYPTED_FORMAT = 'body_garage_encrypted_backup';
const PBKDF2_ITERATIONS = 210_000;
const FORBIDDEN_SECRET_KEYS = new Set([
  'apiKey',
  'api_key',
  'geminiApiKey',
  'gemini_api_key',
  'GEMINI_API_KEY',
  'accessToken',
  'access_token',
  'refreshToken',
  'secret',
  'password',
]);

export interface FullLocalBackupEnvelope {
  format: typeof BACKUP_FORMAT;
  app: 'Muscle Mania' | 'Body Garage';
  appId: 'com.bodygarage.app';
  exportedAt: string;
  schemaVersion: number;
  checksumSha256: string;
  tables: LocalDbExportTables;
  data: DatabaseState;
}

export interface EncryptedBackupEnvelope {
  format: typeof ENCRYPTED_FORMAT;
  version: 1;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  cipher: 'AES-256-GCM';
  saltB64: string;
  ivB64: string;
  ciphertextB64: string;
  plaintextSha256: string;
  exportedAt: string;
  schemaVersion: number;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

/** Recursively strips any credential-like field so secrets are never written into backups. */
function stripSecretFields<T>(value: T): T {
  if (!value || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((item) => stripSecretFields(item)) as unknown as T;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (FORBIDDEN_SECRET_KEYS.has(k)) continue;
    out[k] = stripSecretFields(v);
  }
  return out as T;
}

async function deriveAesKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

function triggerFileDownload(content: string, filename: string, mime = 'application/json') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function buildFullBackupEnvelope(dbState: DatabaseState): Promise<FullLocalBackupEnvelope> {
  const rawTables = await exportAllTables();
  const safeTables = stripSecretFields(rawTables);
  const safeState = stripSecretFields(dbState);
  const checksumSha256 = await sha256Hex(JSON.stringify({ tables: safeTables, data: safeState }));

  return {
    format: BACKUP_FORMAT,
    app: 'Muscle Mania',
    appId: 'com.bodygarage.app',
    exportedAt: new Date().toISOString(),
    schemaVersion: LOCAL_DB_SCHEMA_VERSION,
    checksumSha256,
    tables: safeTables,
    data: safeState,
  };
}

export async function downloadFullJsonBackup(dbState: DatabaseState): Promise<void> {
  const envelope = await buildFullBackupEnvelope(dbState);
  triggerFileDownload(
    JSON.stringify(envelope, null, 2),
    `body-garage-local-backup-${todayISO()}.json`,
    'application/json'
  );
}

export async function downloadEncryptedBackup(
  dbState: DatabaseState,
  passphrase: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanPass = passphrase.trim();
  if (cleanPass.length < 8) {
    return { ok: false, error: 'Please enter a passphrase of at least 8 characters.' };
  }
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    return { ok: false, error: 'Browser encryption API is unavailable in this environment.' };
  }
  try {
    const envelope = await buildFullBackupEnvelope(dbState);
    const plaintext = JSON.stringify(envelope);
    const plaintextSha256 = await sha256Hex(plaintext);
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(cleanPass, salt);
    const encrypted = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv) },
      key,
      new TextEncoder().encode(plaintext)
    );

    const fileEnvelope: EncryptedBackupEnvelope = {
      format: ENCRYPTED_FORMAT,
      version: 1,
      kdf: 'PBKDF2-SHA256',
      iterations: PBKDF2_ITERATIONS,
      cipher: 'AES-256-GCM',
      saltB64: bytesToBase64(salt),
      ivB64: bytesToBase64(iv),
      ciphertextB64: bytesToBase64(new Uint8Array(encrypted)),
      plaintextSha256,
      exportedAt: envelope.exportedAt,
      schemaVersion: LOCAL_DB_SCHEMA_VERSION,
    };

    triggerFileDownload(
      JSON.stringify(fileEnvelope, null, 2),
      `body-garage-encrypted-${todayISO()}.bgbackup`,
      'application/octet-stream'
    );
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not encrypt backup file. Please try again.' };
  }
}

export function isEncryptedBackupText(rawText: string): boolean {
  try {
    const parsed = JSON.parse(rawText) as { format?: string };
    return parsed?.format === ENCRYPTED_FORMAT;
  } catch {
    return false;
  }
}

export async function restoreBackupFromText(
  rawText: string,
  passphrase?: string
): Promise<{
  ok: boolean;
  dbState?: DatabaseState;
  tablesRestored?: number;
  checksumVerified?: boolean;
  error?: string;
}> {
  try {
    const outer = JSON.parse(rawText) as Record<string, unknown>;
    let innerJson = rawText;

    if (outer?.format === ENCRYPTED_FORMAT) {
      if (!passphrase || passphrase.trim().length === 0) {
        return { ok: false, error: 'This backup is encrypted. Enter your backup passphrase to restore.' };
      }
      if (typeof crypto === 'undefined' || !crypto.subtle) {
        return { ok: false, error: 'Browser decryption API is unavailable in this environment.' };
      }
      const enc = outer as unknown as EncryptedBackupEnvelope;
      try {
        const salt = base64ToBytes(enc.saltB64);
        const iv = base64ToBytes(enc.ivB64);
        const ciphertext = base64ToBytes(enc.ciphertextB64);
        const key = await deriveAesKey(passphrase.trim(), salt);
        const decrypted = await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: toArrayBuffer(iv) },
          key,
          toArrayBuffer(ciphertext)
        );
        innerJson = new TextDecoder().decode(decrypted);
      } catch {
        return { ok: false, error: 'Wrong passphrase or corrupted encrypted backup file.' };
      }

      if (enc.plaintextSha256) {
        const digest = await sha256Hex(innerJson);
        if (digest !== enc.plaintextSha256) {
          return { ok: false, error: 'Backup integrity verification failed (checksum mismatch).' };
        }
      }
    }

    const parsed = JSON.parse(innerJson) as Partial<FullLocalBackupEnvelope>;
    let checksumVerified = false;
    if (parsed.format === BACKUP_FORMAT && parsed.tables && parsed.data) {
      if (parsed.checksumSha256) {
        const expected = await sha256Hex(JSON.stringify({ tables: parsed.tables, data: parsed.data }));
        if (expected !== parsed.checksumSha256) {
          return { ok: false, error: 'Backup file failed integrity check (checksum mismatch).' };
        }
        checksumVerified = true;
      }
      const nextState = parseImportJSON(JSON.stringify(stripSecretFields(parsed.data)));
      if (!nextState) {
        return { ok: false, error: 'Backup state data is invalid or incomplete.' };
      }
      const importedOk = await importAllTables(stripSecretFields(parsed.tables));
      if (!importedOk) {
        return { ok: false, error: 'Could not import tables into the local database.' };
      }
      const count = Object.values(parsed.tables).reduce(
        (sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0),
        0
      );
      return { ok: true, dbState: nextState, tablesRestored: count, checksumVerified };
    }

    // Backwards-compatible import for older Body Garage / MuscleMania JSON backups
    const legacyState = parseImportJSON(innerJson);
    if (!legacyState) {
      return { ok: false, error: 'Invalid Muscle Mania backup file format.' };
    }
    return { ok: true, dbState: legacyState, tablesRestored: 0, checksumVerified: false };
  } catch {
    return { ok: false, error: 'Could not read backup file. Make sure it is valid JSON or .bgbackup.' };
  }
}
