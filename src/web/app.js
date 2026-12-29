'use strict';
const $ = s => document.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const post = async (url, o = {}) => { const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) }); return { ok: r.ok, ...await r.json() }; };

const GROUPS = [['need', 'Cần bạn'], ['run', 'Đang chạy'], ['done', 'Vừa xong'], ['idle', 'Không có gì mới']];
const EVERY = 2500;
let last = null, gotAt = 0, skew = 0, timer = null, drawn = '', pairing = false;

const clock = t => { const d = new Date(t), hm = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? hm : `${hm} ngày ${d.getDate()}/${d.getMonth() + 1}`; };
const long = ms => { const m = Math.max(0, Math.floor(ms / 60e3)); return m < 1 ? 'chưa tới 1 phút' : m < 60 ? `${m} phút` : `${Math.floor(m / 60)} giờ${m % 60 ? ` ${m % 60} phút` : ''}`; };
function word(s) {
  const run = s.since ? long(Date.now() + skew - s.since) : '';
  if (s.state === 'need') return s.ask;
  if (s.state === 'run') return run ? `Đang chạy, ${run}` : 'Đang chạy';
  if (s.limit) return s.limit.auto ? `Hết limit, tự chạy tiếp lúc ${clock(s.limit.at)}` : s.limit.at > Date.now() + skew ? `Hết limit, có lại lúc ${clock(s.limit.at)}` : 'Limit đã có lại, mở Nah Center để chạy tiếp';
  if (s.ai === 'Terminal') return 'Vừa ngừng in ra';
  const what = s.bad ? 'Dừng vì lỗi' : 'Xong'; return s.end ? `${what} lúc ${clock(s.end)}` : `${what}, bạn chưa xem`;
}
function session(s) {
  const b = el('li', 'sess'), t = el('div', 't'); t.append(el('span', '', s.title));
  if (s.ai !== 'Claude') t.append(el('span', `tag ${{ ChatGPT: 'gpt', Gemini: 'gem' }[s.ai] || 'term'}`, s.ai));
  b.append(t, el('div', `st ${s.bad ? 'bad' : s.state}`, word(s))); return b;
}
function project(p) {
  const b = el('li', 'proj'), txt = el('div', 'txt'), n = el('div', 'name'), ring = el('span', 'ring', p.n); ring.setAttribute('aria-hidden', 'true');
  n.append(el('span', '', p.name)); if (p.place) { const w = el('span', 'tag wsl', 'WSL'); w.title = p.place; n.append(w); }
  txt.append(n);
  if (p.state === 'idle') { const s = p.sessions[0]; const line = [s ? `${s.title}, ${word(s).replace(/^./, c => c.toLowerCase())}` : p.last, p.terms ? `${p.terms} terminal đang mở` : ''].filter(Boolean).join(' · '); if (line) txt.append(el('div', 'last', line)); }
  else { const l = el('ul'); l.append(...p.sessions.filter(s => s.state !== 'idle').map(session)); txt.append(l); }
  b.append(ring, txt); return b;
}
const empty = (title, text) => { const e = el('div', 'empty'); e.append(el('b', '', title), text); return e; };

function draw() {
  if (!last || pairing) return;
  const need = last.projects.filter(p => p.state === 'need').length;
  document.title = need ? `(${need}) Nah Satellite` : 'Nah Satellite';
  if (navigator.setAppBadge) (need ? navigator.setAppBadge(need) : navigator.clearAppBadge()).catch(() => {});
  $('#sample').hidden = !last.sample; $('#add').hidden = !last.here; $('#bell').hidden = false;
  const out = [];
  if (last.center === 'none') out.push(empty('Chưa thấy Nah Center trên máy này', 'Mở Nah Center một lần, danh sách sẽ tự hiện ở đây.'));
  else if (!last.projects.length) out.push(empty('Chưa có project nào', 'Thêm project trong Nah Center, nó sẽ hiện ở đây.'));
  else for (const [k, title] of GROUPS) {
    const l = last.projects.filter(p => p.state === k); if (!l.length) continue;
    const g = el('section', `group ${k}`), ul = el('ul'); ul.append(...l.map(project)); g.append(el('h2', '', title), ul); out.push(g);
  }
  if (last.center !== 'none') out.push(el('p', 'foot', { open: 'Nah Center đang mở.', background: 'Nah Center đã tắt, các phiên trên vẫn chạy ngầm.', closed: 'Nah Center đang tắt.' }[last.center] + (last.terms || last.center !== 'open' ? '' : ' Terminal chỉ hiện khi Nah Center có bản vá trong README.')));
  // chỉ thay khi có gì đổi, để vòng xoay không giật và chữ đang bôi đen không mất
  const box = el('div'); box.append(...out); if (box.innerHTML === drawn) return;
  drawn = box.innerHTML; $('#main').replaceChildren(...out); $('#main').removeAttribute('aria-busy');
}
function lost(on) {
  document.body.classList.toggle('stale', on && !!last); $('#lost').hidden = !on;
  $('#lost').textContent = gotAt ? `Mất nối với máy tính. Đây là lúc ${clock(gotAt)}.` : 'Chưa nối được với máy tính. Kiểm tra máy có đang bật, Nah Satellite và Tailscale có đang chạy không.';
}
async function pull() {
  clearTimeout(timer); if (pairing) return;
  try {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 8000), r = await fetch('/api/look', { signal: stop.signal, cache: 'no-store' }).finally(() => clearTimeout(t));
    if (r.status === 401) { lost(false); return pair(); }
    if (!r.ok) throw new Error(r.status);
    last = await r.json(); gotAt = Date.now(); skew = last.at - gotAt; lost(false); draw();
  } catch { lost(true); draw(); }
  if (!document.hidden) timer = setTimeout(pull, EVERY);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) clearTimeout(timer); else pull(); });

// ---------- thiết bị mới: nhập mã ----------
function pair() {
  pairing = true; last = null; drawn = ''; $('#add').hidden = $('#bell').hidden = true;
  const f = el('form', 'pair'), inp = el('input'), err = el('p', 'err'), b = el('button', 'primary', 'Ghép thiết bị này');
  inp.inputMode = 'numeric'; inp.autocomplete = 'one-time-code'; inp.maxLength = 7; inp.required = true; inp.setAttribute('aria-label', 'Mã 6 số'); err.setAttribute('role', 'alert');
  f.append(el('h2', '', 'Ghép thiết bị này'), el('p', 'dim', 'Trên máy đang chạy Nah Center, mở Nah Satellite, bấm "Thêm thiết bị" rồi nhập mã 6 số hiện ở đó.'), inp, err, b);
  f.onsubmit = async e => {
    e.preventDefault(); err.textContent = ''; b.disabled = true;
    try { const r = await post('/api/pair', { code: inp.value }); if (r.ok) { pairing = false; await pull(); return hello(); } err.textContent = r.error; inp.select(); } catch { err.textContent = 'Chưa nối được với máy tính, thử lại nhé.'; }
    b.disabled = false;
  };
  $('#main').replaceChildren(f); $('#main').removeAttribute('aria-busy'); inp.focus();
  // vào bằng mã QR: mã có sẵn trong địa chỉ, nên ghép luôn rồi xóa mã khỏi thanh địa chỉ
  const m = /^#ma=(\d{6})$/.exec(location.hash); if (m) { history.replaceState(null, '', '/'); inp.value = m[1]; f.requestSubmit(); }
}
function hello() { if (canPush() && Notification.permission === 'default') openNotices(); }

// ---------- trên máy chạy Nah Center: lấy mã, xem và gỡ thiết bị ----------
let codeTimer = null;
function listed(list) {
  $('#ltitle').hidden = !list.length;
  $('#dlist').replaceChildren(...list.map(d => {
    const li = el('li'), b = el('button', '', 'Gỡ'); b.setAttribute('aria-label', `Gỡ ${d.name}`);
    b.onclick = async () => listed((await post('/api/devices/drop', { id: d.id })).list); li.append(el('span', '', `${d.name}, ghép lúc ${clock(d.at)}`), b); return li;
  }));
}
const paint = (c, rows) => { const n = rows.length + 8, x = c.getContext('2d'); c.width = c.height = n; x.fillStyle = '#fff'; x.fillRect(0, 0, n, n); x.fillStyle = '#000'; rows.forEach((r, y) => [...r].forEach((b, i) => { if (b === '1') x.fillRect(i + 4, y + 4, 1, 1); })); };
let way = '';
async function route() {
  const w = await (await fetch('/api/route')).json(), key = JSON.stringify(w); if (key === way) return; way = key;
  const out = [], say = t => { const p = el('p', '', t); out.push(p); return p; };
  const run = cmd => { const box = el('div', 'cmd'), b = el('button', '', 'Chép'); b.onclick = () => navigator.clipboard.writeText(cmd).then(() => { b.textContent = 'Đã chép'; }, () => {}); box.append(el('code', '', cmd), b); out.push(box); };
  if (w.state === 'missing') { say('Bước 1: cài Tailscale trên máy này và trên thiết bị kia, đăng nhập cùng một tài khoản.'); const a = el('a', '', 'Trang tải Tailscale'); a.href = 'https://tailscale.com/download'; a.target = '_blank'; a.rel = 'noreferrer'; say('').append(a); }
  else if (w.state === 'stopped') say('Mở Tailscale trên máy này và đăng nhập. Trang này tự sang bước tiếp theo.');
  else if (w.state === 'off') {
    say('Chạy lệnh này một lần trong terminal của Windows. Lần đầu nó có thể đưa một link để bạn đồng ý bật HTTPS.'); run(`tailscale serve --bg localhost:${w.port}`);
  } else if (w.state === 'public') { say('Địa chỉ này đang mở ra internet vì lệnh tailscale funnel. Chạy hai lệnh này để chỉ thiết bị của bạn vào được:').className = 'err'; run('tailscale funnel reset'); run(`tailscale serve --bg localhost:${w.port}`); }
  else { say('Trên thiết bị kia, bật Tailscale rồi quét mã này:'); if (w.qr) { const c = el('canvas'); c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Mã QR để ghép thiết bị'); paint(c, w.qr); out.push(c); } say(`Hoặc mở ${w.url} rồi nhập mã:`); }
  $('#way').replaceChildren(...out); $('#code').hidden = $('#until').hidden = $('#again').hidden = w.state !== 'on';
}
async function newCode() {
  clearInterval(codeTimer); way = ''; const c = await post('/api/code'); if (!c.ok) throw new Error(c.error);
  $('#code').textContent = c.code.slice(0, 3) + ' ' + c.code.slice(3);
  let had = null, n = 0; await route();
  const tick = async () => {
    if (++n % 4 === 0) await route();
    const left = Math.ceil((c.until - Date.now()) / 1000); $('#until').textContent = left > 0 ? `Dùng được một lần, còn ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Mã đã hết hạn.';
    const { list } = await (await fetch('/api/devices')).json(); if (had !== null && list.length > had) { clearInterval(codeTimer); $('#code').textContent = ''; $('#way').replaceChildren(); $('#until').textContent = `Đã ghép ${list.at(-1).name}.`; } had = list.length; listed(list);
    if (left <= 0) clearInterval(codeTimer);
  };
  await tick(); codeTimer = setInterval(() => tick().catch(() => {}), 1000);
}
const tryCode = () => newCode().catch(() => { $('#code').textContent = ''; $('#until').hidden = $('#again').hidden = false; $('#until').textContent = 'Chưa lấy được mã. Kiểm tra Nah Satellite có đang chạy không rồi bấm Lấy mã khác.'; });
$('#add').onclick = async () => { await tryCode(); $('#devices').showModal(); };
$('#again').onclick = tryCode; $('#close').onclick = () => $('#devices').close(); $('#devices').addEventListener('close', () => clearInterval(codeTimer));

// ---------- thông báo ----------
const canPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const packed = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unpacked = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const bells = on => { $('#wneed').disabled = $('#wdone').disabled = !on; };
function shown(want) { $('#wneed').checked = !!want?.need; $('#wdone').checked = !!want?.done; $('#ntest').hidden = !want; }
async function openNotices() {
  $('#nerr').textContent = ''; $('#nnote').textContent = last?.here ? 'Nah Center đang mở thì đã tự báo trên máy này. Bật ở đây khi bạn hay tắt Nah Center để phiên chạy ngầm.' : ''; bells(false); shown(null); $('#notices').showModal();
  if (!canPush()) { $('#nerr').textContent = /iPhone|iPad/.test(navigator.userAgent) ? 'Trên iPhone, thêm trang này vào màn hình chính rồi mở từ đó mới bật được.' : 'Trình duyệt này không nhận thông báo được.'; return; }
  try {
    const s = await (await fetch('/api/push')).json(), reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription();
    // máy tính còn nhớ nhưng trình duyệt đã mất đăng ký, hoặc quyền đã bị rút: coi như đang tắt
    shown(sub && Notification.permission === 'granted' ? s.want : null); bells(true);
  } catch { $('#nerr').textContent = 'Chưa nối được với máy tính, thử lại nhé.'; }
}
async function setNotices() {
  const want = { need: $('#wneed').checked, done: $('#wdone').checked }; $('#nerr').textContent = ''; bells(false);
  try {
    const reg = await navigator.serviceWorker.ready; let sub = await reg.pushManager.getSubscription();
    if (!want.need && !want.done) { await sub?.unsubscribe(); shown((await post('/api/push/off')).want); return; }
    if (await Notification.requestPermission() !== 'granted') { shown(null); $('#nerr').textContent = 'Thông báo đang bị chặn. Cho phép trong cài đặt trang của trình duyệt rồi bật lại.'; return; }
    const { key } = await (await fetch('/api/push')).json();
    if (sub && packed(sub.options.applicationServerKey) !== key) { await sub.unsubscribe(); sub = null; }
    sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unpacked(key) });
    const r = await post('/api/push', { want, sub: { endpoint: sub.endpoint, p256dh: packed(sub.getKey('p256dh')), auth: packed(sub.getKey('auth')) } }); if (!r.ok) throw new Error(r.error); shown(r.want);
  } catch (e) { shown(null); $('#nerr').textContent = `Chưa bật được: ${e.message}`; } finally { bells(true); }
}
$('#bell').onclick = openNotices; $('#wneed').onchange = $('#wdone').onchange = setNotices; $('#nclose').onclick = () => $('#notices').close();
$('#ntest').onclick = async () => {
  $('#ntest').disabled = true; $('#nerr').textContent = '';
  try { const { sent } = await post('/api/push/test'); if (sent !== 'ok') { $('#nerr').textContent = sent === 'gone' ? 'Đăng ký cũ đã hết hạn, tắt rồi bật lại nhé.' : 'Máy tính chưa gửi được, kiểm tra mạng của máy tính.'; if (sent === 'gone') { await (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.unsubscribe(); shown(null); } } } catch { $('#nerr').textContent = 'Chưa nối được với máy tính.'; }
  $('#ntest').disabled = false;
};
// đang mở app thì thông báo cũ không còn cần nữa
const tidy = async () => { if (!document.hidden && canPush()) for (const n of await (await navigator.serviceWorker.ready).getNotifications()) n.close(); };
document.addEventListener('visibilitychange', () => tidy().catch(() => {}));

if ('serviceWorker' in navigator) { navigator.serviceWorker.register('/sw.js').catch(() => {}); tidy().catch(() => {}); }
setInterval(draw, 20000);      // số phút tự chạy kể cả lúc mất nối
pull();
