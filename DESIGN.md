# Thiết kế — Slide Quảng Cáo TV (Tizen)

Bản Tizen của app Slide Quảng Cáo TV (bản Android TV v1.0.2). Hành vi
giống hệt bản Android, chỉ khác lớp phím bấm và lớp thoát app — vì
Tizen không có Activity/Kotlin làm trung gian, mọi thứ xử lý trong JS.

## Cấu trúc

```
app/
  config.xml          id com.hieule.slidequangcaotv, version 1.0.0
  index.html          chỉ 2 div #prompt / #error, nạp util.js + app.js
  icon.png            icon slide ảnh (chung với bản Android TV)
  css/style.css       overlay, bảng tỉ giá, panel cài đặt, prompt/error
  js/util.js          hàm thuần: parseImageList, rates, tên cửa hàng, storage
  js/app.js           toàn bộ state machine (slideshow + bảng giá + cài đặt)
  img/fallback-1.jpg  ảnh dự phòng 1 (nhúng sẵn, không bao giờ đen màn hình)
  img/fallback-2.jpg  ảnh dự phòng 2
tools/build-wgt.sh    chạy test, kiểm tra không có code video/nhạc, đóng .wgt
tools/run-tests.sh    node tests/util.test.js + tests/slideshow.test.js
tests/                Node, DOM stub + đồng hồ ảo (không cần tivi/trình duyệt)
```

## State machine (app.js)

- `images`: danh sách ảnh đang chạy. Khởi động = 2 ảnh dự phòng, fetch
  `ads.json` thành công thì thay bằng danh sách từ xa, về lại ảnh đầu.
- `index`: slide hiện tại, 0..`slideTotal()-1`; `slideTotal()` =
  `images.length + 1` (ảnh + 1 slide bảng giá cuối mỗi vòng).
- `showSlide(i)`: ảnh thì crossfade 2 thẻ `<img>` (1 giây); bảng giá thì
  ẩn cả 2 ảnh, vẽ lại bảng từ `rates` + `storeName` rồi hiện lên.
- `scheduleNext()`: hẹn 10 giây sau `advance(1)`; dừng khi `paused`
  hoặc `settingsOpen`; luôn `preload()` ảnh kế.
- `fetchList(force)`: tải `ads.json` (timeout 10 giây), tối đa 30 phút
  một lần khi đang chạy tốt, thử lại sau 60 giây khi lỗi. Lỗi/rỗng thì
  giữ ảnh cũ; chưa từng tải được lần nào thì hiện lỗi to + đếm ngược
  thử lại (chuỗi `setTimeout`, không `setInterval`).
- Tỉ giá + tên cửa hàng: `localStorage` (`slidequangcaotv.rates.v1`,
  `slidequangcaotv.store.v1`), đọc qua `loadRates`/`loadStoreName`
  (giá trị rác → mặc định, số ngoài khoảng → kẹp 0–999.9). Lưu ngay
  mỗi lần chỉnh, mất điện cũng không mất.

## Phím Tizen

- Mã phím: BACK (RETURN) = 10009, XANH = 406, ĐỎ = 403, VÀNG = 405,
  media = 415/19/10252/10232/10233. `KEY.SETTINGS` = XANH (406).
- Phím màu/media chỉ tới được app khi đã đăng ký qua
  `tizen.tvinputdevice.registerKeyBatch` — `registerTizenKeys()` làm
  việc này lúc khởi động và tra mã thực tế bằng `getKey()` (phòng
  trường hợp model tivi khác mã chuẩn). Cần quyền `tv.inputdevice`
  trong config.xml.
- BACK chỉ tới được app khi config.xml có `hwkey-event="enable"`;
  không có nó thì BACK thoát app ngay, không qua được màn xác nhận.
- Thoát: BACK 1 lần hiện "Nhấn BACK lần nữa để thoát" (3 giây tự tắt),
  BACK 2 lần gọi `tizen.application.getCurrentApplication().exit()`.

## Giữ OK mở Cài đặt (long-press trong JS)

Bản Android phát hiện giữ OK ở Kotlin (OkPressTracker). Tizen không có
helper này nên app.js tự làm bằng keydown/keyup + timer 0,7 giây:

- keydown OK: nếu chưa có timer thì hẹn 0,7 giây. Hết 0,7 giây mà chưa
  thả phím → mở Cài đặt, đặt `okHeld = true`.
- keyup OK: nếu timer còn chạy → bấm nhanh → tạm dừng/chạy tiếp. Nếu
  vừa giữ xong (`okLongPress`) → không làm gì.
- `okHeld` chặn các keydown OK lặp lại từ phím đang giữ: không có nó,
  keydown lặp đầu tiên sau khi Cài đặt mở sẽ đóng Cài đặt ngay lập tức.
  `okHeld` chỉ tắt khi thả phím (keyup).
- Trong Cài đặt, OK (bấm nhanh) đóng và lưu; XANH đóng/mở; BACK đóng.
  BACK trong Cài đặt không kích hoạt màn xác nhận thoát.

## Vì sao không dùng chung code với bản Android

- Bản Android cần `android.js` (cầu nối Activity → `window.__slideKey`)
  và `SlideBridge.exitApp`; Tizen nhận keydown/keyup thật trực tiếp từ
  document và thoát bằng `tizen.application`. Giữ 2 file app.js riêng
  rẻ hơn là gánh 2 cầu nối trong 1 file.
- `util.js` và `style.css` thì giống hệt nhau (copy từ bản Android);
  chỉ sửa comment đầu file cho đúng nền tảng.

## Test

`tests/util.test.js`: hàm thuần (parse list, rates, store, storage).
`tests/slideshow.test.js`: nạp app thật trong Node (vm) với DOM stub +
đồng hồ ảo, lái state machine bằng keydown/keyup thật: ảnh dự phòng
hiện ngay, fetch lỗi → lỗi to + đếm ngược, 10 giây đổi ảnh, LEFT/RIGHT
qua bảng giá có quay vòng, OK bấm nhanh tạm dừng, giữ OK mở Cài đặt,
XANH mở Cài đặt, chỉnh giá ±0,1, đổi tên cửa hàng, lưu localStorage,
BACK 2 lần thoát qua `tizen.application`, refresh 30 phút lỗi giữ ảnh
cũ / thành công đổi danh sách. Test còn quét file app không chứa code
video/nhạc (`youtube.com`, `iframe_api`, `YT.Player`, `music.json`).

## Chưa kiểm chứng (không có tivi Samsung ở đây)

- Chạy thật trên UE32H5002: ảnh hiện, remote XANH/giữ OK, localStorage
  giữ giá sau khi tắt/mở app, screensaver có chen ngang không, app có
  hiện trong Apps sau khi cài không.
- Hành vi repeat keydown của remote Samsung khi giữ OK (test chỉ mô
  phỏng 1 lần keydown lặp; timer 0,7 giây không phụ thuộc vào repeat).
