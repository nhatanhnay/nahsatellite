// Chỉ hỏi Tailscale xem đường nối đã có chưa, để chỉ đúng bước còn thiếu. Không bật, tắt hay đổi gì.
const fs = require('fs'), path = require('path'), { execFile } = require('child_process');
const EXE = process.env.SAT_TAILSCALE || [process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'Tailscale', 'tailscale.exe')].find(f => f && fs.existsSync(f)) || 'tailscale';
const ask = (...a) => new Promise(ok => execFile(EXE, [...a, '--json'], { timeout: 6000, windowsHide: true, maxBuffer: 8e6 }, (e, out) => { if (e?.code === 'ENOENT') return ok({ missing: true }); try { ok({ json: JSON.parse(out) || {} }); } catch { ok({}); } }));

// { state: missing | stopped | off | on | public, url }
module.exports = async function route(port) {
  const [me, sv] = await Promise.all([ask('status'), ask('serve', 'status')]);
  if (me.missing) return { state: 'missing' };
  if (me.json && me.json.BackendState !== 'Running') return { state: 'stopped' };
  const all = [sv.json, ...Object.values(sv.json?.Foreground || {})].filter(Boolean), ours = new RegExp(`^(https?://)?(localhost|127\\.0\\.0\\.1):${port}/?$|^${port}$`);
  for (const c of all) for (const [at, web] of Object.entries(c.Web || {})) if (ours.test(web?.Handlers?.['/']?.Proxy || '')) {
    const url = 'https://' + at.replace(/:443$/, ''); if (!/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(url)) continue;
    return { state: all.some(x => x.AllowFunnel?.[at]) ? 'public' : 'on', url };
  }
  return { state: 'off' };
};
