# Triển khai CMS Player dạng ứng dụng native

Tài liệu này dành cho người cài đặt tại hiện trường và người phát hành bản mới.
Toàn bộ nghiệp vụ nằm trong `cms-player` (React + Vite); hai vỏ native chỉ cung
cấp năng lực hệ thống:

| Thư mục | Sản phẩm | Nền tảng |
| --- | --- | --- |
| `cms-player` | bundle web dùng chung | tất cả |
| `cms-player-desktop` | `.exe` (NSIS + portable), `.AppImage`, `.deb` | Windows, Linux, Raspberry Pi |
| `cms-player-android` | `.apk` | Android TV box, Android 5.0+ |

---

## 1. Chuẩn bị máy build

| Thành phần | Bắt buộc cho | Ghi chú |
| --- | --- | --- |
| Node.js 20+ | mọi bản build | |
| JDK 17 (Temurin) | APK | `scoop install temurin17-jdk` |
| Android SDK (cmdline-tools, platform-35, build-tools 35) | APK | `npm run setup:android-sdk` |
| WSL2 hoặc Docker | `.AppImage` / `.deb` build từ Windows | electron-builder không tạo được gói Linux trên Windows thuần |

Các lệnh ở thư mục gốc `f:\Projects\cms`:

```powershell
npm run build:web      # chỉ build bundle web
npm run build:win      # .exe installer + portable
npm run build:win:portable   # chỉ bản portable (phát hành không cert)
npm run build:linux    # AppImage + deb (chạy trong WSL/Linux)
npm run build:apk      # APK release
npm run build:apk -- -Debug   # APK debug, không cần keystore
```

---

## 2. Windows

### 2.1 Build và cài

```powershell
npm run build:win
```

Kết quả trong `cms-player-desktop\release`:

- `CMS-Player-Setup-<version>-x64.exe` — bộ cài NSIS, cài cho toàn máy
  (`perMachine`), tự tạo shortcut khởi động.
- `CMS-Player-Portable-<version>-x64.exe` — bản chạy trực tiếp, dùng để thử
  nhanh trên máy khách.
- `latest.yml` + `.blockmap` — file kênh cập nhật, cần khi phát hành OTA (mục 5).

> Bản build chưa được ký số. Windows SmartScreen/Application Control có thể chặn
> lần chạy đầu; chọn *More info → Run anyway*, hoặc ký bằng chứng thư của đơn vị
> trước khi phát hành rộng. Chi tiết triển khai không cert: mục **2.1.1**.

### 2.1.1 Phát hành không chứng thư (SmartScreen — tạm thời)

Không cần mua cert ngay. Cả **installer** và **portable** đều bị SmartScreen
cảnh báo lần đầu — chỉ cần bỏ qua **một lần trên mỗi máy**, không phải mỗi lần
mở app.

| Cách phát hành | Khi nào dùng |
| --- | --- |
| **NSIS installer** (`CMS Player-Setup-…exe`) | **Khuyến nghị** cho màn signage cố định: cài vào `Program Files`, shortcut, tự khởi động ổn định |
| **Portable** (`CMS Player-Portable-…exe`) | Thử nhanh, USB, máy không muốn cài; đặt file vào thư mục cố định ví dụ `C:\CMSPlayer\` |

Build chỉ portable:

```powershell
npm run build:win:portable
```

File ra: `cms-player-desktop\release\CMS-Player-Portable-<version>-x64.exe`

**Gửi cho khách:** kèm file `docs/HUONG-DAN-CAI-PLAYER-KHONG-CERT.md` (copy nội dung
hoặc in PDF).

**Lưu ý kỹ thuật:** Sau lần bỏ qua SmartScreen đầu tiên, Windows thường **không**
hỏi lại với cùng file (cùng đường dẫn). Cập nhật version mới → có thể hỏi lại
**một lần** cho file `.exe` mới. Không cần chạy lệnh ký self-signed trên máy khách.

**Không copy thư mục `%AppData%` hoặc `%LocalAppData%\CMS Player`** sang máy khác —
đó là dữ liệu ghép nối và cache của thiết bị cũ. Chỉ gửi file `.exe` installer/portable.
Từ bản **1.0.4**, app lưu dữ liệu tại `%LocalAppData%\CMS Player` (không Roaming)
và gắn credentials với **mã cài đặt riêng từng máy**.

### 2.2 Tự khởi động và kiosk

App tự bật `openAtLogin` khi cài, nên chỉ cần cho Windows tự đăng nhập:

1. `Win+R` → `netplwiz` → bỏ chọn *Users must enter a user name and password*.
2. Nhập mật khẩu tài khoản sẽ auto-login.
3. Tắt màn hình khoá và chế độ ngủ: *Settings → System → Power → Screen and
   sleep* đặt tất cả về *Never*. App cũng tự gọi `powerSaveBlocker` nhưng cấu
   hình hệ điều hành vẫn nên chỉnh cho chắc.

Trong lúc chạy kiosk: `Ctrl+Alt+Shift+Q` để thoát (kỹ thuật viên).

**Cảnh báo khi thử nghiệm:** `npm start` trong `cms-player-desktop` đã gắn sẵn
`--no-kiosk --no-reboot --no-autostart`. Bản chưa đóng gói **không** gọi
`shutdown /r` dù server gửi lệnh `REBOOT` — tránh reset cả máy khi đang debug.
Bản `.exe` đã đóng gói vẫn thực thi reboot bình thường. Muốn thử reboot trên
bản dev: `electron . --allow-reboot`.

Nếu máy vừa bị reset bất ngờ: mở admin → lệnh thiết bị, huỷ mọi `REBOOT` còn
`PENDING`/`SENT`, và tắt auto-start tạm thời bằng
`desktop-config.json` → `"autoStart": false` trong `%APPDATA%\CMS Player\`.

### 2.3 File cấu hình trên máy khách

Đường dẫn `%APPDATA%\CMS Player\` (tên thư mục theo `productName`):

| File | Ý nghĩa |
| --- | --- |
| `runtime-config.json` | ghi đè URL server, PIN, chu kỳ poll |
| `desktop-config.json` | `kiosk`, `hideCursor`, `allowExitShortcut`, `autoStart`, `dailyRestartAt`, `devTools`, `allowSystemPower` |
| `player.log` | log gộp cả main process và giao diện, có luân chuyển file |
| `media\` | media đã tải về đĩa + `index.json` |

Ví dụ `desktop-config.json` cho máy cần chẩn đoán:

```json
{
  "kiosk": false,
  "hideCursor": false,
  "devTools": true,
  "autoStart": false,
  "allowSystemPower": false,
  "dailyRestartAt": null
}
```

Cờ dòng lệnh tương đương khi không muốn sửa file: `--no-kiosk`, `--devtools`,
`--no-autostart`, `--no-reboot`. Bản `npm start` đã gắn sẵn ba cờ an toàn đầu.

---

## 3. Linux / Raspberry Pi

```bash
npm run build:linux
```

Sản phẩm: `.AppImage` (chạy ngay, không cần cài) và `.deb` cho `x64`/`arm64`.

Tự khởi động: app tự sinh `~/.config/autostart/cms-player.desktop` ở lần chạy
đầu. Nếu dùng máy không có desktop environment, thêm systemd service:

```ini
[Unit]
Description=CMS Player
After=graphical.target

[Service]
User=pi
Environment=DISPLAY=:0
ExecStart=/opt/CMS Player/cms-player-desktop
Restart=always

[Install]
WantedBy=graphical.target
```

Tắt màn hình tự ngủ trên X11: `xset s off -dpms`.

---

## 4. Android TV box

### 4.1 Cài toolchain

```powershell
npm run setup:android-sdk
```

Script tải cmdline-tools từ Google, chấp nhận giấy phép, cài `platform-tools`,
`platforms;android-35`, `build-tools;35.0.0` và ghi `local.properties` trỏ tới
SDK. JDK 17 phải có sẵn trong `PATH`.

### 4.2 Tạo keystore phát hành

Chỉ làm một lần và **giữ file này thật cẩn thận** — mất keystore là không thể
cập nhật đè lên các bản đã cài.

```powershell
& "$env:JAVA_HOME\bin\keytool.exe" -genkeypair -v `
  -keystore cms-player-android\cms-player.keystore `
  -alias cms-player -keyalg RSA -keysize 2048 -validity 10000
```

Tạo `cms-player-android\keystore.properties`:

```properties
storeFile=cms-player.keystore
storePassword=<mat-khau-store>
keyAlias=cms-player
keyPassword=<mat-khau-key>
```

File này đã nằm trong `.gitignore`.

### 4.3 Build và cài lên box

```powershell
npm run build:apk
adb connect <ip-box>:5555
adb install -r "cms-player-android\app\build\outputs\apk\release\app-release.apk"
```

### 4.4 Biến box thành kiosk thật

Yêu cầu: box **chưa đăng nhập tài khoản Google nào** (nếu có thì factory reset
trước). Sau khi cài APK:

```powershell
adb shell dpm set-device-owner vn.cms.signage.player/.admin.PlayerDeviceAdminReceiver
```

Khi là device owner, app có thêm:

- `startLockTask()` — người dùng không thoát ra được giao diện hệ thống.
- Khởi động lại từ xa qua lệnh `REBOOT`.
- Cài bản cập nhật im lặng, không cần ai bấm xác nhận.

Đặt app làm màn hình chính: bấm nút Home một lần, chọn *CMS Player* và *Always*.
Manifest đã khai `CATEGORY_HOME` và `LEANBACK_LAUNCHER` nên box TV nhận ra app.

Không có device owner thì app vẫn chạy, nhưng `REBOOT` sẽ trả `FAILED` (trừ box
đã root) và cập nhật cần người bấm xác nhận trên màn hình.

Mở màn hình cấu hình trên box: bấm **nút Back 5 lần liên tiếp**.

---

## 5. Phát hành bản cập nhật OTA

### 5.1 Đăng bản mới

Gọi `POST /api/admin/app-release/create` (multipart, token admin):

| Field | Bắt buộc | Ghi chú |
| --- | --- | --- |
| `platform` | có | `WINDOWS` / `LINUX` / `ANDROID` |
| `arch` | không | `x64` (mặc định), `arm64`, `armeabi-v7a`, `universal` |
| `appVersion` | có | phải lớn hơn bản đang chạy, VD `1.0.1` |
| `versionCode` | Android nên có | số tăng dần, khớp `versionCode` trong Gradle |
| `file` | có (hoặc `fileUrl`) | `.exe` / `.apk` / `.AppImage` / `.deb` |
| `fileUrl` | thay cho `file` | dùng khi bộ cài đã nằm trên CDN |
| `releaseNotes`, `isMandatory`, `isActive` | không | |

Khi upload file, server ghi thẳng ra đĩa (`APP_RELEASE_DIR`, mặc định
`<cms-api>/storage/app-releases`) và **tự tính `sha512` base64** — không cần khai
tay. Nếu dùng `fileUrl` ngoài thì phải tự khai `sha512`, vì thiếu nó
electron-updater sẽ từ chối bản cập nhật.

Đặt `APP_RELEASE_DIR` trong `.env` của `cms-api` nếu muốn để file ở ổ khác.

### 5.2 Client nhận cập nhật thế nào

- Poll `GET /api/player/app-update/check?platform=&arch=&version=&versionCode=`
  mỗi 6 giờ (đổi bằng `updateCheckIntervalHours`), lần đầu sau khi khởi động
  1 phút để nội dung lên hình trước.
- Lệnh `UPDATE_APP` từ admin kích hoạt cập nhật ngay. Không cần gửi payload —
  player tự hỏi server bản mới nhất.
- **Windows/Linux**: `electron-updater` đọc
  `GET /api/player/app-update/{windows|linux}/latest*.yml`, tải bộ cài, đối chiếu
  `sha512` rồi cài và tự mở lại.
- **Android**: tải APK về cache, đối chiếu `sha512`, cài im lặng nếu là device
  owner, ngược lại mở hộp thoại xác nhận.

Hai endpoint phục vụ file để mở (không cần token thiết bị) vì electron-updater
không gửi được header xác thực; nội dung chỉ là bộ cài công khai. Endpoint
`check` vẫn yêu cầu JWT thiết bị.

---

## 6. Đổi URL server tại hiện trường

Ba cách, ưu tiên từ trên xuống:

1. **Màn hình Settings ẩn** — `Ctrl+Alt+Shift+S`, hoặc chạm 5 lần nhanh vào góc
   trên trái, hoặc bấm Back 5 lần trên box Android. Nhập PIN (mặc định
   `246813`, đổi trong `runtime-config.json`), sửa URL rồi khởi động lại app.
2. **Sửa `runtime-config.json`** trong thư mục dữ liệu người dùng
   (`%APPDATA%\CMS Player\` trên Windows, `~/.config/CMS Player/` trên Linux).
3. **Đổi mặc định lúc build** — `apiBaseUrl` trong
   `cms-player/public/runtime-config.json`.

Khoá cấu hình:

```json
{
  "apiBaseUrl": "http://192.168.1.10:4300/api",
  "deviceLabel": "Sanh tang 1",
  "settingsPin": "246813",
  "heartbeatIntervalSec": 60,
  "contentPollIntervalSec": 30,
  "commandPollIntervalSec": 15,
  "updateCheckIntervalHours": 6
}
```

---

## 7. Kiểm thử trước khi bàn giao

Chạy tuần tự trên đúng thiết bị sẽ lắp đặt:

1. **Ghép thiết bị** — mở app, đọc mã pairing, ghép trên admin, xác nhận thiết
   bị chuyển sang `ONLINE`.
2. **Thông tin thiết bị** — kiểm tra MAC, serial, CPU %, RAM %, nhiệt độ trên
   admin là số thật, không phải giá trị sinh ngẫu nhiên.
3. **Phát nội dung** — gán playlist, xác nhận media tải về đĩa
   (`media\index.json` hoặc `Android/data/.../files`), video tua được.
4. **Mất mạng 10 phút** — rút dây, nội dung phải chạy tiếp từ cache; cắm lại,
   heartbeat và proof-of-play trong outbox phải được gửi bù.
5. **Từng lệnh từ admin** — `SCREENSHOT`, `VOLUME_SET`, `CLEAR_CACHE`,
   `SYNC_NOW`, `REBOOT`. `POWER_ON` sẽ trả `FAILED` kèm lý do: thiết bị đang tắt
   không thể tự bật, cần Wake-on-LAN hoặc HDMI-CEC từ phía hạ tầng.
6. **OTA** — đăng bản `appVersion` cao hơn, gửi `UPDATE_APP`, xác nhận app tự
   cài và `appVersion` mới xuất hiện trong heartbeat.

---

## 8. Sự cố thường gặp

| Hiện tượng | Nguyên nhân và cách xử lý |
| --- | --- |
| Màn hình trắng sau khi cài | Xem `player.log`; thường do `apiBaseUrl` sai hoặc server chưa chạy |
| Video không tự phát | Trên web cần `muted`; trên native đã bật `setMediaPlaybackRequiresUserGesture(false)`. Nếu vẫn đen, box thiếu codec H.265 — chuyển media sang H.264 |
| `REBOOT` trả `FAILED` trên Android | Box chưa được set device owner và không root |
| electron-updater báo thiếu `sha512` | Bản phát hành khai `fileUrl` ngoài mà không kèm `sha512` |
| APK cài đè báo lỗi chứng thư | Bản cũ ký bằng keystore khác; phải gỡ rồi cài lại |
| Box Android khởi động không tự mở app | Một số ROM chặn `BOOT_COMPLETED`; đặt app làm launcher (mục 4.4) để chắc chắn |
