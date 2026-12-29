const test = require('node:test'), assert = require('node:assert'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sat-')), sent = []; let answer = 'ok';
const push = { key: 'KHOA', send: async (sub, note) => { sent.push([sub.endpoint, note.title]); return answer; } };
const srv = require('../src/server')({ look: () => ({ at: 1, center: 'open', projects: [] }), dir, port: 0, remotePort: 0, push, route: async p => ({ state: 'on', url: 'https://may.tail1.ts.net' }) });
let P; test.before(async () => { P = await srv.start(); }); test.after(() => { srv.stop(); fs.rmSync(dir, { recursive: true, force: true }); });
const go = (port, url, { method = 'GET', headers = {}, data } = {}) => new Promise((yes, no) => { const q = http.request({ host: '127.0.0.1', port, path: url, method, headers: { ...(data ? { 'content-type': 'application/json' } : {}), ...headers } }, r => { let b = ''; r.on('data', d => { b += d; }); r.on('end', () => { let j; try { j = JSON.parse(b); } catch {} yes({ s: r.statusCode, h: r.headers, b, j }); }); }); q.on('error', no); q.end(data && JSON.stringify(data)); });
const here = () => ({ origin: `http://localhost:${P.port}`, host: `localhost:${P.port}` });

test('máy này xem được, không cần mã', async () => { const r = await go(P.port, '/api/look', { headers: { host: `localhost:${P.port}` } }); assert.equal(r.s, 200); assert.equal(r.j.here, true); assert.equal(r.h['access-control-allow-origin'], undefined); });
test('tên miền lạ trỏ về localhost bị từ chối', async () => { for (const u of ['/', '/api/look', '/api/devices']) assert.equal((await go(P.port, u, { headers: { host: 'xau.example:' + P.port } })).s, 403); });
test('nối nhầm cổng máy này ra ngoài thì bị từ chối', async () => { for (const h of ['x-forwarded-for', 'tailscale-user-login', 'cf-connecting-ip', 'forwarded']) assert.equal((await go(P.port, '/api/look', { headers: { host: `localhost:${P.port}`, [h]: 'x' } })).s, 403); });
test('trang khác không xin được mã', async () => { assert.equal((await go(P.port, '/api/code', { method: 'POST', data: {}, headers: { ...here(), origin: 'https://xau.example' } })).s, 403); assert.equal((await go(P.port, '/api/code', { method: 'POST', headers: here() })).s, 403);
  for (const site of ['cross-site', 'same-site', 'none']) assert.equal((await go(P.port, '/api/code', { method: 'POST', data: {}, headers: { ...here(), 'sec-fetch-site': site } })).s, 403);
  assert.equal((await go(P.port, '/api/code', { method: 'POST', data: {}, headers: { host: `localhost:${P.port}` } })).s, 403); });
test('từ xa chưa ghép thì không thấy gì, kể cả giả Host localhost', async () => { assert.equal((await go(P.remotePort, '/api/look')).s, 401); assert.equal((await go(P.remotePort, '/api/look', { headers: { host: `localhost:${P.port}`, cookie: '__Host-nah=sai' } })).s, 401); });
test('từ xa không gọi được lệnh của máy này', async () => { for (const u of ['/api/code', '/api/devices/drop']) assert.equal((await go(P.remotePort, u, { method: 'POST', data: {} })).s, 404); assert.equal((await go(P.remotePort, '/api/devices')).s, 404); });
test('ghép, xem, mã chỉ dùng một lần, gỡ là mất quyền', async () => {
  const { j: { code } } = await go(P.port, '/api/code', { method: 'POST', data: {}, headers: here() });
  const r = await go(P.remotePort, '/api/pair', { method: 'POST', data: { code }, headers: { 'user-agent': 'Mozilla/5.0 (Linux; Android 16)' } }); assert.equal(r.s, 200);
  const set = r.h['set-cookie'][0]; for (const w of ['HttpOnly', 'Secure', 'SameSite=Strict']) assert.ok(set.includes(w)); const cookie = set.split(';')[0];
  assert.equal((await go(P.remotePort, '/api/look', { headers: { cookie } })).s, 200);
  assert.equal((await go(P.remotePort, '/api/pair', { method: 'POST', data: { code } })).s, 410);
  const { list } = (await go(P.port, '/api/devices', { headers: { host: `localhost:${P.port}` } })).j; assert.equal(list[0].name, 'Điện thoại Android'); assert.equal(JSON.stringify(list).includes('hash'), false);
  assert.equal(fs.readFileSync(path.join(dir, 'thiet-bi.json'), 'utf8').includes(cookie.split('=')[1]), false);
  await go(P.port, '/api/devices/drop', { method: 'POST', data: { id: list[0].id }, headers: here() });
  assert.equal((await go(P.remotePort, '/api/look', { headers: { cookie } })).s, 401);
});
test('sai 5 lần thì mã bị hủy', async () => {
  const { j: { code } } = await go(P.port, '/api/code', { method: 'POST', data: {}, headers: here() }), sai = code === '000000' ? '111111' : '000000'; let s;
  for (let i = 0; i < 5; i++) s = (await go(P.remotePort, '/api/pair', { method: 'POST', data: { code: sai } })).s; assert.equal(s, 410);
  assert.equal((await go(P.remotePort, '/api/pair', { method: 'POST', data: { code } })).s, 410);
});
test('không đọc được file ngoài trang', async () => { for (const u of ['/../server.js', '/%2e%2e/server.js', '/thiet-bi.json']) assert.equal((await go(P.remotePort, u)).s, 404); });
const pairUp = async () => { const { j: { code } } = await go(P.port, '/api/code', { method: 'POST', data: {}, headers: here() }); return (await go(P.remotePort, '/api/pair', { method: 'POST', data: { code } })).h['set-cookie'][0].split(';')[0]; };
const SUB = { endpoint: 'https://fcm.googleapis.com/fcm/send/1', p256dh: Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 1)]).toString('base64url'), auth: Buffer.alloc(16, 2).toString('base64url') }, note = { title: 'web cần bạn' };
test('thông báo: phải ghép trước, đúng loại đã chọn, tắt là thôi', async () => {
  assert.equal((await go(P.remotePort, '/api/push')).s, 401); assert.equal((await go(P.remotePort, '/api/push', { method: 'POST', data: { sub: SUB, want: { need: true } } })).s, 401);
  const cookie = await pairUp(), on = (want, sub = SUB) => go(P.remotePort, '/api/push', { method: 'POST', data: { sub, want }, headers: { cookie } });
  assert.deepEqual((await go(P.remotePort, '/api/push', { headers: { cookie } })).j, { key: 'KHOA', want: null });
  assert.equal((await on({ need: true }, { ...SUB, endpoint: 'http://127.0.0.1:1/x' })).s, 400);
  assert.deepEqual((await on({ need: true })).j.want, { need: true, done: false });
  await srv.tell({ kind: 'need', note }); await srv.tell({ kind: 'done', note }); assert.deepEqual(sent, [[SUB.endpoint, 'web cần bạn']]);
  await go(P.remotePort, '/api/push/off', { method: 'POST', data: {}, headers: { cookie } }); await srv.tell({ kind: 'need', note }); assert.equal(sent.length, 1);
  await on({ need: true, done: true }); answer = 'gone'; await srv.tell({ kind: 'done', note }); answer = 'ok'; assert.equal((await go(P.remotePort, '/api/push', { headers: { cookie } })).j.want, null, 'trình duyệt đã bỏ đăng ký thì xóa luôn');
  await on({ need: true }); const { list } = (await go(P.port, '/api/devices', { headers: { host: `localhost:${P.port}` } })).j; assert.equal(JSON.stringify(list).includes('googleapis'), false);
  await go(P.port, '/api/devices/drop', { method: 'POST', data: { id: list.at(-1).id }, headers: here() }); sent.length = 0; await srv.tell({ kind: 'need', note }); assert.equal(sent.length, 0, 'gỡ thiết bị thì hết báo');
});
test('thông báo trên máy này không thành một thiết bị ghép được', async () => {
  const n = (await go(P.port, '/api/devices', { headers: { host: `localhost:${P.port}` } })).j.list.length;
  assert.equal((await go(P.port, '/api/push', { method: 'POST', data: { sub: SUB, want: { done: true } }, headers: here() })).s, 200); sent.length = 0; await srv.tell({ kind: 'done', note }); assert.equal(sent.length, 1);
  assert.equal((await go(P.port, '/api/devices', { headers: { host: `localhost:${P.port}` } })).j.list.length, n); for (const c of ['', 'undefined', 'may-nay']) assert.equal((await go(P.remotePort, '/api/look', { headers: { cookie: '__Host-nah=' + c } })).s, 401);
  assert.equal((await go(P.port, '/api/push/off', { method: 'POST', data: {}, headers: { ...here(), origin: 'https://xau.example' } })).s, 403);
});
test('mã QR chỉ có khi mã ghép còn dùng được', async () => { const h = { host: `localhost:${P.port}` }; await go(P.port, '/api/code', { method: 'POST', data: {}, headers: here() }); assert.ok((await go(P.port, '/api/route', { headers: h })).j.qr); const { j: { code } } = await go(P.port, '/api/code', { method: 'POST', data: {}, headers: here() }); await go(P.remotePort, '/api/pair', { method: 'POST', data: { code } }); assert.equal((await go(P.port, '/api/route', { headers: h })).j.qr, undefined); assert.equal((await go(P.remotePort, '/api/route')).s, 404); });
