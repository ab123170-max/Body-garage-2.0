#!/usr/bin/env node
/**
 * Centralized release manifest checker & writer for Muscle Mania.
 * Ensures package.json, public/version.json, src/config/appVersion.ts,
 * and Capacitor configs always agree on version, versionCode, and preserved appId (com.bodygarage.app).
 *
 * Usage:
 *   node scripts/sync-release-manifest.mjs --check
 *   node scripts/sync-release-manifest.mjs --write-apk-meta <apkPath> <sha256> <commitSha> <signed:true|false> <outputDir>
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const EXPECTED_APP_ID = 'com.bodygarage.app';
const OFFICIAL_REPO = 'ab123170-max/Body-garage-2.0';
const OFFICIAL_APK_NAME = 'BodyGarage-latest.apk';
const OFFICIAL_DOWNLOAD_URL = `https://github.com/${OFFICIAL_REPO}/releases/latest/download/${OFFICIAL_APK_NAME}`;
const OFFICIAL_CHECKSUM_URL = `https://github.com/${OFFICIAL_REPO}/releases/latest/download/${OFFICIAL_APK_NAME}.sha256`;
const OFFICIAL_RELEASE_PAGE = `https://github.com/${OFFICIAL_REPO}/releases/latest`;

function readJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(rootDir, relPath), 'utf8'));
}

function runCheck() {
  const pkg = readJson('package.json');
  const manifest = readJson('public/version.json');
  const capJson = readJson('capacitor.config.json');
  const appVersionTs = fs.readFileSync(path.join(rootDir, 'src/config/appVersion.ts'), 'utf8');
  const capTs = fs.readFileSync(path.join(rootDir, 'capacitor.config.ts'), 'utf8');

  const errors = [];

  if (pkg.version !== manifest.version) {
    errors.push(`Version mismatch: package.json (${pkg.version}) !== public/version.json (${manifest.version})`);
  }

  const tsVersionMatch = appVersionTs.match(/export const APP_VERSION = '([^']+)'/);
  if (!tsVersionMatch || tsVersionMatch[1] !== manifest.version) {
    errors.push(`Version mismatch: src/config/appVersion.ts (${tsVersionMatch?.[1]}) !== public/version.json (${manifest.version})`);
  }

  const tsCodeMatch = appVersionTs.match(/export const ANDROID_VERSION_CODE = (\d+)/);
  if (!tsCodeMatch || Number(tsCodeMatch[1]) !== Number(manifest.androidVersionCode)) {
    errors.push(
      `androidVersionCode mismatch: src/config/appVersion.ts (${tsCodeMatch?.[1]}) !== public/version.json (${manifest.androidVersionCode})`
    );
  }

  if (capJson.appId !== EXPECTED_APP_ID) {
    errors.push(`capacitor.config.json appId (${capJson.appId}) must stay ${EXPECTED_APP_ID}`);
  }
  if (!capTs.includes(`appId: '${EXPECTED_APP_ID}'`)) {
    errors.push(`capacitor.config.ts appId must stay ${EXPECTED_APP_ID}`);
  }

  if (manifest.apkDownloadUrl && manifest.apkDownloadUrl !== OFFICIAL_DOWNLOAD_URL) {
    errors.push(
      `public/version.json apkDownloadUrl (${manifest.apkDownloadUrl}) differs from canonical URL (${OFFICIAL_DOWNLOAD_URL})`
    );
  }

  if (errors.length > 0) {
    console.error('Release consistency check FAILED:');
    for (const e of errors) console.error('  -', e);
    process.exit(1);
  }

  console.log(
    `Release consistency check OK: v${manifest.version} (code ${manifest.androidVersionCode}) · appId ${EXPECTED_APP_ID}`
  );
}

function runWriteApkMeta(args) {
  const [apkPath, sha256, commitSha, signedStr, outputDir] = args;
  if (!apkPath || !sha256 || !outputDir) {
    console.error('Missing args: <apkPath> <sha256> <commitSha> <signed:true|false> <outputDir>');
    process.exit(1);
  }
  const stat = fs.statSync(apkPath);
  const manifest = readJson('public/version.json');
  const nowIso = new Date().toISOString();
  const signed = signedStr === 'true';

  const latestRelease = {
    ...manifest,
    appId: EXPECTED_APP_ID,
    releasedAt: nowIso,
    commitSha: commitSha || '',
    apkAssetName: OFFICIAL_APK_NAME,
    apkDownloadUrl: OFFICIAL_DOWNLOAD_URL,
    apkChecksumUrl: OFFICIAL_CHECKSUM_URL,
    releasePageUrl: OFFICIAL_RELEASE_PAGE,
    apkSha256: sha256.trim().toLowerCase(),
    apkSizeBytes: stat.size,
    apkSignedRelease: signed,
    verified: true,
    channel: 'official-latest',
  };

  fs.mkdirSync(outputDir, { recursive: true });
  fs.writeFileSync(path.join(outputDir, 'latest-release.json'), JSON.stringify(latestRelease, null, 2) + '\n');
  fs.writeFileSync(
    path.join(outputDir, `${OFFICIAL_APK_NAME}.sha256`),
    `${latestRelease.apkSha256}  ${OFFICIAL_APK_NAME}\n`
  );
  // Keep public/version.json updated inside the build workspace as well
  fs.writeFileSync(path.join(rootDir, 'public/version.json'), JSON.stringify(latestRelease, null, 2) + '\n');

  console.log(`Generated latest-release.json for v${latestRelease.version} (${stat.size} bytes, sha256=${latestRelease.apkSha256.slice(0, 12)}…)`);
}

const [, , mode, ...rest] = process.argv;
if (mode === '--write-apk-meta') {
  runWriteApkMeta(rest);
} else {
  runCheck();
}
