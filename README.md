<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/ledio-dark.svg">
    <img alt="Ledio" src=".github/assets/ledio.svg" height="64">
  </picture>
</p>

<h1 align="center">Phần mềm quản lý nội dung màn hình</h1>

<p align="center">Tải nội dung lên một lần, đặt lịch, rồi phát trên TV, máy chiếu và màn hình ở mọi chi nhánh.</p>

<p align="center">
  <a href="https://github.com/HoangHoan04/cms/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/HoangHoan04/cms/actions/workflows/ci.yml/badge.svg?branch=main"></a>
  <a href="LICENSE"><img alt="Giấy phép AGPL-3.0" src="https://img.shields.io/badge/gi%E1%BA%A5y_ph%C3%A9p-AGPL--3.0-2447D6"></a>
  <img alt="Windows, Linux, Android" src="https://img.shields.io/badge/n%E1%BB%81n_t%E1%BA%A3ng-Windows_%7C_Linux_%7C_Android-15181E">
  <img alt="Node.js 22" src="https://img.shields.io/badge/Node.js-22-5FA04E?logo=nodedotjs&logoColor=white">
</p>

<p align="center">
  <a href="#tính-năng">Tính năng</a> ·
  <a href="#kiến-trúc">Kiến trúc</a> ·
  <a href="#tự-triển-khai">Tự triển khai</a> ·
  <a href="#cài-trình-phát-lên-màn-hình">Cài trình phát</a> ·
  <a href="#phát-triển">Phát triển</a> ·
  <a href="#giấy-phép">Giấy phép</a>
</p>

![Trang Tổng quan của Ledio với dữ liệu mẫu](.github/assets/home.png)

| Giám sát màn hình | Ghép nối bằng mã 6 số | Đang phát |
| --- | --- | --- |
| ![Trang Giám sát](.github/assets/monitor.png) | ![Màn hình ghép nối](.github/assets/pair.png) | ![Màn hình đang phát](.github/assets/play.png) |

<sub>Ảnh chụp từ bản chạy thử với dữ liệu mẫu.</sub>

## Tính năng

- **Nội dung:** video, ảnh, âm thanh, HTML5 và luồng trực tiếp, gom trong một thư viện.
- **Bố cục:** chia màn hình thành nhiều vùng, dùng được cho màn ngang và màn dọc.
- **Danh sách phát:** xem trước, gửi duyệt, duyệt hoặc từ chối trước khi lên màn hình.
- **Lịch phát:** theo ngày, thứ hoặc tháng, cho một màn hình, một nhóm hoặc cả chi nhánh.
- **Phát khẩn cấp:** chiếm màn hình ngay, có thời hạn, kèm chữ chạy.
- **Giám sát:** trạng thái trực tuyến, CPU, RAM, nhiệt độ, chụp màn hình và gửi lệnh từ xa.
- **Mất mạng vẫn phát:** trình phát lưu tệp trên máy và gửi bù lượt phát khi có mạng lại.
- **Báo cáo:** tỷ lệ sẵn sàng, lượt phát, nhật ký thao tác, xuất Excel.

## Kiến trúc

```mermaid
flowchart LR
  admin["cms-admin<br/>Trang quản trị"] <-->|REST, Socket.IO| api["cms-api<br/>Máy chủ"]
  api --- db[("PostgreSQL")]
  api --- redis[("Redis")]
  api -->|tải lên| store["Cloudinary<br/>Kho tệp"]
  api <-->|lịch, lệnh, nhịp hoạt động| player["cms-player trong vỏ cms<br/>Windows, Linux, Android"]
  store -->|tải về| player
  player --> screen["TV, máy chiếu, màn hình"]
```

| Repo | Vai trò | Công nghệ |
| --- | --- | --- |
| [cms-api](https://github.com/HoangHoan04/cms-api) | Máy chủ REST và Socket.IO | NestJS 11, PostgreSQL, Redis |
| [cms-admin](https://github.com/HoangHoan04/cms-admin) | Trang quản trị trên trình duyệt | React 19, Vite, Tailwind CSS 4 |
| [cms-player](https://github.com/HoangHoan04/cms-player) | Trình phát, chạy trong trình duyệt hoặc trong vỏ ứng dụng | React 19, Vite |
| [cms](https://github.com/HoangHoan04/cms) | Vỏ ứng dụng cho Windows, Linux, Android và hướng dẫn chung | Electron, Kotlin |

Trong repo này:

| Thư mục | Nội dung |
| --- | --- |
| `cms-player-desktop` | Vỏ Electron cho Windows và Linux |
| `cms-player-android` | Vỏ Kotlin WebView cho Android box, từ Android 5.0 |
| `scripts` | Đóng gói và kiểm thử đầu cuối |
| [`docs/DAC-TA-VA-KE-HOACH.md`](docs/DAC-TA-VA-KE-HOACH.md) | Đặc tả, lỗi đã biết và lộ trình |

## Tự triển khai

Phần này dựng Ledio trên một máy chủ Ubuntu với một tên miền. Ví dụ dùng `ledio.example.com`, hãy thay bằng tên miền của bạn.

> [!WARNING]
> Ledio đang được phát triển. Máy chủ chưa kiểm tra đủ quyền theo vai trò và chưa xác thực kết nối thời gian thực, nên chỉ cấp tài khoản cho người bạn tin tưởng, và nên đặt sau VPN hoặc mạng nội bộ. Lịch có khung giờ hiện chưa phát đúng, hãy dùng lịch cả ngày. Xem [danh sách lỗi đã biết](docs/DAC-TA-VA-KE-HOACH.md#cần-sửa-hoặc-làm-nốt).

### Cần có

- Node.js 22.13 trở lên trong nhánh 22, Yarn 1, Git, Docker và nginx
- Một tài khoản [Cloudinary](https://cloudinary.com/). Máy chủ không khởi động nếu thiếu cấu hình này
- Tên miền đã trỏ về máy chủ
- `ffmpeg` nếu muốn tự chuyển mã video, Python 3 và `yt-dlp` nếu muốn nhập video từ YouTube

### 1. Chạy PostgreSQL và Redis

Đặt hai mật khẩu mạnh, chỉ gồm chữ và số để dùng được trong đường dẫn kết nối.

```bash
docker run -d --name ledio-postgres --restart unless-stopped \
  -e POSTGRES_PASSWORD=MAT_KHAU_POSTGRES -e POSTGRES_DB=ledio \
  -v ledio-postgres:/var/lib/postgresql/data \
  -p 127.0.0.1:5432:5432 postgres:17

docker run -d --name ledio-redis --restart unless-stopped \
  -p 127.0.0.1:6379:6379 redis:7 redis-server --requirepass MAT_KHAU_REDIS
```

### 2. Cài máy chủ cms-api

```bash
sudo mkdir -p /opt/ledio && sudo chown "$USER" /opt/ledio && cd /opt/ledio
git clone https://github.com/HoangHoan04/cms-api.git
cd cms-api
yarn install --frozen-lockfile
cp .env.example .env
```

Mở `.env` và sửa các dòng sau. Mỗi khóa bí mật là một chuỗi riêng, tạo bằng `openssl rand -hex 32`.

```ini
NODE_ENV="production"
DATABASE_URL="postgresql://postgres:MAT_KHAU_POSTGRES@localhost:5432/ledio"
TYPEORM_PASSWORD="MAT_KHAU_POSTGRES"
TYPEORM_DATABASE="ledio"
TYPEORM_LOGGING=false
REDIS_PASSWORD="MAT_KHAU_REDIS"

JWT_SECRET="..."
JWT_REFRESH_TOKEN_SECRET="..."
JWT_DEVICE_SECRET="..."
KEY_SECRET="..."
SYSADMIN_PASSWORD="..."

CLOUDINARY_CLOUD_NAME="..."
CLOUDINARY_API_KEY="..."
CLOUDINARY_API_SECRET="..."
```

> [!CAUTION]
> `SYSADMIN_PASSWORD` mở được **mọi** tài khoản. Để trống thì máy chủ dùng một giá trị mặc định nằm công khai trong mã nguồn, ai cũng đăng nhập được. Luôn đặt một chuỗi dài, ngẫu nhiên và giữ kín.

Build rồi cho máy chủ chạy nền bằng systemd. Khi `NODE_ENV` là `production`, máy chủ tự tạo và cập nhật bảng trong cơ sở dữ liệu lúc khởi động.

```bash
yarn build

sudo tee /etc/systemd/system/ledio-api.service > /dev/null <<EOF
[Unit]
Description=Ledio API
After=network-online.target docker.service

[Service]
User=$USER
WorkingDirectory=/opt/ledio/cms-api
ExecStart=$(command -v node) dist/main
Restart=always

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now ledio-api
curl http://localhost:4300/
```

Lệnh cuối trả về `{"message":"API is running"}` là máy chủ đã chạy. Nếu không, xem lỗi bằng `journalctl -u ledio-api -n 50`.

### 3. Build trang quản trị cms-admin

```bash
cd /opt/ledio
git clone https://github.com/HoangHoan04/cms-admin.git
cd cms-admin
npm ci
VITE_API_BASE_URL=https://ledio.example.com npm run build
```

Địa chỉ máy chủ được ghi cứng lúc build, đổi tên miền thì phải build lại.

### 4. Cấu hình nginx và HTTPS

Tạo `/etc/nginx/sites-available/ledio`:

```nginx
server {
    listen 80;
    server_name ledio.example.com;
    root /opt/ledio/cms-admin/dist;
    client_max_body_size 1024m;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location ~ ^/(api|socket\.io)/ {
        proxy_pass http://127.0.0.1:4300;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_read_timeout 600s;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/ledio /etc/nginx/sites-enabled/ledio
sudo nginx -t && sudo systemctl reload nginx
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d ledio.example.com
```

Chỉ mở cổng 80 và 443 ra ngoài. Cổng 4300 có trang Swagger không cần đăng nhập, hãy chặn cổng này ở tường lửa.

### 5. Thiết lập lần đầu

1. Mở `https://ledio.example.com`, đăng nhập tài khoản `admin` bằng giá trị `SYSADMIN_PASSWORD`.
2. Mở menu tài khoản và đổi mật khẩu ngay, vì mật khẩu ban đầu của `admin` cũng nằm trong mã nguồn. Ô mật khẩu hiện tại nhập `SYSADMIN_PASSWORD`.
3. Vào **Quản trị**, tạo công ty rồi tạo chi nhánh.
4. Tài khoản `admin` ban đầu chưa thuộc công ty nào nên chưa tải được nội dung. Gắn tài khoản vào công ty vừa tạo:

   ```bash
   docker exec ledio-postgres psql -U postgres -d ledio -c \
     "UPDATE users SET \"companyId\" = (SELECT id FROM companies LIMIT 1) WHERE username = 'admin'"
   ```

5. Đăng xuất rồi đăng nhập lại.

Tài khoản của nhân viên mới dùng chung một mật khẩu mặc định, khai báo trong `src/modules/employee/employee.service.ts` của cms-api. Hãy đổi giá trị này trước khi build và yêu cầu nhân viên đổi mật khẩu ngay lần đầu.

### Sao lưu và cập nhật

```bash
# Sao lưu cơ sở dữ liệu
docker exec ledio-postgres pg_dump -U postgres -Fc ledio > ledio-$(date +%F).dump

# Cập nhật máy chủ
cd /opt/ledio/cms-api && git pull && yarn install --frozen-lockfile && yarn build
sudo systemctl restart ledio-api

# Cập nhật trang quản trị
cd /opt/ledio/cms-admin && git pull && npm ci
VITE_API_BASE_URL=https://ledio.example.com npm run build
```

Sao lưu cả tệp `.env` và thư mục `storage/app-releases` của cms-api nếu bạn phát hành bản cập nhật trình phát qua máy chủ.

## Cài trình phát lên màn hình

Bộ cài lấy giao diện từ cms-player, nên cần đặt repo đó bên trong repo này:

```bash
git clone https://github.com/HoangHoan04/cms.git
cd cms
git clone https://github.com/HoangHoan04/cms-player.git
npm --prefix cms-player ci
npm --prefix cms-player-desktop ci
```

Mở `cms-player/public/runtime-config.json`, đổi `apiBaseUrl` thành `https://ledio.example.com/api` và đặt `settingsPin` riêng. Sau đó đóng gói cho nền tảng bạn cần:

| Nền tảng | Lệnh | Kết quả |
| --- | --- | --- |
| Windows | `npm run build:win` | Bộ cài và bản portable trong `cms-player-desktop/release` |
| Linux | `npm run build:linux` | AppImage và deb trong `cms-player-desktop/release` |
| Android | `npm run build:apk` | APK trong `cms-player-android/app/build/outputs/apk` |

- Lệnh cho Windows và Android dùng PowerShell, chạy trên máy Windows.
- Build Android cần JDK 17. Chưa có Android SDK thì chạy `npm run setup:android-sdk` trước.
- Bản phát hành Android cần chữ ký: chép `cms-player-android/keystore.properties.example` thành `keystore.properties` rồi điền khóa của bạn. Giữ kỹ khóa này, mất khóa thì không cập nhật đè được lên máy đã cài.
- Bộ cài Windows chưa ký số nên Windows có thể hiện cảnh báo SmartScreen.

### Ghép nối

1. Mở Ledio Player trên máy nối với màn hình, màn hình hiện mã 6 số.
2. Trên trang quản trị, vào **Màn hình**, chọn **Kết nối thiết bị** và nhập mã.
3. Vào **Chờ duyệt** và bấm **Duyệt**.
4. Tải nội dung, tạo danh sách phát, duyệt rồi đặt lịch cho màn hình đó.

| Phím tắt | Tác dụng |
| --- | --- |
| `Ctrl + Alt + Shift + S`, hoặc chạm 5 lần góc trên bên trái | Mở cài đặt, cần mã PIN |
| Nút Back 5 lần trong 3 giây | Mở cài đặt trên Android |
| `Ctrl + Alt + Shift + Q` | Thoát trên Windows và Linux |

<details>
<summary>Khóa Android box chỉ chạy Ledio</summary>

Trên box vừa khôi phục cài đặt gốc và chưa thêm tài khoản Google, cài APK rồi chạy:

```bash
adb shell dpm set-device-owner vn.cms.signage.player/.admin.PlayerDeviceAdminReceiver
```

Ứng dụng sẽ tự vào chế độ khóa tác vụ và khởi động lại được máy từ xa. Muốn gỡ quyền này thường phải khôi phục cài đặt gốc.

</details>

## Phát triển

Chạy ba dự án ở ba cửa sổ dòng lệnh, theo README của từng repo:

| Thành phần | Địa chỉ | Hướng dẫn |
| --- | --- | --- |
| cms-api | http://localhost:4300, Swagger ở `/swagger` | [README](https://github.com/HoangHoan04/cms-api#chạy-trên-máy) |
| cms-admin | http://localhost:3510 | [README](https://github.com/HoangHoan04/cms-admin#chạy-trên-máy) |
| cms-player | http://localhost:3010 | [README](https://github.com/HoangHoan04/cms-player#chạy-trên-máy) |

Chạy thử vỏ Electron ở dạng cửa sổ, sau khi đã đặt cms-player vào trong repo này:

```bash
npm ci
npm --prefix cms-player-desktop start
```

Kiểm tra trước khi đẩy: `npm run typecheck`.

## Đóng góp

1. Tạo nhánh từ `main`, sửa và mở pull request.
2. Viết commit và tiêu đề pull request theo [Conventional Commits](https://www.conventionalcommits.org/): loại bằng tiếng Anh, mô tả bằng tiếng Việt, tối đa 72 ký tự. Ví dụ: `fix(player): giữ âm lượng sau khi khởi động lại`.
3. Chạy các lệnh kiểm tra ở trên trước khi đẩy lên. CI chạy lại đúng các lệnh đó.

## Giấy phép

Bản quyền © 2026 HoangHoan. Ledio phát hành theo [GNU Affero General Public License phiên bản 3](LICENSE) (AGPL-3.0).

- Bạn được xem, tự triển khai, sửa và phân phối lại mã nguồn.
- Khi phân phối Ledio, hoặc cho người khác dùng bản bạn đã sửa qua mạng, bạn phải cung cấp mã nguồn của bản đó cho họ theo cùng giấy phép.
- Phần mềm được cung cấp nguyên trạng, không kèm bảo hành.

Đây chỉ là tóm tắt, nội dung có hiệu lực là tệp [LICENSE](LICENSE).
