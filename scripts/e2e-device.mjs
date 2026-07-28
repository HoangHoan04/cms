/**
 * Kiem tra end-to-end vong doi thiet bi native: ghep doi, gui heartbeat kem
 * thong tin may that, nhan va ack lenh tu admin, hoi ban cap nhat bang JWT
 * thiet bi. Thiet bi thu nghiem duoc xoa mem o buoc cuoi.
 *
 * Dung:  node scripts/e2e-device.mjs [baseUrl]
 */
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

async function call(path, { method = 'POST', token, body, headers = {} } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  const text = await res.text();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = { raw: text };
  }
  return { status: res.status, body: parsed };
}

async function main() {
  console.log(`Server: ${BASE}\n`);

  const login = await call('/admin/auth/login', { body: ADMIN });
  const adminToken =
    login.body.accessToken || login.body.token || login.body.data?.accessToken;
  if (!adminToken) throw new Error(`Khong dang nhap duoc: ${login.body.raw || ''}`);
  console.log('Dang nhap admin: OK\n');

  const branches = await call('/admin/branch/pagination', {
    token: adminToken,
    body: { where: { isDeleted: false }, skip: 0, take: 1 },
  });
  const branchId = branches.body?.data?.[0]?.id;
  if (!branchId) {
    throw new Error('Chua co chi nhanh nao trong he thong, khong the ghep thiet bi');
  }

  console.log('[1] Player xin ma pairing');
  const pairing = await call('/player/device/pairing/request', {
    body: { deviceHintCode: crypto.randomUUID(), osType: 'WINDOWS' },
  });
  const code = pairing.body?.data?.code;
  check('tra ve ma 6 chu so', /^\d{6}$/.test(code || ''), code);

  const beforePair = await call(`/player/device/pairing/${code}/status`, {
    method: 'GET',
  });
  check('trang thai ban dau la PENDING', beforePair.body?.data?.status === 'PENDING');

  console.log('\n[2] Admin ghep thiet bi');
  const paired = await call('/admin/device/pair', {
    token: adminToken,
    body: { code, branchId, name: 'E2E Native Player' },
  });
  check('ghep thanh cong', paired.status === 200, JSON.stringify(paired.body).slice(0, 200));

  const afterPair = await call(`/player/device/pairing/${code}/status`, {
    method: 'GET',
  });
  const deviceId = afterPair.body?.data?.deviceId;
  const deviceToken = afterPair.body?.data?.credentials?.accessToken;
  check('player nhan duoc deviceId', !!deviceId);
  check('player nhan duoc access token', !!deviceToken);

  const reread = await call(`/player/device/pairing/${code}/status`, { method: 'GET' });
  check(
    'token chi phat mot lan',
    reread.body?.data?.credentials?.accessToken === null,
  );

  console.log('\n[3] Heartbeat kem thong tin may that');
  const heartbeat = await call(`/player/device/${deviceId}/heartbeat`, {
    token: deviceToken,
    body: {
      cpuUsage: 12.5,
      ramUsage: 43.2,
      temperature: 51.4,
      storageTotalMb: 486_000,
      storageFreeMb: 312_400,
      appVersion: '1.0.0',
      osType: 'WINDOWS',
      osVersion: 'Windows 11 Pro',
      macAddress: 'A4:BB:6D:11:22:33',
      manufacturer: 'Dell Inc.',
      model: 'OptiPlex 7090',
      screenName: 'Sanh tang 1 (1920x1080)',
      screenResolution: '1920x1080',
      screenWidth: 1920,
      screenHeight: 1080,
      orientation: 'LANDSCAPE',
      timezone: 'Asia/Ho_Chi_Minh',
    },
  });
  check('heartbeat duoc ghi nhan', heartbeat.status === 200, JSON.stringify(heartbeat.body).slice(0, 200));

  const detail = await call('/admin/device/find-by-id', {
    token: adminToken,
    body: { id: deviceId },
  });
  const device = detail.body?.data;
  check('thiet bi chuyen sang ONLINE', device?.status === 'ONLINE', device?.status);
  check('luu dung MAC that', device?.macAddress === 'A4:BB:6D:11:22:33', device?.macAddress);
  check('luu dung appVersion', device?.appVersion === '1.0.0', device?.appVersion);

  console.log('\n[4] Heartbeat khong co token bi tu choi');
  const noAuth = await call(`/player/device/${deviceId}/heartbeat`, {
    body: { appVersion: '1.0.0' },
  });
  check('tra ve 401', noAuth.status === 401, `status ${noAuth.status}`);

  console.log('\n[5] Admin gui lenh, player nhan va ack');
  const sent = await call('/admin/device/send-command', {
    token: adminToken,
    body: {
      deviceId,
      commandType: 'VOLUME_SET',
      payloadJson: JSON.stringify({ volume: 60 }),
    },
  });
  check('gui lenh thanh cong', sent.status === 200, JSON.stringify(sent.body).slice(0, 200));

  const polled = await call(`/player/device/${deviceId}/commands`, {
    method: 'GET',
    token: deviceToken,
  });
  const command = polled.body?.data?.[0];
  check('player nhan duoc lenh', command?.commandType === 'VOLUME_SET');
  check('payload den nguyen ven', command?.payloadJson?.volume === 60, JSON.stringify(command?.payloadJson));

  const polledAgain = await call(`/player/device/${deviceId}/commands`, {
    method: 'GET',
    token: deviceToken,
  });
  check('lenh khong bi gui lap', (polledAgain.body?.data?.length ?? 0) === 0);

  const acked = await call(`/player/device/commands/${command?.id}/ack`, {
    token: deviceToken,
    body: { status: 'ACKED' },
  });
  check('ack thanh cong', acked.status === 200 && acked.body?.data?.status === 'ACKED');

  console.log('\n[6] POWER_ON bao FAILED kem ly do thay vi gia vo thanh cong');
  const powerOn = await call('/admin/device/send-command', {
    token: adminToken,
    body: { deviceId, commandType: 'POWER_ON' },
  });
  const powerCmd = powerOn.body?.data;
  const failAck = await call(`/player/device/commands/${powerCmd?.id}/ack`, {
    token: deviceToken,
    body: {
      status: 'FAILED',
      failedReason: 'Thiet bi dang tat khong the tu bat, can Wake-on-LAN',
    },
  });
  check('server luu ly do that bai', !!failAck.body?.data?.failedReason);

  console.log('\n[7] Hoi ban cap nhat bang JWT thiet bi');
  const update = await call(
    '/player/app-update/check?platform=WINDOWS&arch=x64&version=1.0.0',
    { method: 'GET', token: deviceToken },
  );
  check('endpoint tra ve 200', update.status === 200, `status ${update.status}`);
  check(
    'chua co ban phat hanh thi hasUpdate = false',
    update.body?.hasUpdate === false,
    JSON.stringify(update.body),
  );

  console.log('\n[8] Bao cao proof-of-play');
  const medias = await call('/admin/media/pagination', {
    token: adminToken,
    body: { where: { isDeleted: false }, skip: 0, take: 1 },
  });
  const mediaId = medias.body?.data?.[0]?.id;

  if (!mediaId) {
    console.log('  SKIP chua co media nao trong he thong');
  } else {
    const pop = await call('/player/device/proof-of-play', {
      token: deviceToken,
      body: {
        mediaId,
        playedAt: new Date().toISOString(),
        durationServed: 15,
        status: 'SUCCESS',
      },
    });
    check(
      'API nhan proof-of-play',
      pop.status === 200,
      `status ${pop.status} ${JSON.stringify(pop.body).slice(0, 160)}`,
    );

    const badStatus = await call('/player/device/proof-of-play', {
      token: deviceToken,
      body: {
        mediaId,
        playedAt: new Date().toISOString(),
        durationServed: 15,
        status: 'COMPLETED',
      },
    });
    check('tu choi status khong hop le', badStatus.status === 400, `status ${badStatus.status}`);
  }

  console.log('\n[9] Don thiet bi thu nghiem');
  const removed = await call('/admin/device/toggle-status', {
    token: adminToken,
    body: { id: deviceId },
  });
  check('vo hieu hoa thiet bi thu nghiem', removed.status === 200, `status ${removed.status}`);

  console.log(`\n=== ${passed} dat / ${failed} loi ===`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('\nScript that bai:', err.message);
  process.exit(1);
});
