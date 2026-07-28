# Hướng dẫn cài CMS Player trên Windows (không chứng thư số)

Tài liệu gửi cho khách hàng / kỹ thuật viên tại chỗ. App chưa ký bằng chứng thư
thương mại nên Windows có thể cảnh báo lần **chạy file cài đặt đầu tiên** — đây
là bình thường, **không phải virus**.

---

## Cách 1 — Cài đặt (khuyến nghị cho màn hình quảng cáo)

1. Copy file **`CMS-Player-Setup-x64.exe`** vào máy player.
2. Double-click file cài đặt.
3. Nếu thấy **"Windows protected your PC"** / **"Microsoft Defender SmartScreen"**:
   - Bấm **More info** (Thông tin thêm)
   - Bấm **Run anyway** (Vẫn chạy)
4. Làm theo trình cài → **Next** → chọn thư mục (mặc định) → **Install**.
5. Bật **Launch CMS Player** khi cài xong → **Finish**.

### Cấu hình server lần đầu

1. Nhấn **`Ctrl + Alt + Shift + S`**
2. Nhập mã PIN: **`246813`**
3. Điền địa chỉ API (ví dụ):  
   **`https://cms-api-production-a297.up.railway.app`**  
   (dùng **https**, không dùng http)
4. Bấm **Lưu và khởi động lại**
5. Ghi **mã 6 số** trên màn hình → vào CMS Admin → **Thiết bị → Ghép nối**

### Tự bật khi mở máy

1. `Win + R` → gõ **`netplwiz`** → Enter
2. Bỏ chọn *Users must enter a user name and password* → OK → nhập mật khẩu Windows
3. **Settings → System → Power** → Screen và Sleep: **Never**
4. App tự đăng ký khởi động cùng Windows sau lần chạy đầu

---

## Cách 2 — Portable (chạy không cài)

Dùng khi thử nhanh hoặc không muốn cài vào Program Files.

1. Tạo thư mục cố định, ví dụ: **`C:\CMSPlayer`**
2. Copy file **`CMS-Player-Portable-x64.exe`** vào thư mục đó (đừng để trên Desktop hay Downloads)
3. Double-click → nếu SmartScreen cảnh báo: **More info → Run anyway** (như trên)
4. Cấu hình server: **`Ctrl + Alt + Shift + S`** → PIN **`246813`** → lưu URL API

### Tự bật (portable)

- Sau lần chạy đầu, app cố gắng tự đăng ký khởi động cùng Windows.
- Nếu không tự bật: tạo shortcut tới `C:\CMSPlayer\CMS Player-Portable-….exe`  
  → copy shortcut vào **`shell:startup`** (`Win + R` → gõ `shell:startup` → Enter).

---

## Cập nhật phiên bản mới

- **Installer:** chạy file Setup bản mới, cài đè. SmartScreen có thể hỏi lại **một lần**.
- **Portable:** thay file `.exe` trong `C:\CMSPlayer\`, giữ nguyên cấu hình trong  
  `%LocalAppData%\CMS Player\`.

**Quan trọng:** Chỉ gửi file `.exe` — **không** copy thư mục `%AppData%\CMS Player`
hay `%LocalAppData%\CMS Player` sang máy khác (đó là dữ liệu ghép nối thiết bị cũ).

---

## Thoát app (kỹ thuật viên)

Nhấn **`Ctrl + Alt + Shift + Q`** khi app đang chạy kiosk.

---

## Liên hệ hỗ trợ

Ghi lại: phiên bản app, địa chỉ API đã cấu hình, ảnh màn hình lỗi (nếu có).
