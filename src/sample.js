// Dữ liệu mẫu, tên project và phiên đều là bịa. Trang luôn ghi "Dữ liệu mẫu" khi chạy kiểu này.
const min = 60e3, t0 = Date.now();
module.exports = () => ({
  at: Date.now(), center: 'open', linked: true, terms: true, projects: [
    { n: 1, name: 'cua-hang-web', place: 'Ubuntu', state: 'run', last: '', sessions: [{ state: 'run', title: 'Sửa tổng tiền giỏ hàng', ai: 'Claude', ask: '', since: t0 - 12 * min, end: 0, bad: false }, { state: 'run', title: 'Viết test cho giỏ hàng', ai: 'ChatGPT', ask: '', since: t0 - 3 * min, end: 0, bad: false }, { state: 'run', title: 'npm run dev', ai: 'Terminal', ask: '', since: 0, end: 0, bad: false }] },
    { n: 2, name: 'api-dat-lich', place: 'Ubuntu', state: 'need', last: '', sessions: [{ state: 'need', title: 'Đổi cách lưu lịch hẹn', ai: 'Claude', ask: 'Xin phép chạy lệnh', since: t0 - 26 * min, end: 0, bad: false }] },
    { n: 3, name: 'trang-tai-lieu', place: '', state: 'done', last: '', sessions: [{ state: 'done', title: 'Sắp lại mục lục', ai: 'Gemini', ask: '', since: 0, end: t0 - 4 * min, bad: false }] },
    { n: 4, name: 'app-ghi-chu', place: '', state: 'idle', last: 'Thêm chế độ tối', terms: 1, sessions: [] },
    { n: 5, name: 'xu-ly-anh', place: 'Ubuntu', state: 'idle', last: 'Lọc ảnh mờ', sessions: [{ state: 'idle', title: 'Lọc ảnh mờ', ai: 'Claude', ask: '', since: 0, end: t0 - 95 * min, bad: false }] },
  ],
});
