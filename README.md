# Nah Satellite

Xem mọi project trong [Nah Center](https://github.com/nhatanhnay/nahcenter) từ điện thoại và laptop: project nào cần bạn, đang chạy, vừa xong. Điện thoại báo khi có project chờ bạn. Chỉ để xem, không trả lời hay dừng phiên được.

Một app web dùng chung, cài được lên cả Android lẫn Windows và mở thành cửa sổ riêng như app thường.

## Chạy trên máy có Nah Center

1. Chép folder này vào máy Windows đang chạy Nah Center.
2. Mở `Nah Satellite.cmd`. Một cửa sổ app hiện ra; cửa sổ đen phía sau là Satellite đang chạy, đóng nó là tắt.

Có Node.js 20 trở lên thì dùng Node.js, không có thì dùng chính file của Nah Center bản cài sẵn. Không phải cài thư viện nào.

Muốn ghim vào taskbar: mở <http://localhost:4873> bằng Edge hoặc Chrome, vào menu của trình duyệt, chọn cài trang này thành app.

Muốn Satellite tự chạy cùng Windows: nhấn Win+R, gõ `shell:startup`, đặt một lối tắt của `Nah Satellite.cmd` vào đó.

Xem thử với dữ liệu mẫu: `node src/main.js --mau`

## Nối điện thoại, hoặc một laptop khác

Bấm **Thêm thiết bị** trong cửa sổ Satellite. Nó tự xem máy đang thiếu bước nào và chỉ đúng bước đó:

1. Cài [Tailscale](https://tailscale.com/download) trên máy này và trên điện thoại, đăng nhập cùng một tài khoản. Đây là mạng riêng chỉ có các thiết bị của bạn.
2. Chạy một lần trong terminal của Windows (có nút chép):

   ```
   tailscale serve --bg localhost:4874
   ```

   Lần đầu nó có thể đưa một link để bạn đồng ý bật HTTPS. Tên máy sẽ nằm trong sổ chứng chỉ công khai, nên đổi tên máy trong Tailscale trước nếu tên đó riêng tư. Đường nối tự có lại sau khi khởi động máy.
3. Quét mã QR hiện ra bằng điện thoại. Quét là ghép xong, không phải gõ gì.
4. Trong menu của Chrome, chọn cài ứng dụng hoặc thêm vào màn hình chính.

Không quét được thì mở địa chỉ dưới mã QR rồi nhập mã 6 số. Laptop khác cũng làm vậy.

Đúng là cổng **4874**, không phải 4873: cổng 4873 chỉ dành cho chính máy đó và từ chối mọi thứ được chuyển từ ngoài vào. Đừng dùng `tailscale funnel`, vì lệnh đó đưa trang ra internet; lỡ bật thì cửa sổ Thêm thiết bị sẽ cảnh báo.

Tắt đường nối: `tailscale serve reset` (xóa mọi cấu hình serve của máy).

## Thông báo

Mỗi thiết bị tự bật tắt trong nút **Thông báo**, mặc định là tắt:

| Loại | Báo khi |
|---|---|
| Project cần bạn | Phiên xin phép hoặc hỏi, và quá 15 giây bạn chưa trả lời |
| Phiên vừa xong | Lượt chạy từ 1 phút trở lên đã xong; hết limit và dừng vì lỗi thì lượt ngắn cũng báo |

- Nội dung chỉ có tên project, bên nào (Claude, ChatGPT, Gemini, terminal) và loại việc, như "web cần bạn, Claude: Xin phép chạy lệnh". Không có tên phiên, câu lệnh hay hội thoại.
- Thông báo đi qua máy chủ của hãng làm trình duyệt: Google với Chrome, Microsoft với Edge. Nội dung được mã hóa trên máy tính bằng khóa của thiết bị nhận, nên hãng không đọc được. Hãng biết thiết bị nào nhận, lúc nào và tin dài bao nhiêu.
- Trên Android, thông báo tới cả khi đã đóng app, và không cần Tailscale đang bật; bấm vào để xem thì cần. Trên Windows, trình duyệt phải còn chạy, kể cả chạy ngầm.
- Nah Center đang mở thì đã tự báo trên máy của nó. Bật thông báo của Satellite trên chính máy đó chỉ có ích khi bạn hay tắt Nah Center để phiên chạy ngầm.

## Cần để ý

- Máy chạy Nah Center phải bật, không ngủ, và Satellite phải đang chạy.
- Gói Personal của Tailscale miễn phí nhưng chỉ dành cho việc phi thương mại, theo [trang giá của họ](https://tailscale.com/pricing).
- Nah Center đang mở mà mọi project đều nằm ở "Không có gì mới" dù có phiên đang chạy: có thể Nah Center không mở được tiến trình nền, lúc đó Satellite không thấy phiên.

## Bản vá nhỏ cho Nah Center

Không bắt buộc, nhưng có thì Satellite thấy đủ hơn:

| | Chưa vá | Đã vá |
|---|---|---|
| Phiên Claude, ChatGPT, Gemini đang chạy, đang đợi bạn, hết limit | Có | Có |
| Terminal | Không | Có, trạng thái như cột trái của Nah Center |
| Đang xin phép việc gì | Chỉ biết là đang đợi | Chạy lệnh, sửa file, câu hỏi... |
| Đã chạy bao lâu | Khi Satellite thấy lúc bắt đầu | Luôn có |
| Dừng vì lỗi hay xong bình thường | Không phân biệt | Phân biệt |
| Đã xem trong Nah Center thì thôi báo xong | Không, tự ẩn sau 30 phút | Có |

`nah-center/satellite.patch` sửa bốn file: `src/host.js` thêm một câu hỏi chỉ đọc; `src/app.js`, `src/preload.js` và `src/main.js` ghi tên và trạng thái các tab ra `tabs.json` cạnh `state.json`, chỉ khi có thay đổi. Không có nội dung tab.

```
git apply <đường dẫn tới>/nah-center/satellite.patch
```

Folder nahcenter có sửa tay thì app không tự cập nhật, nên cách gọn nhất là đưa bản vá này vào repo nahcenter.

Giờ chỉ hiện khi biết chắc. Phiên đã chạy từ trước mà không biết lúc bắt đầu thì chỉ ghi "Đang chạy". Riêng trạng thái terminal là Nah Center đoán từ chữ in ra.

## An toàn

- Cả hai cổng chỉ nghe trên 127.0.0.1.
- Thiết bị từ xa phải ghép bằng mã 6 số, dùng một lần, hết hạn sau 5 phút, sai 5 lần là hủy. Mã QR chứa đúng mã đó. Gỡ thiết bị trong **Thêm thiết bị**, gỡ là hết xem và hết thông báo.
- Trang hiện tên project, tên phiên và tên tab terminal. Không có nội dung hội thoại, đường dẫn folder, hay chữ trong terminal.
- Satellite chỉ gửi hai câu hỏi tới Nah Center (`host:look`, `host:who`), mọi lệnh khác bị chặn trong mã. Nó không ghi file nào của Nah Center. Khóa đường ống của Nah Center không bao giờ rời khỏi máy.
- Satellite chỉ gọi ra ngoài tới máy chủ thông báo của Google, Microsoft, Mozilla, Apple, và chỉ khi bạn bật thông báo. Với Tailscale, nó chỉ hỏi trạng thái, không đổi cài đặt nào.
- Khóa của thiết bị (lưu dạng băm) và khóa ký thông báo nằm ở `%APPDATA%\nah-satellite`.

## Thử

```
npm test
```

Thử với tiến trình nền thật của Nah Center: đặt biến `NAHCENTER` là folder nahcenter rồi chạy lệnh trên.
