// Đọc trạng thái từ Nah Center. Chỉ đọc: không ghi file nào của nó, không gửi lệnh nào làm thay đổi phiên.
// - state.json: danh sách project và các tab phiên đã lưu.
// - Tiến trình nền (host.js của Nah Center): phiên nào đang làm, phiên nào đang đợi. Nối kiểu "peek", nên app đang mở không bị ngắt.
// - done.json: phiên chạy xong lúc app đang tắt.
// - tabs.json: có khi Nah Center mang bản vá của Satellite. Trạng thái từng tab, kể cả terminal, đúng như cột trái của app.
const net = require('net'), fs = require('fs'), path = require('path'), os = require('os');

const defaultDir = () => path.join(process.env.APPDATA || process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'nahcenter');
const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const alive = pid => { if (!pid) return false; try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

// Hai câu hỏi duy nhất Satellite được gửi. Cùng đường ống đó còn có lệnh dừng phiên, nên mọi tên khác bị chặn ngay ở đây.
const ASK = new Set(['host:look', 'host:who']);

function dial(info) {
  return new Promise(done => {
    const sock = net.connect(info.pipe), wait = new Map();
    let n = 0, buf = '', up = false;
    const late = setTimeout(() => sock.destroy(), 4000);
    const link = {
      pid: info.pid, get open() { return up && !sock.destroyed; }, close: () => sock.destroy(),
      ask: call => new Promise((yes, no) => {
        if (!ASK.has(call)) return no(new Error(`Satellite không gửi lệnh ${call}`));
        if (sock.destroyed) return no(new Error('mất nối'));
        const id = ++n, t = setTimeout(() => { wait.delete(id); no(new Error('không trả lời')); sock.destroy(); }, 5000);
        wait.set(id, { yes, no, t }); sock.write(JSON.stringify({ n: id, call, args: [] }) + '\n');
      }),
    };
    sock.setEncoding('utf8'); sock.on('error', () => {});
    // peek phải luôn có: thiếu nó thì tiến trình nền tưởng đây là app và ngắt app thật ra
    sock.on('connect', () => sock.write(JSON.stringify({ token: info.token, peek: true }) + '\n'));
    sock.on('data', d => {
      buf += d;
      for (let i; (i = buf.indexOf('\n')) >= 0;) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        let m; try { m = JSON.parse(line); } catch { continue; }
        if (m.hi) { up = true; clearTimeout(late); done(link); continue; }
        const w = wait.get(m.n); if (!w) continue;
        wait.delete(m.n); clearTimeout(w.t); 'no' in m ? w.no(Object.assign(new Error(m.no), { refused: true })) : w.yes(m.ok);
      }
    });
    sock.on('close', () => { clearTimeout(late); for (const w of wait.values()) { clearTimeout(w.t); w.no(new Error('mất nối')); } wait.clear(); if (!up) done(null); });
  });
}

module.exports = function center({ dir = defaultDir() } = {}) {
  const file = n => path.join(dir, n), links = new Map();

  // host.json: tiến trình nền hiện tại. host-cu.json: bản cũ còn chạy nốt vài phiên sau khi Nah Center cập nhật.
  // Trả null khi không có tiến trình nền nào, undefined khi đang nối mà hỏi không được (lượt này bỏ qua, giữ nguyên những gì đang hiện).
  async function sessions(name) {
    const info = readJson(file(name)); if (!info?.pipe || !info.token) { links.get(name)?.close(); links.delete(name); return null; }
    let l = links.get(name);
    if (!l?.open || l.pid !== info.pid) { l?.close(); l = await dial(info); if (!l) { links.delete(name); return null; } links.set(name, l); }
    // Nah Center có bản vá thì trả lời host:look, đủ giờ bắt đầu và loại câu hỏi; chưa có thì dùng host:who
    if (l.look !== false) try { const r = await l.ask('host:look'); l.look = true; return r; } catch (e) { if (!e.refused) return undefined; l.look = false; }
    try { return (await l.ask('host:who')).live.map(s => ({ sid: s.sid || s.id, cwd: s.cwd, title: s.title, asks: Array(s.asks).fill(''), busy: true })); } catch { return undefined; }
  }

  return {
    dir,
    async read() {
      const state = readJson(file('state.json')); if (!state) return { found: false };
      const [now, old] = await Promise.all([sessions('host.json'), sessions('host-cu.json')]);
      if (now === undefined || old === undefined) return null;
      const pid = readJson(file('pid')), app = alive(pid), tabs = readJson(file('tabs.json'));
      return { found: true, state, app, tabs: app && tabs?.pid === pid ? tabs.projects : null, linked: !!(now || old), live: [...(now || []), ...(old || [])], done: readJson(file('done.json')) || [] };
    },
    close() { for (const l of links.values()) l.close(); links.clear(); },
  };
};
module.exports.defaultDir = defaultDir;
