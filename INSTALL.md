# Cài đặt Slide Quảng Cáo TV lên Samsung UE32H5002 (Tizen)

Có 2 đường: **A — test nhanh bằng trình duyệt trên TV** (không cần cài
gì, nên làm trước để biết app có chạy không), **B — cài thành app**
(cần Tizen Studio trên máy tính, làm sau khi A chạy ngon).

## Chuẩn bị trước (làm 1 lần)

TV và máy tính cùng một mạng Wi-Fi/LAN. Ghi lại IP của TV: Cài đặt TV →
Hỗ trợ → Giới thiệu về TV này → Địa chỉ IP.

## A. Test nhanh bằng trình duyệt Internet trên TV (không cài đặt)

1. Trên máy tính, host thư mục `app/`:
   ```sh
   cd app
   python3 -m http.server 8000
   ```
2. Trên TV mở app **Internet** (trình duyệt), gõ địa chỉ đó
   (ví dụ `http://<ip-may-tinh>:8000/`).
3. Slide tự chạy. Dùng remote: ← → đổi ảnh, OK tạm dừng, **XANH** hoặc
   **giữ OK ~0,7 giây** mở Cài đặt tỉ giá, BACK 2 lần thoát.
4. Lưu ý: đường này chỉ để test. Trình duyệt không giữ app sau khi
   tắt, và không tự mở khi bật TV. Muốn dùng lâu dài thì cài theo
   đường B.

## B. Cài thành app (.wgt)

### B1. Cài Tizen Studio trên máy tính

1. Tải Tizen Studio tại
   https://developer.samsung.com/smarttv/develop/getting-started/setting-up-sdk/installing-tizen-studio.html
   (cần Java; bản mới nhất 6.x).
2. Mở **Package Manager** trong Tizen Studio, cài **Tizen SDK Tools**
   và **Samsung TV Extensions** (mục Extension SDK).
3. Mở **Certificate Manager** (trong Tizen Studio), tạo 1 profile mới:
   - **Author certificate**: tạo mới (tên, mật khẩu tùy ý — nhớ mật khẩu).
   - **Distributor certificate**: chọn loại **Tizen** (không phải Samsung),
     đăng nhập tài khoản Samsung khi nó hỏi, chọn đúng TV của anh trong
     danh sách DUID (TV phải đang bật và cùng mạng). Chứng chỉ này gắn
     với TV của anh nên không ai ký hộ được — file `.wgt` trong repo này
     vì thế **chưa ký**.

### B2. Bật Developer Mode trên TV

1. Trên TV mở màn **Apps**.
2. Trên remote gõ số **12345** — hiện bảng Developer Mode.
3. Bật **Developer Mode: ON**, nhập **Host PC IP** là IP máy tính của
   anh, bấm OK, tắt TV rồi bật lại (hoặc khởi động lại TV).

### B3. Ký và cài app

Trên máy tính (thư mục `slide-quang-cao-tv-tizen/`):

```sh
# 1. Build file .wgt (chưa ký nếu không có Tizen CLI)
sh tools/build-wgt.sh

# 2. Ký bằng profile đã tạo ở B1 (thay <ten-profile> bằng tên profile)
tizen package -t wgt -s <ten-profile> -- app
# (lệnh này ghi đè file .wgt bằng bản đã ký)

# 3. Kết nối tới TV rồi cài (thay <ip-tv> bằng IP đã ghi ở trên)
sdb connect <ip-tv>
tizen install -n dist/SlideQuangCaoTV-Tizen.wgt -t <ten-tv>
# <ten-tv> là tên thiết bị sdb hiện ra sau lệnh sdb devices
```

Mở app trên TV trong mục Apps (tên "Slide Quảng Cáo TV").

### B4. Cập nhật app sau này

Sửa code → chạy lại `sh tools/build-wgt.sh` → ký lại → `tizen install`
lại (nó ghi đè bản cũ, giữ nguyên Cài đặt tỉ giá trong app). Đổi ảnh
quảng cáo thì **không cần cài lại**: sửa `ads.json` trên GitHub là xong
(app tải lại danh sách sau tối đa 30 phút). Đổi tỉ giá thì mở Cài đặt
trên tivi (XANH hoặc giữ OK), không cần cài lại.

## Cài đặt tỉ giá lần đầu (trên tivi)

1. Mở app, bấm **XANH** (hoặc giữ OK ~0,7 giây) → màn Cài đặt tỉ giá.
2. ↑ ↓ chọn dòng, ← → chỉnh giá từng 0,1 (dòng đầu tiên đổi tên cửa
   hàng). OK hoặc BACK lưu và quay lại slide.
3. Slide bảng giá hiện 1 lần mỗi vòng, sau ảnh quảng cáo cuối cùng.

## Kiểm tra sau khi cài (trên TV thật)

1. Slide ảnh có chạy ngay khi mở app không, có hiện đủ 4 ảnh từ xa không.
2. Bảng tỉ giá có hiện 1 lần mỗi vòng không, giá có đúng như đã đặt không.
3. XANH mở Cài đặt được không; giữ OK ~0,7 giây có mở Cài đặt không
   (bấm OK nhanh chỉ tạm dừng, không mở Cài đặt).
4. Tắt TV rồi bật lại: tỉ giá đã đặt còn không.
5. Tắt Developer Mode rồi khởi động lại TV: app còn không, có mở được không.

## Gỡ app

Trên TV: giữ nút OK trên icon app → Xóa. Hoặc trên máy tính:
`sdb connect <ip-tv>` rồi
`tizen uninstall -p com.hieule.slidequangcaotv -t <ten-tv>`.
Tắt Developer Mode: Apps → 12345 → Developer Mode OFF.
