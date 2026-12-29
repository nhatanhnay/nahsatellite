const test = require('node:test'), assert = require('node:assert'), crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path'), push = require('../src/push'), qr = require('../src/qr');
const ua = crypto.createECDH('prime256v1'); ua.generateKeys(); const auth = crypto.randomBytes(16);
const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/thu', p256dh: ua.getPublicKey('base64url'), auth: auth.toString('base64url') };
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'push-')); test.after(() => fs.rmSync(root, { recursive: true, force: true }));
// giải mã như trình duyệt nhận tin
function open(b) { const salt = b.subarray(0, 16), n = b[20], theirs = b.subarray(21, 21 + n), d = b.subarray(21 + n), h = (s, k, i, l) => Buffer.from(crypto.hkdfSync('sha256', k, s, i, l)), ikm = h(auth, ua.computeSecret(theirs), Buffer.concat([Buffer.from('WebPush: info\0'), ua.getPublicKey(), theirs]), 32), c = crypto.createDecipheriv('aes-128-gcm', h(salt, ikm, 'Content-Encoding: aes128gcm\0', 16), h(salt, ikm, 'Content-Encoding: nonce\0', 12)); c.setAuthTag(d.subarray(-16)); const t = Buffer.concat([c.update(d.subarray(0, -16)), c.final()]); assert.equal(t.at(-1), 2); return t.subarray(0, -1).toString(); }

test('tin mã hóa, chữ ký đúng, khóa giữ qua lần mở sau', async () => {
  let got; const p = push(root, { fetch: async (u, o) => { got = { u, o }; return { ok: true, status: 201 }; } });
  assert.equal(await p.send(sub, { title: 'web cần bạn' }, { topic: 'abc' }), 'ok'); assert.equal(got.u, sub.endpoint);
  assert.equal(got.o.body.includes('web'), false); assert.deepEqual(JSON.parse(open(got.o.body)), { title: 'web cần bạn' });
  const [, t, k] = /^vapid t=(.+), k=(.+)$/.exec(got.o.headers.Authorization), [h, b, s] = t.split('.'), claim = JSON.parse(Buffer.from(b, 'base64url')), x = Buffer.from(k, 'base64url'); assert.equal(k, p.key); assert.equal(claim.aud, 'https://fcm.googleapis.com'); assert.ok(claim.exp * 1000 - Date.now() < 24 * 3600e3);
  assert.ok(crypto.verify('sha256', Buffer.from(h + '.' + b), { key: { kty: 'EC', crv: 'P-256', x: x.subarray(1, 33).toString('base64url'), y: x.subarray(33).toString('base64url') }, format: 'jwk', dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')));
  assert.equal(push(root).key, p.key); assert.equal(got.o.headers.TTL, '3600');
});
test('mất mạng thì gửi lại, đã tắt thông báo thì thôi, hết cần thì dừng', async () => {
  let n = 0; const go = (f, o) => push(root, { fetch: f, waits: [0, 1, 1] }).send(sub, {}, o); assert.equal(await go(async () => { if (++n < 3) throw new Error('mạng'); return { ok: true }; }), 'ok'); assert.equal(n, 3);
  assert.equal(await go(async () => ({ status: 410 })), 'gone'); n = 0; assert.equal(await go(async () => { n++; return { status: 503 }; }, { still: () => n < 1 }), 'fail'); assert.equal(n, 1);
});
test('chỉ nhận máy chủ thông báo thật', () => { assert.ok(push.valid(sub)); for (const h of ['wns2-sg2p.notify.windows.com', 'updates.push.services.mozilla.com', 'web.push.apple.com']) assert.ok(push.valid({ ...sub, endpoint: `https://${h}/x` })); for (const e of ['http://fcm.googleapis.com/x', 'https://xau.example/x', 'https://fcm.googleapis.com.xau.example/x', 'https://fcm.googleapis.com:8443/x', 'http://127.0.0.1:4873/x', '']) assert.equal(push.valid({ ...sub, endpoint: e }), false); assert.equal(push.valid({ ...sub, auth: 'x' }), false); assert.equal(push.valid(null), false); });
test('mã QR: đúng cỡ, dài quá thì thôi', () => { assert.equal(qr('https://a.b.ts.net/#ma=123456').length, 25); assert.equal(qr('x'.repeat(106)).length, 37); assert.equal(qr('x'.repeat(107)), null); });
