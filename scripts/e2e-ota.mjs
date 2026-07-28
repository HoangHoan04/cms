/**
 * Kiem tra end-to-end phan he cap nhat OTA: dang nhap admin, upload ban phat
 * hanh, roi doi vai thanh thiet bi de goi check / latest.yml / tai file.
 *
 * Dung:  node scripts/e2e-ota.mjs [baseUrl]
 */
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { basename } from 'node:path';

const BASE = (process.argv[2] || 'http://127.0.0.1:4399/api').replace(/\/+$/, '');
const ADMIN = { username: 'admin', password: 'tudo123@' };

let passed = 0;
let failed = 0;

function check(name, ok, detail) {
  if (ok) {
    passed += 1;
    console.log(`  OK   ${name}`);
  } else {
    failed += 1;
    console.log(`  FAIL ${name}${detail ? ` -> ${detail}` : ''}`);
  }
}

async function readJson(res) {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

async function login() {
  const res = await fetch(`${BASE}/admin/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(ADMIN),
  });
  const body = await readJson(res);
  const token =
    body.accessToken || body.token || body.data?.accessToken || body.data?.token;
  if (!token) {
    throw new Error(`Khong lay duoc token admin: ${JSON.stringify(body)}`);
  }
  return token;
}

async function uploadRelease(token, { file, platform, arch, appVersion, versionCode }) {
  const buffer = await readFile(file);
  const info = await stat(file);

  const form = new FormData();
  form.append('platform', platform);
  form.append('arch', arch);
  form.append('appVersion', appVersion);
  if (versionCode != null) form.append('versionCode', String(versionCode));
  form.append('releaseNotes', 'Ban thu nghiem tu script e2e');
  form.append('file', new Blob([buffer]), basename(file));

  const res = await fetch(`${BASE}/admin/app-release/create`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });

  const body = await readJson(res);
  return { status: res.status, body, localSize: info.size, buffer };
}

async function main() {
  console.log(`Server: ${BASE}\n`);

  const token = await login();
  console.log('Dang nhap admin: OK\n');

  // --- Windows: kiem tra ca latest.yml cho electron-updater -----------------
  console.log('[1] Upload ban Windows');
  const win = await uploadRelease(token, {
    file: 'cms-player-desktop/release/CMS Player-Setup-1.0.0-x64.exe',
    platform: 'WINDOWS',
    arch: 'x64',
    appVersion: '9.9.9',
  });
  check('upload tra ve 200', win.status === 200, `status ${win.status}`);
  const winRelease = win.body?.data;
  check('co ban ghi tra ve', !!winRelease?.id);
  check(
    'server tu tinh sha512 dung',
    winRelease?.sha512 === createHash('sha512').update(win.buffer).digest('base64'),
  );
  check(
    'fileSize khop file goc',
    Number(winRelease?.fileSize) === win.localSize,
    `${winRelease?.fileSize} vs ${win.localSize}`,
  );

  console.log('\n[2] Player kiem tra ban cap nhat (khong co token thiet bi)');
  const noAuth = await fetch(
    `${BASE}/player/app-update/check?platform=WINDOWS&arch=x64&version=1.0.0`,
  );
  check('endpoint check yeu cau xac thuc', noAuth.status === 401, `status ${noAuth.status}`);

  console.log('\n[3] Kenh cap nhat latest.yml cho electron-updater');
  const ymlRes = await fetch(`${BASE}/player/app-update/windows/latest.yml`);
  const yml = await ymlRes.text();
  check('tra ve 200', ymlRes.status === 200, `status ${ymlRes.status}`);
  check('co dong version dung', yml.includes('version: 9.9.9'), yml.slice(0, 120));
  check('co sha512', yml.includes(`sha512: ${winRelease?.sha512}`));
  check('co size', yml.includes(`size: ${win.localSize}`));
  check('co ten file de tai', yml.includes(`path: ${winRelease?.fileName}`));

  console.log('\n[4] Tai bo cai va doi chieu toan ven');
  const fileRes = await fetch(
    `${BASE}/player/app-update/windows/${winRelease?.fileName}`,
  );
  const downloaded = Buffer.from(await fileRes.arrayBuffer());
  check('tra ve 200', fileRes.status === 200, `status ${fileRes.status}`);
  check('dung dung so byte', downloaded.length === win.localSize);
  check(
    'sha512 file tai ve khop',
    createHash('sha512').update(downloaded).digest('base64') === winRelease?.sha512,
  );

  console.log('\n[5] Range request de electron-updater resume duoc');
  const rangeRes = await fetch(
    `${BASE}/player/app-update/windows/${winRelease?.fileName}`,
    { headers: { Range: 'bytes=0-1023' } },
  );
  const chunk = Buffer.from(await rangeRes.arrayBuffer());
  check('tra ve 206 Partial Content', rangeRes.status === 206, `status ${rangeRes.status}`);
  check('dung 1024 byte dau', chunk.length === 1024 && chunk.equals(downloaded.subarray(0, 1024)));

  console.log('\n[6] Upload ban Android');
  const apk = await uploadRelease(token, {
    file: 'cms-player-android/app/build/outputs/apk/release/app-release.apk',
    platform: 'ANDROID',
    arch: 'universal',
    appVersion: '9.9.9',
    versionCode: 99,
  });
  check('upload tra ve 200', apk.status === 200, `status ${apk.status}`);
  check(
    'sha512 APK dung',
    apk.body?.data?.sha512 === createHash('sha512').update(apk.buffer).digest('base64'),
  );

  console.log('\n[7] Tai APK qua duong dan cong khai');
  const apkRes = await fetch(
    `${BASE}/player/app-update/android/${apk.body?.data?.fileName}`,
  );
  const apkBytes = Buffer.from(await apkRes.arrayBuffer());
  check('tra ve 200', apkRes.status === 200, `status ${apkRes.status}`);
  check('noi dung khop', apkBytes.equals(apk.buffer));

  console.log('\n[8] Truong hop loi');
  const badPlatform = await fetch(`${BASE}/player/app-update/macos/latest.yml`);
  check('nen tang la khong hop le -> 404', badPlatform.status === 404, `status ${badPlatform.status}`);

  const missingFile = await fetch(`${BASE}/player/app-update/windows/khong-co-that.exe`);
  check('file khong ton tai -> 404', missingFile.status === 404, `status ${missingFile.status}`);

  const traversal = await fetch(
    `${BASE}/player/app-update/windows/${encodeURIComponent('../../../.env')}`,
  );
  check('chan path traversal', traversal.status === 404, `status ${traversal.status}`);

  console.log('\n[9] Don du lieu thu nghiem');
  for (const id of [winRelease?.id, apk.body?.data?.id]) {
    if (!id) continue;
    const res = await fetch(`${BASE}/admin/app-release/remove`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ id }),
    });
    check(`xoa ban phat hanh ${id.slice(0, 8)}`, res.status === 200, `status ${res.status}`);
  }

  console.log(`\n=== ${passed} dat / ${failed} loi ===`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('\nScript that bai:', err.message);
  process.exit(1);
});
