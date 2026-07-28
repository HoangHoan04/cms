/**
 * Liet ke cac lenh gan day cua tung thiet bi qua API admin, dung de truy nguyen
 * khi player lam viec gi bat thuong.
 *
 * Dung:  node scripts/inspect-commands.mjs [baseUrl]
 */
const BASE = (process.argv[2] || 'http://127.0.0.1:4399/api').replace(/\/+$/, '');
const ADMIN = { username: 'admin', password: 'tudo123@' };

async function call(path, { method = 'POST', token, body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return res.json();
}

const login = await call('/admin/auth/login', { body: ADMIN });
const token = login.accessToken || login.token || login.data?.accessToken;
if (!token) throw new Error('Khong dang nhap duoc admin');

const devices = await call('/admin/device/pagination', {
  token,
  body: { where: {}, skip: 0, take: 50 },
});

const rows = [];
for (const device of devices.data || []) {
  const commands = await call(`/admin/device/commands/${device.id}`, {
    method: 'GET',
    token,
  });
  for (const c of (commands.data || commands || []).slice(0, 6)) {
    rows.push({
      thietBi: device.name,
      os: device.osType || '',
      lenh: c.commandType,
      trangThai: c.status,
      tao: String(c.createdAt).slice(0, 19),
      ack: c.ackedAt ? String(c.ackedAt).slice(0, 19) : '',
      lyDo: (c.failedReason || '').slice(0, 50),
    });
  }
}

rows.sort((a, b) => b.tao.localeCompare(a.tao));
console.table(rows.slice(0, 20));
