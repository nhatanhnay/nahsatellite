// Hai cổng, cả hai chỉ nghe trên chính máy này (127.0.0.1), không cổng nào mở ra mạng.
// - Cổng máy này: trình duyệt trên máy đang chạy Nah Center, vào thẳng.
// - Cổng từ xa: Tailscale chuyển điện thoại và laptop khác vào đây. Thiết bị nào cũng phải ghép bằng mã 6 số trước khi thấy gì.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const WEB = path.join(__dirname, 'web');
const TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', png: 'image/png', svg: 'image/svg+xml', webmanifest: 'application/manifest+json; charset=utf-8' };
const FILES = { '/': 'index.html', '/app.js': 'app.js', '/style.css': 'style.css', '/sw.js': 'sw.js', '/app.webmanifest': 'app.webmanifest', '/icon.svg': 'icon.svg', '/icon-192.png': 'icon-192.png', '/icon-512.png': 'icon-512.png', '/icon-mask.png': 'icon-mask.png', '/icon-badge.png': 'icon-badge.png' };
const HEAD = { 'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'", 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Resource-Policy': 'same-origin' };
const { valid } = require('./push'), qr = require('./qr');
const COOKIE = '__Host-nah', CODE_LIFE = 5 * 60e3, TRIES = 5;
const hash = s => crypto.createHash('sha256').update(s).digest('hex');

// Thiết bị đã ghép: chỉ lưu dấu băm của khóa, không lưu khóa. push: nơi nhận thông báo và những gì thiết bị đó muốn được báo.
// HERE là trình duyệt trên chính máy này: không cần khóa, chỉ có mặt trong danh sách khi bật thông báo.
const HERE = 'may-nay';
function devices(dir) {
  const file = path.join(dir, 'thiet-bi.json'); let list = [];
  try { list = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
  const save = () => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file + '.moi', JSON.stringify(list, null, 2), { mode: 0o600 }); fs.renameSync(file + '.moi', file); };
  return {
    list: () => list.filter(d => d.id !== HERE).map(({ id, name, at, push }) => ({ id, name, at, push: !!push })),
    find: key => { const h = Buffer.from(hash(String(key || ''))); let got = null; for (const d of list) if (d.hash && crypto.timingSafeEqual(h, Buffer.from(d.hash))) got = d; return got; },
    push: id => list.find(d => d.id === id)?.push || null,
    setPush(id, push) { let d = list.find(d => d.id === id); if (!d) { if (id !== HERE) return; list.push(d = { id, name: 'Máy này', at: Date.now() }); } d.push = push || undefined; if (!push && id === HERE) list = list.filter(x => x !== d); save(); },
    wants: kind => list.filter(d => d.push?.want?.[kind]).map(d => ({ id: d.id, sub: d.push.sub })),
    add(name) { const key = crypto.randomBytes(32).toString('base64url'); list.push({ id: crypto.randomBytes(6).toString('hex'), name, at: Date.now(), hash: hash(key) }); save(); return key; },
    drop(id) { list = list.filter(d => d.id !== id); save(); },
  };
}
const nameOf = ua => /Android/i.test(ua) ? 'Điện thoại Android' : /iPhone/i.test(ua) ? 'iPhone' : /iPad/i.test(ua) ? 'iPad' : /Windows/i.test(ua) ? 'Máy Windows' : /Macintosh/i.test(ua) ? 'Máy Mac' : /Linux/i.test(ua) ? 'Máy Linux' : 'Thiết bị khác';
const body = q => new Promise((yes, no) => { let b = ''; q.setEncoding('utf8'); q.on('data', d => { b += d; if (b.length > 4000) { no(new Error('dài quá')); q.destroy(); } }); q.on('end', () => { try { yes(JSON.parse(b || '{}')); } catch (e) { no(e); } }); q.on('error', no); });

module.exports = function server({ look, dir, port, remotePort, push, route = async () => ({ state: 'off' }), sample = false }) {
  const dev = devices(dir); let code = null;      // { text, until, left }
  const send = (r, status, o, more) => { r.writeHead(status, { ...HEAD, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...more }); r.end(JSON.stringify(o)); };
  function page(q, r, url) {
    const f = FILES[url]; if (!f || (q.method !== 'GET' && q.method !== 'HEAD')) return send(r, 404, { error: 'Không có trang này.' });
    r.writeHead(200, { ...HEAD, 'Content-Type': TYPE[f.split('.').pop()], 'Cache-Control': 'no-cache' }); r.end(q.method === 'HEAD' ? undefined : fs.readFileSync(path.join(WEB, f)));
  }
  // lệnh POST phải do chính trang này gửi, không phải một trang web khác đang mở trong cùng trình duyệt
  // (trang khác không gửi được kiểu application/json sang đây nếu không được phép, và ở đây không cho phép ai)
  const json = q => /^application\/json/.test(q.headers['content-type'] || '');
  // Trình duyệt tự ghi nơi gửi vào Sec-Fetch-Site, trang web không giả được. Có bản không gửi Origin cho lệnh cùng trang nên không dựa mỗi Origin.
  const ours = q => { if (!json(q)) return false; const site = q.headers['sec-fetch-site']; if (site) return site === 'same-origin'; try { return new URL(q.headers.origin).host === q.headers.host; } catch { return false; } };
  // thông báo: giống nhau ở cả hai cổng, id là thiết bị đang hỏi. Trả false nếu không phải việc của phần này
  async function notices(q, r, url, id) {
    if (!push || !url.startsWith('/api/push')) return false;
    const now = () => ({ key: push.key, want: dev.push(id)?.want || null });
    if (url === '/api/push' && q.method === 'GET') return send(r, 200, now()), true;
    if (q.method !== 'POST') return false;
    if (url === '/api/push') {
      const { sub, want } = await body(q); if (!valid(sub)) return send(r, 400, { error: 'Trình duyệt này dùng máy chủ thông báo mà Satellite chưa hỗ trợ.' }), true;
      dev.setPush(id, { sub: { endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth }, want: { need: !!want?.need, done: !!want?.done } }); return send(r, 200, now()), true;
    }
    if (url === '/api/push/off') { dev.setPush(id, null); return send(r, 200, now()), true; }
    if (url === '/api/push/test') { const p = dev.push(id); return send(r, 200, { sent: p ? await deliver({ id, sub: p.sub }, { note: { tag: 'thu', title: 'Nah Satellite', body: 'Thông báo đã bật trên thiết bị này.' } }, 60) : 'gone' }), true; }
    return false;
  }
  async function deliver(d, a, ttl) {
    const got = await push.send(d.sub, a.note, { ttl, topic: a.topic, still: a.still });
    if (got === 'gone' && dev.push(d.id)?.sub.endpoint === d.sub.endpoint) dev.setPush(d.id, null); return got;
  }
  const wrap = fn => (q, r) => fn(q, r, q.url.split('?')[0]).catch(() => { if (!r.headersSent) send(r, 400, { error: 'Yêu cầu không đúng.' }); });

  const near = http.createServer(wrap(async (q, r, url) => {
    // Host lạ là một trang web đang giả làm localhost; có dấu chuyển tiếp là ai đó nối nhầm cổng này ra ngoài
    const host = q.headers.host || '', p = near.address()?.port;
    if (![`localhost:${p}`, `127.0.0.1:${p}`].includes(host) || Object.keys(q.headers).some(h => /^(x-forwarded-|forwarded$|via$|tailscale-|cf-)/.test(h))) return send(r, 403, { error: `Cổng này chỉ dành cho máy đang chạy Nah Center. Thiết bị khác dùng cổng ${far.address()?.port}.` });
    if (url === '/api/look') return send(r, 200, { ...look(), here: true, sample });
    if (url === '/api/devices' && q.method === 'GET') return send(r, 200, { list: dev.list(), port: far.address()?.port });
    if (url === '/api/route') return send(r, 200, await where());
    if (q.method === 'POST') {
      if (!ours(q)) return send(r, 403, { error: 'Không nhận lệnh từ trang khác.' });
      if (url === '/api/code') { code = { text: String(crypto.randomInt(1e6)).padStart(6, '0'), until: Date.now() + CODE_LIFE, left: TRIES }; return send(r, 200, { code: code.text, until: code.until }); }
      if (url === '/api/devices/drop') { dev.drop(String((await body(q)).id)); return send(r, 200, { list: dev.list() }); }
    }
    if (await notices(q, r, url, HERE)) return;
    return page(q, r, url);
  }));

  const far = http.createServer(wrap(async (q, r, url) => {
    const key = new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]+)`).exec(q.headers.cookie || '')?.[1], me = key && dev.find(key);
    if (url === '/api/look') return me ? send(r, 200, { ...look(), here: false, sample }) : send(r, 401, { pair: true });
    if (url === '/api/pair' && q.method === 'POST') {
      if (!json(q)) return send(r, 403, { error: 'Không nhận lệnh từ trang khác.' });
      const got = String((await body(q)).code || '').replace(/\D/g, '');
      if (!code || Date.now() > code.until) return send(r, 410, { error: 'Mã đã hết hạn. Trên máy chạy Nah Center, mở Nah Satellite và lấy mã mới.' });
      if (got.length !== 6 || !crypto.timingSafeEqual(Buffer.from(got), Buffer.from(code.text))) {
        if (--code.left <= 0) { code = null; return send(r, 410, { error: 'Sai nhiều lần nên mã đã bị hủy. Lấy mã mới trên máy chạy Nah Center.' }); }
        return send(r, 400, { error: `Mã chưa đúng, còn ${code.left} lần thử.` });
      }
      code = null;
      return send(r, 200, { ok: true }, { 'Set-Cookie': `${COOKIE}=${dev.add(nameOf(q.headers['user-agent'] || ''))}; Path=/; Max-Age=34560000; HttpOnly; Secure; SameSite=Strict` });
    }
    if (url.startsWith('/api/push')) { if (!me) return send(r, 401, { pair: true }); if (q.method === 'POST' && !json(q)) return send(r, 403, { error: 'Không nhận lệnh từ trang khác.' }); if (await notices(q, r, url, me.id)) return; }
    return page(q, r, url);
  }));

  // đường từ điện thoại về máy: đã có thì kèm mã QR chứa cả mã ghép, để điện thoại chỉ việc quét. Mã nằm sau dấu # nên không đi theo yêu cầu nào
  async function where() {
    const w = await route(far.address().port).catch(() => ({ state: 'off' })), live = code && Date.now() < code.until;
    return { ...w, port: far.address().port, ...(w.state === 'on' && live ? { qr: qr(`${w.url}/#ma=${code.text}`) } : {}) };
  }
  const listen = (s, p) => new Promise((yes, no) => { s.once('error', no); s.listen(p, '127.0.0.1', () => yes(s.address().port)); });
  return {
    async start() { const a = await listen(near, port), b = await listen(far, remotePort).catch(e => { near.close(); throw e; }); return { port: a, remotePort: b }; },
    tell(a) { return Promise.all(dev.wants(a.kind).map(d => deliver(d, a, a.kind === 'need' ? 4 * 3600 : 3600))); },
    stop() { for (const s of [near, far]) { s.close(); s.closeAllConnections(); } },
  };
};
