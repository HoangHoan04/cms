# Ledio

Hệ thống quản trị và phát nội dung màn hình (digital signage): upload media, lập playlist/lịch phát, ghép thiết bị, phát video/ảnh trên TV box Android và máy Windows/Linux.

## Thành phần

| Thư mục              | Vai trò                           | Stack                          |
| -------------------- | --------------------------------- | ------------------------------ |
| `cms-admin`          | Cổng quản trị web                 | React 19, Vite, Tailwind       |
| `cms-api`            | Backend REST + Socket.IO          | NestJS 11, PostgreSQL, Redis   |
| `cms-player`         | Player web (SPA nhúng vào native) | React 19, Vite, HTML5`<video>` |
| `cms-player-desktop` | App kiosk Windows / Linux         | Electron                       |
| `cms-player-android` | App kiosk Android / TV box        | Kotlin WebView                 |

## Tài liệu

- [Đặc tả và kế hoạch phát triển](docs/DAC-TA-VA-KE-HOACH.md) — tính năng, tiêu chí nghiệm thu, lộ trình
- [Hướng dẫn sử dụng](docs/HUONG-DAN-SU-DUNG.md) — cài đặt, vận hành admin, ghép thiết bị, khuyến nghị encode video
- [Plan tối ưu hiệu năng](docs/PLAN-TOI-UU-HIEU-NANG.md) — rà soát 3 source, băng thông, đường truyền, render video

## Chạy nhanh (local)

```bash
# 1. API  (port 4310)  — cần PostgreSQL + Redis
cd cms-api && yarn install && yarn redis:start && yarn migration:run:dev && yarn start:dev

# 2. Admin (port 3015)
cd cms-admin && npm install && npm run dev

# 3. Player web (port 3010)
cd cms-player && npm install && npm run dev
```

Trình duyệt: admin `http://localhost:3510`, player `http://localhost:3010`, Swagger `http://localhost:4310/swagger`.
