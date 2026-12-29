// Chương trình tailscale giả, trả đúng dạng JSON theo ipn.ServeConfig trong mã nguồn Tailscale
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
test('nhận ra từng bước nối', { skip: process.platform === 'win32' && 'bản giả là script của Linux' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ts-')), exe = path.join(dir, 'tailscale'); process.env.SAT_TAILSCALE = exe; const route = require('../src/tailscale');
  const as = (me, sv) => { fs.writeFileSync(exe, `#!/bin/sh\nif [ "$1" = serve ]; then echo '${JSON.stringify(sv)}'; else echo '${JSON.stringify(me)}'; fi\n`, { mode: 0o755 }); return route(4874); }, on = { BackendState: 'Running' }, at = 'may.tail1.ts.net:443', web = p => ({ TCP: { 443: { HTTPS: true } }, Web: { [at]: { Handlers: { '/': { Proxy: p } } } } });
  try {
    assert.equal((await route(4874)).state, 'missing'); assert.equal((await as({ BackendState: 'NeedsLogin' }, {})).state, 'stopped'); assert.equal((await as(on, {})).state, 'off');
    for (const p of ['http://localhost:4874', 'http://127.0.0.1:4874/', 'localhost:4874']) assert.deepEqual(await as(on, web(p)), { state: 'on', url: 'https://may.tail1.ts.net' });
    for (const p of ['http://localhost:4873', 'http://localhost:48740']) assert.equal((await as(on, web(p))).state, 'off');
    assert.equal((await as(on, { ...web('http://localhost:4874'), AllowFunnel: { [at]: true } })).state, 'public');
    assert.equal((await as(on, { Foreground: { x: web('http://localhost:4874') } })).state, 'on');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
