# TÀI LIỆU HỆ THỐNG — CMS QUẢN LÝ MÀN HÌNH QUẢNG CÁO ĐA CHI NHÁNH (DIGITAL SIGNAGE)

> Phiên bản: draft v1.0 — dựa trên schema hiện tại, dùng cho mục đích onboarding dev / test local
> Phạm vi: mô tả kiến trúc dữ liệu, luồng nghiệp vụ đầu-cuối, hướng dẫn setup local, coding convention, đánh giá ưu/nhược điểm

---

## MỤC LỤC

1. Tổng quan hệ thống
2. Kiến trúc dữ liệu (nhóm bảng & vai trò)
3. Luồng nghiệp vụ chi tiết đầu-cuối
4. Hướng dẫn cài đặt & test local
5. Coding convention — cách code đúng với schema này
6. Ưu điểm thiết kế
7. Nhược điểm & rủi ro cần khắc phục
8. Đề xuất roadmap cải tiến

---

## 1. TỔNG QUAN HỆ THỐNG

Hệ thống là một **CMS quản lý màn hình quảng cáo (digital signage) đa công ty, đa chi nhánh**, cho phép:

- Quản lý tổ chức đa tầng: công ty → chi nhánh → phòng ban → nhân sự.
- Quản trị tài khoản đăng nhập web admin với RBAC theo path API.
- Ghép nối (pairing), giám sát và điều khiển từ xa hàng loạt thiết bị màn hình (Android/Tizen/webOS).
- Thiết kế bố cục đa vùng (multi-zone layout), tạo playlist, duyệt nội dung, và lập lịch phát theo thiết bị / chi nhánh / nhóm thiết bị.
- Phát nội dung khẩn cấp (emergency override) đè lên lịch phát bình thường.
- Ghi nhận bằng chứng đã phát (Proof of Play) phục vụ đối soát với khách hàng quảng cáo.
- Audit log toàn hệ thống theo mô hình polymorphic.

**Đặc điểm kiến trúc nổi bật nhất:** hệ thống có **2 "người dùng" hoàn toàn tách biệt** cùng gọi API:
1. **User** (con người, dùng web admin) — xác thực qua `user_tokens`.
2. **Device** (thiết bị signage, chạy app player) — xác thực qua `device_credentials`, hoạt động theo mô hình **pull/poll** (thiết bị chủ động hỏi server, server không đẩy real-time xuống thiết bị).

Toàn bộ thiết kế nên được đọc dưới góc nhìn: **admin chuẩn bị nội dung & lịch phát → thiết bị tự vận hành độc lập, có khả năng offline-first, và báo cáo ngược lại**.

---

## 2. KIẾN TRÚC DỮ LIỆU

### 2.1. Nhóm Tổ chức (Organization)
`companies` → `branches` → `departments` → `employees`

- `companies` là tenant gốc (multi-tenant kiểu shared-schema, phân vùng bằng `companyId`).
- `branches` là đơn vị vật lý lắp đặt thiết bị, mang `timezone` riêng — cực kỳ quan trọng vì mọi lịch phát (`playlist_targets.start_time/end_time`) tính theo giờ của branch, không phải giờ server.
- `employees` (hồ sơ nhân sự) và `users` (tài khoản đăng nhập) là **hai khái niệm tách biệt**, liên kết 1-0..1 qua `employeeId`.

### 2.2. Nhóm Auth/RBAC
`users`, `roles`, `user_roles`, `user_tokens`

- RBAC không dùng bảng permission rời như mô hình `MODULE:ACTION` truyền thống, mà roles lưu trực tiếp whitelist/blacklist path API (`lst_path_api_access` / `lst_path_api_no_access`) dạng chuỗi, cộng thêm `role_stringify` để cache toàn bộ cấu hình quyền.
- `user_roles` cho phép 1 user có nhiều role (union quyền), có thể tạm ngưng từng role qua `is_active` mà không cần xoá bản ghi gán quyền.
- `user_tokens` là phiên đăng nhập của **con người**, có `client_type` phân biệt WEB/MOBILE_ADMIN, `tokenId` (jti) hỗ trợ revoke theo từng phiên.

### 2.3. Nhóm Thiết bị (Device fleet)
`device_groups`, `devices`, `device_credentials`, `device_commands`, `device_heartbeats`, `device_content_sync`, `device_pairing_codes`, `remote_screenshots`

- `devices` là bảng trung tâm của cả phân hệ, mọi hoạt động giám sát/điều khiển/nội dung đều xoay quanh `devices.id`.
- `device_credentials` **1-1** với `devices` — chỉ lưu **hash** của token, token gốc chỉ trả về đúng 1 lần lúc pairing.
- `device_commands` là hàng đợi lệnh theo mô hình **pull**: server ghi lệnh `PENDING`, thiết bị tự poll và ack.
- `device_content_sync` là cơ chế cache nội dung offline-first, so `checksum` để biết cần tải lại hay không.
- `device_pairing_codes` là cơ chế one-time code (giống "Enter this code on your TV"), cầu nối giữa 1 thiết bị chưa xác thực và 1 bản ghi `devices` chính thức.

### 2.4. Nhóm Nội dung (Content & scheduling)
`layouts`, `playlists`, `playlist_items`, `playlist_targets`, `medias`

- `layouts.zones_json` định nghĩa các vùng hiển thị trên màn hình (multi-zone) — **đây là JSON tự do, không có FK DB thật**.
- `playlist_items.zoneId` tham chiếu logic (không phải FK) tới 1 key trong `zones_json` của layout mà playlist đang dùng.
- `playlists.approval_status` (DRAFT → PENDING → APPROVED/REJECTED) là workflow duyệt nội dung bắt buộc trước khi được gán lịch phát thật.
- `playlist_targets` là bảng lập lịch trung tâm, dùng mô hình **polymorphic 3-trong-1** (`target_type` = DEVICE/BRANCH/DEVICE_GROUP, chỉ 1 trong 3 cột FK có giá trị), có `priority` để xử lý xung đột lịch.

### 2.5. Nhóm Phát khẩn cấp
`emergency_broadcasts` — cùng mô hình polymorphic target như `playlist_targets`, nhưng có độ ưu tiên tuyệt đối, đè lên mọi playlist trong khoảng `starts_at`–`expires_at`.

### 2.6. Nhóm Giám sát & Audit
`proof_of_plays` (bằng chứng đã phát, phục vụ đối soát khách hàng quảng cáo), `action_logs` (audit log polymorphic theo `function_type` + `functionId`, snapshot `created_by_code`/`created_name` thay vì FK cứng tới `users`).

---

## 3. LUỒNG NGHIỆP VỤ CHI TIẾT ĐẦU-CUỐI

### Giai đoạn 0 — Setup tổ chức & tài khoản (one-time)
```
companies → branches → departments → employees → users → roles → user_roles
```
Admin hệ thống tạo company, branch (kèm timezone), sau đó tạo user + gán role. Role kiểm soát quyền bằng path API whitelist/blacklist thay vì permission rời.

### Giai đoạn 1 — Pairing thiết bị (device onboarding)
1. App player cài trên màn hình sinh ra `device_hint_code` tạm (chưa có `devices.id`), hiển thị **mã pairing ngắn** lên màn hình.
2. App gọi API tạo `device_pairing_codes` (`status = PENDING`, `expires_at` ngắn hạn).
3. Admin trên web nhìn mã trên màn hình → nhập vào CMS, chọn `branchId` gán.
4. Backend validate mã còn hạn + đúng status → tạo `devices` (`status = PENDING_ACTIVATION`) → tạo `device_credentials` (sinh token, **trả plaintext về app đúng 1 lần**, DB chỉ lưu hash) → cập nhật `device_pairing_codes.status = USED`.
5. App lưu token nhận được, dùng riêng cho các API device (khác hoàn toàn `user_tokens`).
6. `devices.status` chuyển `ACTIVE` khi thiết bị ping lần đầu thành công (`last_ping_at` được set).

### Giai đoạn 2 — Chuẩn bị nội dung (content authoring)
```
medias (upload) → layouts (thiết kế zone) → playlists → playlist_items → duyệt (approval_status) → playlist_targets (gán lịch)
```
- Chỉ playlist ở trạng thái `APPROVED` mới được phép tạo `playlist_targets` — đây là business rule **phải enforce ở service layer**, DB không tự chặn được.
- `zoneId` của `playlist_items` phải được validate thủ công có tồn tại trong `layouts.zones_json` hay không.
- `playlist_targets.priority` giải quyết xung đột khi nhiều lịch cùng khớp 1 thiết bị tại 1 thời điểm (VD lịch theo BRANCH và lịch riêng theo DEVICE cùng active).

### Giai đoạn 3 — Runtime trên thiết bị (device polling loop)
Thiết bị chạy độc lập, định kỳ thực hiện song song các việc sau:

1. **Heartbeat**: POST định kỳ lên `device_heartbeats` (CPU/RAM/nhiệt độ/storage) → server cập nhật `devices.last_ping_at` (dùng tính online/offline trên dashboard).
2. **Resolve lịch phát**: query `playlist_targets` khớp `deviceId`/`branchId`/`device_groupId` của mình, trong khoảng `start_date/end_date`, đúng `start_time/end_time` theo **timezone của branch**, đúng `repeat_days` → chọn theo `priority` cao nhất.
3. **Content sync (offline-first)**: so `medias.checksum` với `device_content_sync.local_checksum` cho từng media trong playlist → tải nếu khác/chưa có (`PENDING → DOWNLOADING → SUCCESS`). Nhờ đó vẫn phát được khi mất mạng tạm thời.
4. **Command polling**: poll `device_commands` (`status = PENDING`) của chính mình → thực thi (REBOOT/TAKE_SCREENSHOT/CLEAR_CACHE/UPDATE_APP...) → ack kết quả (`SUCCESS`/`FAILED` + `failed_reason`).
5. **Screenshot**: kết quả lệnh `TAKE_SCREENSHOT` lưu vào `remote_screenshots.image_url` để admin kiểm tra thực tế đang hiển thị gì.
6. **Proof of play**: sau mỗi lượt phát 1 media, báo cáo lên `proof_of_plays` (played_at, duration_served, status) phục vụ đối soát báo cáo.

### Giai đoạn 4 — Phát khẩn cấp (emergency override)
Logic resolve nội dung ở bước 3.2 phải **luôn check `emergency_broadcasts` trước**:
```
Nếu tồn tại emergency_broadcasts active (is_active=true, đang trong starts_at..expires_at, khớp target)
   → phát emergency, bỏ qua playlist_targets
Ngược lại
   → resolve theo playlist_targets như bình thường
```
Hết `expires_at` thì tự rớt về playlist thường, không cần job dọn dẹp riêng — chỉ cần check điều kiện thời gian mỗi lần resolve.

### Giai đoạn 5 — Audit xuyên suốt
Mọi hành động quan trọng (approve playlist, activate device, đổi role...) nên ghi vào `action_logs` theo cặp `function_type` + `functionId`, kèm `data_old`/`data_new` snapshot.

---

## 4. HƯỚNG DẪN CÀI ĐẶT & TEST LOCAL

### 4.1. Yêu cầu môi trường
- Node.js LTS (khuyến nghị dùng cùng version với các dự án NestJS khác của bạn)
- PostgreSQL 14+ (schema dùng nhiều `jsonb`, `timestamptz`, `uuid` — cần bật extension `pgcrypto` hoặc `uuid-ossp` nếu sinh UUID phía DB)
- Redis (khuyến nghị, dùng cache `role_stringify` và làm queue tạm cho `device_commands` nếu muốn giảm tải poll DB)
- Docker + Docker Compose (để dựng Postgres/Redis local nhanh)

### 4.2. Thứ tự khởi tạo dữ liệu seed (bắt buộc theo đúng thứ tự do FK phụ thuộc)
```
1. companies
2. branches            (cần companyId)
3. departments          (cần companyId, branchId tuỳ chọn)
4. employees            (cần companyId, branchId, departmentId)
5. roles                (cần companyId)
6. users                (cần companyId, employeeId tuỳ chọn)
7. user_roles           (cần userId, roleId)
8. device_groups        (cần branchId)
9. medias               (cần companyId)
10. layouts             (cần companyId)
11. playlists           (cần companyId, layoutId) — nhớ set approval_status = APPROVED khi seed để test được playlist_targets
12. playlist_items       (cần playlistId, mediaId, zoneId hợp lệ theo layouts.zones_json)
13. device_pairing_codes (test luồng pairing) → devices → device_credentials
14. playlist_targets     (cần playlistId đã APPROVED + deviceId/branchId/device_groupId)
```

### 4.3. Gợi ý cấu trúc `.env` khi test local
```
DATABASE_URL=postgres://user:pass@localhost:5432/signage_dev
JWT_USER_SECRET=...          # ký user_tokens
JWT_DEVICE_SECRET=...        # ký device_credentials — PHẢI khác secret của user
DEVICE_HEARTBEAT_TTL_SEC=120 # ngưỡng coi thiết bị offline nếu quá thời gian này
PAIRING_CODE_TTL_SEC=300     # thời hạn mã pairing
MEDIA_STORAGE_URL=...        # CDN/local storage cho medias.file_url
```

### 4.4. Trình tự test thủ công 1 luồng end-to-end
1. Seed company/branch/user/role như trên.
2. Gọi API tạo `device_pairing_codes` giả lập app player → lấy `code`.
3. Gọi API admin "pair device" với `code` đó → kiểm tra `devices` được tạo, `device_credentials` trả token 1 lần.
4. Dùng token device vừa nhận, gọi API heartbeat → kiểm tra `devices.last_ping_at` cập nhật.
5. Tạo `medias` → `layouts` → `playlists` (set APPROVED) → `playlist_items` → `playlist_targets` gán cho device vừa pairing.
6. Gọi API "resolve nội dung" bằng token device → kỳ vọng trả về đúng playlist vừa gán.
7. Tạo 1 `emergency_broadcasts` active cho cùng device → gọi lại API resolve → kỳ vọng trả về emergency thay vì playlist.
8. Gọi API device báo cáo `proof_of_plays` → kiểm tra ghi log thành công.

---

## 5. CODING CONVENTION — CÁCH CODE ĐÚNG VỚI SCHEMA NÀY

1. **Tách 2 guard/strategy xác thực hoàn toàn riêng biệt** trong NestJS: `UserAuthGuard` (dựa `user_tokens`) và `DeviceAuthGuard` (dựa `device_credentials`). Không dùng chung 1 JWT secret, không dùng chung decorator `@CurrentUser()` cho cả hai — nên có `@CurrentDevice()` riêng để tránh nhầm lẫn ngữ cảnh.
2. **Không bao giờ lưu token device dạng plaintext** — chỉ hash (`access_token_hash`), và chỉ trả token gốc về client đúng 1 lần tại thời điểm pairing/rotate.
3. **Validate `zoneId` thủ công ở service layer**: khi tạo/update `playlist_items`, luôn parse `layouts.zones_json` của layout tương ứng và kiểm tra `zoneId` tồn tại trước khi insert. Đây là chỗ dễ sinh bug "phát nhầm vùng" nhất vì DB không tự ràng buộc được.
4. **Viết 1 hàm resolver dùng chung cho polymorphic target** (`target_type` + `deviceId`/`branchId`/`device_groupId`) — dùng lại được ở cả `playlist_targets` và `emergency_broadcasts` vì cấu trúc giống hệt nhau. Tránh copy-paste logic join 3 nhánh ở nhiều nơi.
5. **Luôn tính giờ phát theo `branches.timezone`**, không phải giờ server hay giờ device — nên có 1 util `toBranchLocalTime(date, branch)` dùng xuyên suốt module lập lịch.
6. **Enforce business rule ở service, không kỳ vọng DB chặn**: ví dụ chỉ cho tạo `playlist_targets` khi `playlists.approval_status = APPROVED`; chặn sửa `playlist_items` của playlist đã APPROVED (nếu có yêu cầu này) bằng guard ở service.
7. **Ghi `action_logs` tại các hành động nhạy cảm** (approve/reject playlist, activate/deactivate device, đổi role) theo pattern chung: 1 interceptor/decorator tự động snapshot `data_old`/`data_new` thay vì gọi thủ công rải rác.
8. **Command queue theo pull-model**: đảm bảo API poll command có tính **idempotent** (thiết bị mất mạng giữa chừng poll lại không được nhận trùng lệnh đã ack) — dùng transaction lock khi update `status: PENDING → SENT`.
9. **Đặt index cho các bảng ghi log lớn** (`device_heartbeats`, `proof_of_plays`) theo `(deviceId, createdAt)` để phục vụ dashboard truy vấn theo khoảng thời gian, và cân nhắc archive/partition theo tháng ngay từ đầu thiết kế migration.
10. Giữ đúng convention chuẩn xuyên suốt dự án (đã nhất quán với các dự án khác của bạn): UUID PK, soft delete (`isDeleted`), full audit (`createdAt/By`, `updatedAt/By`), optimistic `version`.

---

## 6. ƯU ĐIỂM THIẾT KẾ

- **Tách bạch rõ ràng 2 tác nhân (user vs device)** — giúp bảo mật tốt hơn, không sợ token thiết bị bị lộ ảnh hưởng tài khoản admin và ngược lại.
- **Offline-first cho thiết bị** (`device_content_sync` + checksum) — điểm cộng lớn cho signage vì mạng tại điểm lắp đặt (cửa hàng, sảnh...) thường không ổn định.
- **Mô hình pull cho command queue** — không cần hạ tầng push real-time (WebSocket/FCM) tới hàng trăm thiết bị, đơn giản hoá vận hành, dễ NAT traversal.
- **Polymorphic target (DEVICE/BRANCH/DEVICE_GROUP)** dùng chung cho cả lịch thường và khẩn cấp — tái sử dụng logic tốt, linh hoạt gán theo nhiều cấp độ.
- **Workflow duyệt nội dung (`approval_status`)** tách biệt "soạn nội dung" và "phát thật" — giảm rủi ro phát nhầm nội dung chưa duyệt.
- **Đa tenant rõ ràng** qua `companyId` xuyên suốt, dễ mở rộng SaaS đa khách hàng.
- **Audit log polymorphic** linh hoạt, không cần thêm bảng log riêng cho mỗi entity mới.
- **Timezone theo branch** — thiết kế đúng cho bài toán vận hành đa địa điểm.

---

## 7. NHƯỢC ĐIỂM & RỦI RO CẦN KHẮC PHỤC

| # | Vấn đề | Rủi ro | Đề xuất khắc phục |
|---|--------|--------|---------------------|
| 1 | `playlist_items.zoneId` không phải FK thật | Có thể insert zone không tồn tại, gây lỗi hiển thị runtime mà DB không phát hiện | Thêm validation bắt buộc ở service, cân nhắc thêm bảng `layout_zones` chuẩn hoá (tách khỏi JSON) nếu cần truy vấn/join sâu hơn |
| 2 | RBAC dựa string path whitelist/blacklist | Khó audit theo hành động cụ thể, khó UI hoá "chọn quyền theo module" như các hệ thống HRM/RBAC chuẩn bạn hay làm, dễ lỗi khi path API đổi (refactor route sẽ vỡ quyền) | Cân nhắc bổ sung lớp permission dạng `MODULE:ACTION` phía trên, path-list chỉ nên là cơ chế enforce tầng thấp, không phải nguồn sự thật duy nhất |
| 3 | `playlist_targets`/`emergency_broadcasts` polymorphic 3 cột nullable | Query luôn phải join 3 nhánh, dễ viết sai điều kiện WHERE, khó đặt FK constraint chặt (DB không tự đảm bảo đúng 1 cột có giá trị theo target_type) | Thêm CHECK constraint ở DB đảm bảo đúng 1 cột non-null theo target_type; viết 1 repository method chung duy nhất cho resolve, cấm gọi raw query rải rác |
| 4 | Bảng log lớn (`device_heartbeats`, `proof_of_plays`, `action_logs`) chưa có chiến lược partition/archive rõ ràng trong schema | Khi scale nhiều thiết bị, các bảng này phình cực nhanh, ảnh hưởng performance query dashboard và cả backup/restore | Thiết kế partition theo tháng ngay từ đầu (Postgres native partitioning), có job archive định kỳ ra cold storage |
| 5 | `device_commands` theo mô hình pull thuần | Độ trễ điều khiển phụ thuộc chu kỳ poll của thiết bị (không real-time), tăng tải DB nếu nhiều thiết bị poll dồn dập | Cân nhắc thêm kênh push nhẹ (MQTT/WebSocket) cho lệnh khẩn cấp (VD REBOOT gấp), giữ pull cho các lệnh không gấp; hoặc dùng long-polling để giảm số lần round-trip |
| 6 | Không thấy cơ chế versioning/rollback cho `playlists` đã APPROVED | Sửa playlist đã duyệt có thể ảnh hưởng ngay tới thiết bị đang phát mà không qua lại bước duyệt | Cân nhắc khoá sửa `playlist_items` khi playlist đã APPROVED (bắt buộc clone thành bản DRAFT mới để sửa), hoặc thêm bảng version lịch sử |
| 7 | `medias` không có trường liên kết tới khách hàng/hợp đồng quảng cáo cụ thể | Nếu mục tiêu kinh doanh có tính phí theo lượt phát (proof of play) cho khách hàng thuê không gian quảng cáo, thiếu liên kết billing | Thêm bảng `advertisers`/`contracts` nếu roadmap có tính năng bán không gian quảng cáo, join qua `medias` hoặc `playlist_items` |
| 8 | `device_credentials` không thấy cơ chế tự động rotate định kỳ trong schema (chỉ có field `rotated_at`) | Token sống quá lâu nếu không có job rotate chủ động sẽ tăng rủi ro bảo mật khi thiết bị bị đánh cắp | Thêm scheduled job rotate token định kỳ + endpoint force-rotate khi nghi ngờ lộ token |
| 9 | Thiếu bảng cấu hình cảnh báo ngưỡng (nhiệt độ, storage free, offline quá lâu) | Logic cảnh báo vận hành (alerting) phải hardcode ngưỡng trong code, khó tuỳ biến theo từng công ty/chi nhánh | Thêm bảng `alert_rules` (theo companyId) để admin tự cấu hình ngưỡng cảnh báo thay vì hardcode |
| 10 | `zones_json`, `payload_json`, `data_old/data_new` đều là jsonb tự do | Thiếu schema validation ở tầng DB, dễ lỗi runtime nếu FE/BE không đồng bộ format JSON | Dùng JSON schema validation (VD `class-validator` + DTO custom, hoặc `zod`) ở tầng service trước khi lưu, không tin tưởng input JSON thô |

---

## 8. ĐỀ XUẤT ROADMAP CẢI TIẾN (ưu tiên gợi ý)

1. **Ngắn hạn** (nên làm trước khi lên production): thêm CHECK constraint cho các cột polymorphic target, validate JSON schema tầng service, khoá sửa playlist đã APPROVED.
2. **Trung hạn**: thiết kế partition cho bảng log, thêm bảng `alert_rules`, bổ sung job rotate token định kỳ.
3. **Dài hạn** (nếu mở rộng mô hình kinh doanh): thêm phân hệ billing/advertiser nếu có nhu cầu bán không gian quảng cáo, cân nhắc kênh push nhẹ cho lệnh khẩn cấp thay vì pull thuần.

---

*Tài liệu này nên được cập nhật song song khi schema thay đổi — khuyến nghị lưu kèm trong repo dưới dạng `docs/SYSTEM-ARCHITECTURE.md` để không bị lệch với code thực tế.*
