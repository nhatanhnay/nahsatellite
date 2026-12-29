// Thử với đúng tiến trình nền của Nah Center (src/host.js thật), chỉ thay Claude bằng một bản giả nên không cần tài khoản.
// Chạy: NAHCENTER=<folder nahcenter> node --test test/nah-center.test.js
// Bản giả được đặt vào node_modules của một bản chép tạm, không đụng tới folder nahcenter.
const test = require('node:test'), assert = require('node:assert'), net = require('net'), fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const FROM = process.env.NAHCENTER, W = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, what) => { for (let i = 0; i < 100; i++) { const v = await f(); if (v) return v; await W(50); } throw new Error('đợi mãi không thấy: ' + what); };
const FAKE = `
export function query({ prompt, options }) {
  let push, end = false; const box = [], out = m => { box.push(m); push?.(); }, sid = options.resume || 'phien-' + Math.random().toString(36).slice(2, 8);
  (async () => { for await (const m of prompt) {
    const text = m.message.content.map(c => c.text || '').join(''); out({ type: 'system', subtype: 'init', session_id: sid });
    if (text.includes('HOI')) await options.canUseTool('Bash', { command: 'echo BI-MAT' }, { requestId: 'r1', toolUseID: 't1', suggestions: [], signal: new AbortController().signal });
    else await new Promise(r => setTimeout(r, 900));
    out({ type: 'result', session_id: sid, is_error: text.includes('LOI'), result: 'xong' });
  } })();
  return { async *[Symbol.asyncIterator]() { while (!end) { while (box.length) yield box.shift(); await new Promise(r => { push = r; }); } },
    initializationResult: async () => ({ pid: 1, models: [], commands: [], account: {} }), setPermissionMode: async mode => ({ mode }), applyFlagSettings: async () => {}, setMcpServers: async () => {}, close() { end = true; push?.(); } };
}
export const getSessionInfo = async () => null, getSessionMessages = async () => [], renameSession = async () => {};
`;

test('đọc từ tiến trình nền thật', { skip: !FROM && 'cần NAHCENTER=<folder nahcenter>' }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nah-')), data = path.join(root, 'data'), nah = path.join(root, 'nahcenter'), web = path.join(root, 'web'), api = path.join(root, 'api');
  for (const d of [data, web, api]) fs.mkdirSync(d); fs.cpSync(path.join(FROM, 'src'), path.join(nah, 'src'), { recursive: true }); fs.cpSync(path.join(FROM, 'bin'), path.join(nah, 'bin'), { recursive: true });
  const sdk = path.join(nah, 'node_modules', '@anthropic-ai', 'claude-agent-sdk'); fs.mkdirSync(sdk, { recursive: true });
  fs.writeFileSync(path.join(sdk, 'package.json'), '{"name":"@anthropic-ai/claude-agent-sdk","type":"module","main":"index.js"}'); fs.writeFileSync(path.join(sdk, 'index.js'), FAKE);
  const save = chats => fs.writeFileSync(path.join(data, 'state.json'), JSON.stringify({ projects: [{ id: '1', path: web, name: 'web', chats }, { id: '2', path: api, name: 'api', chats: [] }] })); save([]);
  const host = spawn(process.execPath, [path.join(nah, 'src', 'host.js'), data, 'thu'], { env: { ...process.env, HOME: root, NAH_LANG: 'vi' }, stdio: 'ignore' });
  const center = require('../src/center')({ dir: data }), look = require('../src/look')();
  const see = async () => { const g = await center.read(); return g && look(g); }, of = async n => (await see())?.projects.find(p => p.name === n);
  let app;
  t.after(() => { center.close(); app?.destroy(); host.kill(); fs.rmSync(root, { recursive: true, force: true }); });

  // đóng vai app Nah Center
  const info = await until(() => { try { return JSON.parse(fs.readFileSync(path.join(data, 'host.json'), 'utf8')); } catch { return null; } }, 'host.json');
  app = net.connect(info.pipe); let n = 0, buf = '', cut = false; const wait = new Map(); app.setEncoding('utf8'); app.on('error', () => {}); app.on('close', () => { cut = true; });
  app.on('data', d => { buf += d; for (let i; (i = buf.indexOf('\n')) >= 0;) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); if (m.hi) wait.get('hi')(); else wait.get(m.n)?.(m); } });
  await new Promise(r => { wait.set('hi', r); app.write(JSON.stringify({ token: info.token, lang: 'vi' }) + '\n'); });
  const call = (call, ...args) => new Promise(r => { const id = ++n; wait.set(id, r); app.write(JSON.stringify({ n: id, call, args }) + '\n'); });
  fs.writeFileSync(path.join(data, 'pid'), String(process.pid));

  assert.equal((await see()).center, 'open'); assert.equal((await of('web')).state, 'idle');
  assert.ok((await call('chat:start', { id: 't1', cwd: web })).ok.ok); assert.ok((await call('chat:start', { id: 't2', cwd: api })).ok.ok);
  await see(); assert.equal((await of('web')).state, 'idle', 'phiên mở mà chưa làm gì thì chưa phải đang chạy');

  await call('chat:send', 't1', { uuid: 'u1', text: 'CHAY' }); assert.equal((await until(async () => { const p = await of('web'); return p.state === 'run' && p; }, 'đang chạy')).sessions[0].since > 0, true);
  const who = (await call('host:who')).ok.live[0].sid; save([{ sid: who, title: 'Sửa giỏ hàng' }]);
  const done = await until(async () => { const p = await of('web'); return p.state === 'done' && p; }, 'xong'); assert.equal(done.sessions[0].title, 'Sửa giỏ hàng');

  await call('chat:send', 't2', { uuid: 'u2', text: 'HOI' }); const ask = await until(async () => { const p = await of('api'); return p.state === 'need' && p; }, 'cần bạn');
  const patched = fs.readFileSync(path.join(FROM, 'src', 'host.js'), 'utf8').includes("'host:look'"); assert.equal(ask.sessions[0].ask, patched ? 'Xin phép chạy lệnh' : 'Đang chờ bạn trả lời');
  assert.equal(JSON.stringify(await center.read()).includes('BI-MAT'), false, 'nội dung câu lệnh không đi qua Satellite');
  await call('chat:answer', 't2', 'r1', { allow: true }); await until(async () => (await of('api')).state !== 'need', 'hết chờ');

  await call('chat:send', 't1', { uuid: 'u3', text: 'LOI' }); await until(async () => (await of('web')).state === 'run', 'chạy lại');
  const bad = await until(async () => { const p = await of('web'); return p.state === 'done' && p; }, 'dừng vì lỗi'); assert.equal(bad.sessions[0].bad, patched);
  assert.equal(cut, false, 'app không bị ngắt khi Satellite nối vào');

  // tắt app lúc đang làm: phiên chạy ngầm, xong thì tiến trình nền tự thoát dù Satellite vẫn nối
  await call('chat:send', 't1', { uuid: 'u4', text: 'CHAY' }); app.destroy(); fs.rmSync(path.join(data, 'pid'));
  assert.equal((await until(async () => { const r = await see(); return r?.center === 'background' && r; }, 'chạy ngầm')).projects[0].state, 'run');
  const code = await Promise.race([new Promise(r => host.once('exit', r)), W(12000).then(() => 'chưa thoát')]); assert.equal(code, 0);
  const last = await until(async () => { const r = await see(); return r?.center === 'closed' && r; }, 'đã tắt'); assert.equal(last.projects[0].state, 'done');
  assert.ok(fs.existsSync(path.join(data, 'done.json')), 'Satellite không được xóa ghi chú dành cho app');
});
