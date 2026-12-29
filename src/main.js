#!/usr/bin/env node
// node src/main.js          chạy Nah Satellite
// node src/main.js --mau    chạy với dữ liệu mẫu, không đọc gì từ Nah Center
// Thêm --khong-mo để không tự mở cửa sổ.
const path = require('path'), os = require('os'), { spawn } = require('child_process');
const sample = process.argv.includes('--mau'), WIN = process.platform === 'win32';
const PORT = Number(process.env.SAT_PORT) || 4873, REMOTE = Number(process.env.SAT_REMOTE_PORT) || 4874, EVERY = 2000;
const OWN = process.env.SAT_DATA || path.join(process.env.APPDATA || process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'nah-satellite');

if (process.env.WSL_DISTRO_NAME && !sample && !process.env.NAH_DATA) {
  console.error('Nah Center chạy ở phía Windows, nên Satellite cũng phải chạy ở đó. Trong Windows, mở file "Nah Satellite.cmd".');
  process.exit(1);
}
const url = `http://localhost:${PORT}`;
function open() {
  if (process.argv.includes('--khong-mo') || !WIN) return;
  // Edge có sẵn trên Windows, chế độ --app mở thành một cửa sổ riêng như app
  spawn('cmd', ['/c', 'start', '', 'msedge', `--app=${url}`], { stdio: 'ignore', windowsHide: true }).on('error', () => {});
}

(async () => {
  const push = require('./push')(OWN), route = require('./tailscale'); let now, stop = () => {}, srv;
  if (sample) now = require('./sample');
  else {
    const center = require('./center')({ dir: process.env.NAH_DATA || undefined }), look = require('./look')(), step = require('./alerts')(a => srv?.tell(a));
    let last = look({ found: false }), timer = null;
    const turn = async () => { try { const got = await center.read(); if (got) { last = look(got); step(look.watch); } } catch (e) { console.error('Chưa đọc được Nah Center:', e.message); } timer = setTimeout(turn, EVERY); };
    await turn(); now = () => last; stop = () => { clearTimeout(timer); center.close(); };
  }
  srv = require('./server')({ look: now, dir: OWN, port: PORT, remotePort: REMOTE, push, route, sample });
  try { await srv.start(); }
  catch (e) {
    stop(); if (e.code !== 'EADDRINUSE') throw e;
    console.log(`Cổng ${e.port} đang được dùng, có thể Nah Satellite đã chạy sẵn. Mở lại cửa sổ của nó: ${url}`); return open();
  }
  console.log(`Nah Satellite đang chạy${sample ? ' với dữ liệu mẫu' : ''}.\n  Máy này:        ${url}\n  Thiết bị khác:  qua Tailscale, cổng ${REMOTE} (xem README)\nĐóng cửa sổ này là tắt Satellite. Nah Center không bị ảnh hưởng.`);
  open();
  for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { stop(); srv.stop(); process.exit(0); });
})().catch(e => { console.error('Nah Satellite không chạy được:', e.message); process.exit(1); });
