# Slide Quảng Cáo TV — Tizen

Slideshow ảnh quảng cáo toàn màn hình cho tivi Samsung (Tizen), kèm bảng
tỉ giá vẽ trực tiếp từ số liệu cài trong app. **Chỉ chạy slide ảnh —
không video, không nhạc, không tài khoản.**

Bản Android TV của cùng app này ở repo
[Slide-Quang-Cao-TV](https://github.com/hieuitcz/Slide-Quang-Cao-TV)
(v1.0.2). Hai bản cùng đọc một danh sách ảnh, cùng bảng tỉ giá, cùng
phím điều khiển (chừng nào remote cho phép).

## Chạy như thế nào

- Mở app là tự chạy slide ảnh từ
  `https://raw.githubusercontent.com/hieuitcz/youtube-ads/main/ads.json`
  (cùng file với bản LG và bản Android TV). Sửa file đó là đổi ảnh —
  tivi tự tải lại sau tối đa 30 phút, không cần cài lại app.
- 10 giây/ảnh, chuyển ảnh mờ dần 1 giây, tải trước ảnh kế.
- 2 ảnh dự phòng nhúng sẵn trong app nên mở app là có ảnh ngay, kể cả
  mất mạng. Tải danh sách không được thì hiện lỗi to giữa màn hình kèm
  đếm ngược thử lại sau 60 giây — không bao giờ đen xì im lặng.
- Mỗi vòng slide, sau ảnh quảng cáo cuối cùng, hiện 1 slide **BẢNG TỶ GIÁ**
  vẽ trực tiếp: EUR / USD / GBP, cột MUA (WE BUY) / BÁN (WE SELL).

## Cài tỉ giá trong app

Mỗi tivi đặt giá riêng 1 lần, giá lưu ngay trên tivi đó
(localStorage). Mở Cài đặt bằng **nút XANH** trên remote hoặc **giữ OK
~0,7 giây**. Trong Cài đặt: ↑ ↓ chọn dòng (tên cửa hàng, rồi EUR/USD/GBP
mua/bán), ← → chỉnh giá từng 0,1 hoặc đổi tên cửa hàng, OK hoặc BACK lưu
và quay lại. Giá mặc định: EUR 22/27, USD 19/25, GBP 24/29 (như app
Đổi tiền). Tên cửa hàng chọn từ danh sách 12 cửa hàng có sẵn.

## Remote

| Phím | Tác dụng |
|---|---|
| ← → | Ảnh trước / ảnh sau (qua cả slide bảng giá, quay vòng) |
| OK (bấm nhanh) | Tạm dừng / chạy tiếp |
| XANH, hoặc giữ OK ~0,7s | Mở Cài đặt tỉ giá |
| BACK 1 lần | Hiện "Nhấn BACK lần nữa để thoát" |
| BACK 2 lần | Thoát app |

## Cài lên tivi

File `.wgt` trong repo này **chưa ký** — chứng chỉ distributor của
Samsung gắn với TV của anh nên không ai ký hộ được. Xem
[INSTALL.md](INSTALL.md): bật Developer Mode trên TV (Apps → gõ 12345),
tạo chứng chỉ trong Tizen Studio, ký rồi cài bằng `sdb`/`tizen install`.
Test nhanh không cần cài: host thư mục `app/` rồi mở bằng trình duyệt
Internet trên TV (xem INSTALL.md mục A).

## Build & test (không cần tivi)

```sh
sh tools/run-tests.sh   # node tests: util + slideshow state machine
sh tools/build-wgt.sh   # chạy test rồi đóng gói dist/SlideQuangCaoTV-Tizen.wgt (chưa ký)
```

Kiến trúc và quyết định thiết kế: xem [DESIGN.md](DESIGN.md).
