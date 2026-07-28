# Hướng dẫn triển khai thương mại CMS Signage

Tài liệu này dành cho giai đoạn **đưa hệ thống ra dùng thật**: admin/API/database đã lên Vercel + Railway, bước tiếp theo là build player native (`.exe` / `.apk`), gắn URL production, lắp box, và vận hành OTA.

Chi tiết kỹ thuật sâu về từng nền tảng player nằm ở [DEPLOY-PLAYER.md](./DEPLOY-PLAYER.md). File này là **lộ trình thương mại end-to-end**.

---

## 0. Bạn đang ở đâu trong lộ trình

| Thành phần           | Trạng thái giả định    | Việc còn lại                                                          |
| ---------------------- | --------------------------- | ------------------------------------------------------------------------ |
| `cms-admin`          | Đã deploy Vercel          | Trỏ đúng URL API production (HTTPS)                                   |
| `cms-api`            | Đã deploy Railway         | Migration mới (`app_releases`), Redis, Cloudinary, volume/CDN cho OTA |
| Database (Postgres)    | Đã gắn Railway           | Chạy migration, backup định kỳ                                       |
| Redis                  | Thường quên              | Bắt buộc — API không start nếu Redis chết                          |
| Media (Cloudinary)     | Nên đã cấu hình        | Video/ảnh upload từ admin phải public HTTPS                           |
| `cms-player` web     | Không cần host công khai | Chỉ dùng làm nguồn build vào Electron/Android                       |
| Player Windows`.exe` | **Chưa**             | Build + cài lên PC/mini-PC                                             |
| Player Android`.apk` | **Chưa**             | Build release + cài box + (khuyến nghị) device owner                  |
| OTA cập nhật app     | **Chưa**             | Upload bản phát hành qua admin API + CDN                              |

---

## 1. Kiểm tra backend production trước khi build player

Không build `.exe`/`.apk` cho đến khi các mục dưới đây đều xanh.

### 1.1 URL chuẩn

Ghi rõ 3 URL (thay bằng domain thật của bạn):

```text
ADMIN_URL = https://admin.ten-ban.com          # Vercel
API_URL   = https://api.ten-ban.com            # Railway (hoặc domain custom)
API_BASE  = https://api.ten-ban.com/api        # Player + Admin gọi cái này
```

Yêu cầu:

- Chỉ dùng **HTTPS** cho production (player trên mạng thật thường bị chặn mixed content / cleartext nếu admin HTTPS mà API HTTP).
- `API_BASE` phải kết thúc bằng `/api` (đúng global prefix Nest).

### 1.2 Biến môi trường Railway (`cms-api`) tối thiểu

| Biến                                                    | Bắt buộc   | Ghi chú                                                |
| -------------------------------------------------------- | ------------ | ------------------------------------------------------- |
| `DATABASE_URL` hoặc bộ `TYPEORM_*`                 | Có          | Postgres Railway                                        |
| `TYPEORM_SSL=true`                                     | Thường có | Railway Postgres                                        |
| `JWT_SECRET`                                           | Có          | Chuỗi dài, ngẫu nhiên                               |
| `JWT_DEVICE_SECRET`                                    | Nên có     | Tách secret thiết bị khỏi admin                     |
| `JWT_DEVICE_EXPIRY`                                    | Nên`365d` | Player không bắt login lại liên tục                |
| `REDIS_HOST` / `REDIS_PORT` / `REDIS_PASSWORD`     | Có          | Redis Railway hoặc Upstash                             |
| `CLOUDINARY_CLOUD_NAME` / `API_KEY` / `API_SECRET` | Có          | Upload media + screenshot                               |
| `WEB_FE_URL`                                           | Có          | URL admin Vercel (CORS / link email nếu có)           |
| `NODE_ENV=production`                                  | Có          |                                                         |
| `APP_RELEASE_DIR`                                      | Tuỳ chọn   | Chỉ dùng nếu gắn**volume bền** trên Railway |

### 1.3 Chạy migration production (bắt buộc có bảng OTA)

Trên máy local (hoặc Railway one-off command), trỏ `.env` / biến môi trường vào **DB production**:

```bash
cd cms-api
# Đảm bảo DATABASE_URL / TYPEORM_* trỏ production
npx ts-node -r tsconfig-paths/register ./node_modules/typeorm/cli migration:run -d ./src/typeorm/typeorm.config.ts
```

Migration quan trọng cho player native: `AddAppReleaseTable…` (bảng `app_releases`).

Kiểm tra nhanh:

```sql
SELECT COUNT(*) FROM app_releases;
```

### 1.4 Smoke test API

```powershell
# Health / swagger
Invoke-WebRequest https://api.ten-ban.com/swagger

# Login admin
Invoke-RestMethod https://api.ten-ban.com/api/admin/auth/login `
  -Method POST -ContentType "application/json" `
  -Body '{"username":"admin","password":"<mat-khau-that>"}'
```

Đổi mật khẩu admin mặc định ngay nếu vẫn còn mật khẩu seed (`tudo123@`).

### 1.5 Admin Vercel

Trong project Vercel của `cms-admin`, biến môi trường build phải trỏ:

```text
VITE_API_BASE_URL=https://api.ten-ban.com/api
```

(Tên biến đúng theo repo admin của bạn — nếu đang dùng tên khác thì giữ nguyên tên đó nhưng giá trị phải là `API_BASE` HTTPS.)

Redeploy admin sau khi đổi biến.

Checklist admin production:

1. Đăng nhập được.
2. Tạo/ chọn Company → Branch.
3. Upload 1 media (ảnh/video) → URL Cloudinary mở được trên trình duyệt.
4. Tạo layout + playlist + gán target (branch/device/group).

---

## 2. Cảnh báo hạ tầng: OTA trên Railway / Vercel

File cài player (`.exe` ~90MB, `.apk` vài MB) **không nên** dựa vào đĩa tạm của container Railway:

- Redeploy Railway → thư mục `storage/app-releases` mất → OTA gãy.
- Vercel serverless không phù hợp host file nhị phân lớn.

**Cách thương mại khuyến nghị:**

1. Upload bộ cài lên **Cloudinary (raw) / S3 / R2 / CDN** → lấy URL HTTPS công khai.
2. Gọi admin API tạo bản phát hành với `fileUrl` + `fileName` + `sha512` (base64) + `fileSize`.
3. API chỉ lưu metadata; Electron/Android tải thẳng từ CDN.

Công thức `sha512` base64 (PowerShell):

```powershell
$bytes = [IO.File]::ReadAllBytes(".\CMS Player-Setup-1.0.1-x64.exe")
$sha = [Security.Cryptography.SHA512]::Create().ComputeHash($bytes)
[Convert]::ToBase64String($sha)
```

Nếu vẫn muốn API tự nhận file multipart: gắn **Railway Volume** vào `APP_RELEASE_DIR` và không xoá volume khi redeploy.

---

## 3. Build player thương mại (một lần cho mỗi phiên bản)

Làm trên máy Windows đã cài Node 20+, JDK 17, Android SDK (`npm run setup:android-sdk`).

### 3.1 Gắn URL production vào bundle mặc định

Sửa trước khi build:

`cms-player/public/runtime-config.json`

```json
{
  "apiBaseUrl": "https://api.ten-ban.com/api",
  "deviceLabel": "",
  "settingsPin": "246813",
  "heartbeatIntervalSec": 60,
  "contentPollIntervalSec": 30,
  "commandPollIntervalSec": 15,
  "updateCheckIntervalHours": 6
}
```

Đổi `settingsPin` thành PIN nội bộ của đơn vị (kỹ thuật viên mở Settings tại hiện trường).

> Vẫn có thể đổi URL sau khi cài bằng Settings ẩn — nhưng bản mặc định đúng URL sẽ giảm lỗi lắp đặt.

### 3.2 Tăng số phiên bản

| Nơi                                                                             | Việc                                                           |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `cms-player-desktop/package.json` → `version`                               | Ví dụ`1.0.0` → `1.0.1`                                   |
| `cms-player-android/app/build.gradle.kts` → `versionName` / `versionCode` | `versionCode` **phải tăng mỗi lần** phát hành APK |

### 3.3 Keystore Android (chỉ tạo một lần, sao lưu thật kỹ)

```powershell
keytool -genkeypair -v `
  -keystore cms-player-android\cms-player.keystore `
  -alias cms-player -keyalg RSA -keysize 2048 -validity 10000
```

Tạo `cms-player-android/keystore.properties` (đã gitignore):

```properties
storeFile=cms-player.keystore
storePassword=...
keyAlias=cms-player
keyPassword=...
```

**Mất keystore = không cập nhật đè được APK đã cài trên box.** Sao lưu keystore + mật khẩu ra kho mật khẩu công ty.

### 3.4 Build ra file thật

Từ thư mục gốc monorepo:

```powershell
# Windows installer + portable + latest.yml
npm run build:win

# Android release APK (đã ký)
npm run build:apk
```

Sản phẩm:

```text
cms-player-desktop/release/
  CMS Player-Setup-<ver>-x64.exe
  CMS Player-Portable-<ver>-x64.exe
  latest.yml
  *.blockmap

cms-player-android/app/build/outputs/apk/release/
  app-release.apk
```

Linux (`.AppImage` / `.deb`): build trong WSL/Linux — `npm run build:linux`.

### 3.5 (Khuyến nghị thương mại) Ký số Windows

Bản chưa ký sẽ bị SmartScreen chặn. Mua chứng thư code-signing (OV/EV) rồi ký bằng `signtool` trước khi gửi khách. Nếu chưa ký: hướng dẫn kỹ thuật viên chọn *More info → Run anyway* lần đầu.

---

## 4. Đưa file lên kênh phân phối

### 4.1 Lưu trữ nội bộ / gửi khách

- Gửi khách: `CMS Player-Setup-….exe` hoặc `app-release.apk`.
- Lưu bản gốc + `latest.yml` + checksum vào ổ công ty (Drive/NAS).

### 4.2 Đăng bản OTA lên hệ thống

**Cách A — CDN (khuyến nghị):** upload `.exe`/`.apk` lên CDN, rồi:

```http
POST /api/admin/app-release/create
Authorization: Bearer <admin-token>
Content-Type: multipart/form-data
```

Các field:

| Field           | Ví dụ Windows                                  | Ví dụ Android                   |
| --------------- | ------------------------------------------------ | --------------------------------- |
| `platform`    | `WINDOWS`                                      | `ANDROID`                       |
| `arch`        | `x64`                                          | `universal`                     |
| `appVersion`  | `1.0.1`                                        | `1.0.1`                         |
| `versionCode` | (không bắt buộc)                              | `2`                             |
| `fileUrl`     | `https://cdn…/CMS-Player-Setup-1.0.1-x64.exe` | `https://cdn…/app-release.apk` |
| `fileName`    | trùng tên file trên URL                       | `app-release.apk`               |
| `sha512`      | base64                                           | base64                            |
| `fileSize`    | bytes                                            | bytes                             |
| `isActive`    | `true`                                         | `true`                          |
| `isMandatory` | tuỳ chính sách                                | tuỳ                              |

**Cách B — upload file trực tiếp** (chỉ khi có volume bền): multipart field `file` thay cho `fileUrl`.

Player sẽ:

- Tự hỏi `GET /api/player/app-update/check` mỗi ~6 giờ.
- Hoặc nhận lệnh admin `UPDATE_APP`.

---

## 5. Lắp đặt Windows (PC / mini-PC thương mại)

### 5.1 Cài app

1. Copy `CMS Player-Setup-….exe` vào máy.
2. Cài với quyền admin (per-machine).
3. Mở app — phải hiện màn hình pairing (không phải lỗi trắng).

Nếu URL sai: `Ctrl+Alt+Shift+S` → PIN → sửa `apiBaseUrl` → restart.

### 5.2 Biến máy thành kiosk

1. Windows auto-login (`netplwiz`).
2. Power: Screen/Sleep = **Never**.
3. App đã bật `openAtLogin` + chặn tắt màn hình.
4. Thoát kỹ thuật: `Ctrl+Alt+Shift+Q`.

### 5.3 Ghép thiết bị

1. Player hiện mã 6 số.
2. Admin → Device → Pair → chọn Branch, đặt tên (VD: `Sảnh T1`).
3. Player nhận token → chuyển Online → nhận playlist.

---

## 6. Lắp đặt Android TV box (thương mại)

### 6.1 Cài APK

Bật *Developer options* + *USB debugging* (hoặc cài qua USB/file manager):

```powershell
adb connect <ip-box>:5555
adb install -r app-release.apk
```

Mở app → Settings ẩn (bấm **Back 5 lần**) nếu cần sửa API URL.

### 6.2 Kiosk thật (device owner) — khuyến nghị mọi box bán hàng

Điều kiện: box **chưa** login Google (nếu đã login → factory reset trước).

```powershell
adb shell dpm set-device-owner vn.cms.signage.player/.admin.PlayerDeviceAdminReceiver
```

Sau đó:

- Đặt CMS Player làm launcher mặc định (nút Home → Always).
- Có reboot từ xa + cài OTA im lặng.

Không set device owner: vẫn chạy, nhưng `REBOOT`/silent update bị hạn chế.

### 6.3 Codec video

Box rẻ thường thiếu H.265. Media thương mại nên xuất **H.264 + AAC**, độ phân giải khớp layout (thường 1920×1080).

---

## 7. Quy trình go-live một địa điểm (checklist bàn giao)

Làm tuần tự trên **đúng thiết bị sẽ lắp**, với server production:

1. [ ] Admin login HTTPS OK, có Company/Branch.
2. [ ] Upload media → URL CDN mở được từ mạng của cửa hàng.
3. [ ] Playlist + target đã gán.
4. [ ] Cài player (exe/apk) bản production.
5. [ ] `apiBaseUrl` đúng `https://…/api` (Settings nếu cần).
6. [ ] Pair thành công → status **ONLINE**.
7. [ ] Admin thấy MAC/serial/CPU/RAM thật (không phải số giả).
8. [ ] Nội dung phát đúng zone, video autoplay.
9. [ ] Rút mạng 10 phút → vẫn phát từ cache; cắm lại → heartbeat tiếp tục.
1. [ ] Thử lệnh: Screenshot, Volume, Sync Now (chưa thử Reboot trên máy văn phòng nếu không cần).
1. [ ] (Tuỳ chọn) Đẩy OTA bản +0.0.1 → thiết bị tự cập nhật.
1. [ ] Ghi lại: tên máy, mã thiết bị, IP, vị trí, phiên bản app.

---

## 8. Vận hành hàng ngày sau khi thương mại

| Việc                      | Cách làm                                                                |
| -------------------------- | ------------------------------------------------------------------------- |
| Đổi nội dung            | Admin → playlist / media (player tự poll ~30s)                          |
| Ép sync ngay              | Lệnh`SYNC_NOW`                                                         |
| Chụp màn hình kiểm tra | Lệnh`SCREENSHOT`                                                       |
| Đổi âm lượng          | Lệnh`VOLUME_SET`                                                       |
| Cập nhật app             | Upload bản phát hành mới → lệnh`UPDATE_APP` hoặc chờ auto-check |
| Đổi server (hiếm)       | Settings ẩn trên thiết bị                                             |
| Box treo                   | Lệnh`REBOOT` (Android cần device owner)                               |

**Không** gửi `REBOOT` / `POWER_OFF` bừa lên máy đang debug trong văn phòng — bản `.exe` đóng gói sẽ gọi `shutdown` thật.

---

## 9. Bảo mật & vận hành production

1. Đổi mật khẩu admin seed; tắt Swagger public hoặc đặt `SWAGGER_USER` / `SWAGGER_PASSWORD`.
2. JWT secret dài, khác nhau giữa môi trường.
3. Chỉ HTTPS; không để API HTTP lộ thiên.
4. Backup Postgres Railway theo lịch (snapshot).
5. Giữ keystore Android + (nếu có) chứng thư Windows trong vault.
6. Redis có password; không mở 6379 ra internet.
7. PIN Settings player không dùng `246813` mặc định trên đội hình thương mại.
8. Phân quyền admin theo vai trò khi có nhiều người vận hành.

---

## 10. Việc bạn cần làm **ngay** (tóm tắt thứ tự)

Vì admin / API / DB đã lên Vercel + Railway, làm tiếp theo đúng thứ tự:

1. **Xác nhận** `API_BASE` HTTPS và admin đang gọi đúng URL đó.
2. **Bật/kiểm tra Redis** trên Railway — API phải start ổn định.
3. **Chạy migration** production (có bảng `app_releases`).
4. **Đổi mật khẩu admin** + kiểm tra upload media Cloudinary.
5. Sửa `cms-player/public/runtime-config.json` → URL production + PIN thật.
6. **Build** `npm run build:win` và `npm run build:apk`.
7. Cài thử **1 PC + 1 box** lên production, pair, phát playlist.
8. Upload bộ cài lên CDN và tạo bản `app_releases` nếu muốn OTA.
9. Nhân bản quy trình lắp đặt cho các điểm còn lại (mục 7).

---

## 11. Liên kết nhanh lệnh build

```powershell
cd f:\Projects\cms

npm run setup:android-sdk   # chỉ lần đầu trên máy build
npm run build:win           # → release/*.exe + latest.yml
npm run build:apk           # → app-release.apk
npm run build:linux         # trong WSL nếu cần
```

Tài liệu bổ sung: [DEPLOY-PLAYER.md](./DEPLOY-PLAYER.md) (kiosk, device owner, OTA chi tiết, troubleshooting).
