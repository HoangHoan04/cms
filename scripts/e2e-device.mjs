
const BASE = (process.argv[2] || 'http://127.0.0.1:4399/api').replace(/\/+$/, '');
const ADMIN = { username: 'admin', password: process.env.LEDIO_ADMIN_PASSWORD };
if (!ADMIN.password) {
  console.error('Đặt biến LEDIO_ADMIN_PASSWORD là mật khẩu tài khoản admin của máy chủ thử');
  process.exit(1);
}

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
  if (!adminToken) throw new Error(`Không đăng nhập được: ${login.body.raw || ''}`);
  console.log('Đăng nhập admin: OK\n');

  const branches = await call('/admin/branch/pagination', {
    token: adminToken,
    body: { where: { isDeleted: false }, skip: 0, take: 1 },
  });
  const branchId = branches.body?.data?.[0]?.id;
  if (!branchId) {
    throw new Error('Chưa có chi nhánh nào trong hệ thống, không thể ghép thiết bị');
  }

  console.log('[1] Player xin mã pairing');
  const pairing = await call('/player/device/pairing/request', {
    body: { deviceHintCode: crypto.randomUUID(), osType: 'WINDOWS' },
  });
  const code = pairing.body?.data?.code;
  check('Trả về mã 6 chữ số', /^\d{6}$/.test(code || ''), code);

  const beforePair = await call(`/player/device/pairing/${code}/status`, {
    method: 'GET',
  });
  check('trạng thái ban đầu là PENDING', beforePair.body?.data?.status === 'PENDING');

  console.log('\n[2] Admin ghép thiết bị');
  const paired = await call('/admin/device/pair', {
    token: adminToken,
    body: { code, branchId, name: 'E2E Native Player' },
  });
  check('ghép thành công', paired.status === 200, JSON.stringify(paired.body).slice(0, 200));

  const afterPair = await call(`/player/device/pairing/${code}/status`, {
    method: 'GET',
  });
  const deviceId = afterPair.body?.data?.deviceId;
  const deviceToken = afterPair.body?.data?.credentials?.accessToken;
  check('Player nhận được deviceId', !!deviceId);
  check('Player nhận được access token', !!deviceToken);

  const reread = await call(`/player/device/pairing/${code}/status`, { method: 'GET' });
  check(
    'Token chỉ còn tồn tại 1 lần, đọc lại trả về null',
    reread.body?.data?.credentials?.accessToken === null,
  );

  console.log('\n[3] Heartbeat kèm thông tin phần cứng, OS, appVersion, MAC');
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
  check('Heartbeat được ghi nhận', heartbeat.status === 200, JSON.stringify(heartbeat.body).slice(0, 200));

  const detail = await call('/admin/device/find-by-id', {
    token: adminToken,
    body: { id: deviceId },
  });
  const device = detail.body?.data;
  check('thiết bị chuyển sang ONLINE', device?.status === 'ONLINE', device?.status);
  check('lưu đúng MAC thiết', device?.macAddress === 'A4:BB:6D:11:22:33', device?.macAddress);
  check('lưu đúng appVersion', device?.appVersion === '1.0.0', device?.appVersion);

  console.log('\n[4] Heartbeat không có token bị từ chối');
  const noAuth = await call(`/player/device/${deviceId}/heartbeat`, {
    body: { appVersion: '1.0.0' },
  });
  check('Trả về 401', noAuth.status === 401, `status ${noAuth.status}`);

  console.log('\n[5] Admin gửi lệnh, player nhận và ack');
  const sent = await call('/admin/device/send-command', {
    token: adminToken,
    body: {
      deviceId,
      commandType: 'VOLUME_SET',
      payloadJson: JSON.stringify({ volume: 60 }),
    },
  });
  check('gửi lệnh thành công', sent.status === 200, JSON.stringify(sent.body).slice(0, 200));

  const polled = await call(`/player/device/${deviceId}/commands`, {
    method: 'GET',
    token: deviceToken,
  });
  const command = polled.body?.data?.[0];
  check('player nhận được lệnh', command?.commandType === 'VOLUME_SET');
  check('payload đến nguyên vẹn', command?.payloadJson?.volume === 60, JSON.stringify(command?.payloadJson));

  const polledAgain = await call(`/player/device/${deviceId}/commands`, {
    method: 'GET',
    token: deviceToken,
  });
  check('lệnh không bị gửi lặp', (polledAgain.body?.data?.length ?? 0) === 0);

  const acked = await call(`/player/device/commands/${command?.id}/ack`, {
    token: deviceToken,
    body: { status: 'ACKED' },
  });
  check('ack thành công', acked.status === 200 && acked.body?.data?.status === 'ACKED');

  console.log('\n[6] POWER_ON báo FAILED kèm lý do thay vì giả vờ thành công');
  const powerOn = await call('/admin/device/send-command', {
    token: adminToken,
    body: { deviceId, commandType: 'POWER_ON' },
  });
  const powerCmd = powerOn.body?.data;
  const failAck = await call(`/player/device/commands/${powerCmd?.id}/ack`, {
    token: deviceToken,
    body: {
      status: 'FAILED',
      failedReason: 'Thiết bị đang tắt không thể tự bật, cần Wake-on-LAN',
    },
  });
  check('server lưu lý do thất bại', !!failAck.body?.data?.failedReason);

  console.log('\n[7] ỏi bản cập nhật bằng JWT thiết bị');
  const update = await call(
    '/player/app-update/check?platform=WINDOWS&arch=x64&version=1.0.0',
    { method: 'GET', token: deviceToken },
  );
  check('endpoint trả về 200', update.status === 200, `status ${update.status}`);
  check(
    'chưa có bản phát hành thì hasUpdate = false',
    update.body?.hasUpdate === false,
    JSON.stringify(update.body),
  );

  console.log('\n[8] Báo cáo proof-of-play');
  const medias = await call('/admin/media/pagination', {
    token: adminToken,
    body: { where: { isDeleted: false }, skip: 0, take: 1 },
  });
  const mediaId = medias.body?.data?.[0]?.id;

  if (!mediaId) {
    console.log('  SKIP chưa có media nào trong hệ thống, không thể thử proof-of-play');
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
      'API nhận proof-of-play',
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
    check('Từ chối status không hợp lệ', badStatus.status === 400, `status ${badStatus.status}`);
  }

  console.log('\n[9] Dừng thiết bị thử nghiệm');
  const removed = await call('/admin/device/toggle-status', {
    token: adminToken,
    body: { id: deviceId },
  });
  check('Vô hiệu hóa thiết bị thử nghiệm', removed.status === 200, `status ${removed.status}`);

  console.log(`\n=== ${passed} đạt / ${failed} lỗi ===`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('\nScript thất bại:', err.message);
  process.exit(1);
});
