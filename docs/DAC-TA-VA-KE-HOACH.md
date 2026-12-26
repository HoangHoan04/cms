# Ledio: đặc tả và kế hoạch phát triển

Cập nhật 27/12/2026. Bản để đọc và bình luận: [Ledio: đặc tả và kế hoạch phát triển](https://claude.ai/artifact/X9Qkw9VVoZhhChqtaNHchQ).

## Tóm tắt

Ledio dùng để chuỗi quán nhậu Tự Do điều khiển nội dung trên TV, máy chiếu và màn hình ở mọi chi nhánh. Phần khung đã có: thư viện, bố cục, duyệt, lịch, phát khi mất mạng, nhật ký phát. Trước khi chạy thật cần sửa ba chỗ:

- **Lịch có khung giờ không phát.** Đoạn so giờ trong cms-api luôn trả về sai, nên chỉ lịch “Cả ngày” chạy được. Khuyến mại theo giờ vì thế chưa dùng được.
- **Chưa có quyền theo chi nhánh.** Hầu hết API quản trị chỉ kiểm tra đã đăng nhập, nên tài khoản của một quán thấy và điều khiển được màn hình của mọi quán.
- **Cảnh báo email chưa gửi gì.** Trang sửa màn hình có công tắc bật, máy chủ chưa có phần gửi.

Thứ tự đề xuất: sửa lõi, chạy thử một quán, mở ra cả chuỗi, rồi mới làm thực đơn và mẫu khuyến mại. Tài liệu giả định Ledio chỉ phục vụ một công ty là Tự Do.

### Hoan đã chốt

1. **Quản lý quán tự đổi được nội dung.** Tài liệu hiểu là trong phạm vi quán mình và không phải chờ văn phòng duyệt. Văn phòng vẫn đặt được nội dung bắt buộc mà quán không gỡ được (T1, T11).
2. **Màn hình nối với Android box hoặc laptop.** Hai loại máy này bật tắt TV theo hai cách khác nhau (T4).
3. **Có lúc màn hình chuyển sang bóng đá hoặc truyền hình.** Vì vậy việc nhường màn hình là tính năng phải có (T10).

## Mô tả sản phẩm

Ledio giúp văn phòng Tự Do đưa đúng nội dung lên đúng màn hình ở từng quán, đúng giờ, và biết ngay màn hình nào đang hỏng.

| Người dùng | Phạm vi | Việc chính trong Ledio |
| --- | --- | --- |
| Marketing văn phòng | Mọi chi nhánh | Tải media, vẽ bố cục, lập danh sách phát, đặt lịch, gửi duyệt |
| Người duyệt | Mọi chi nhánh | Duyệt hoặc từ chối nội dung, phát khẩn cấp |
| Quản lý quán | Chi nhánh của mình | Tự đổi nội dung của quán, chuyển màn hình sang bóng đá hoặc truyền hình, bật tắt, chỉnh âm lượng |
| Kỹ thuật | Mọi chi nhánh | Ghép nối màn hình, theo dõi, gửi lệnh từ xa, cập nhật player |
| Quản trị | Toàn hệ thống | Chi nhánh, nhân viên, vai trò, phiên đăng nhập |

Màn hình được xếp theo ba cấp: chuỗi, chi nhánh, khu vực trong quán, ví dụ quầy bar, phòng riêng, mặt tiền. Lịch đặt ở cấp nào thì phát ở mọi màn hình bên dưới cấp đó. Ledio đã đặt lịch được cho một chi nhánh, một nhóm hoặc một màn hình, chưa đặt được cho cả chuỗi trong một lần.

### Kiến trúc

```mermaid
flowchart TD
  admin["<b>cms-admin</b><br/>Trang quản trị trên trình duyệt<br/>Nội dung, duyệt, lịch, màn hình<br/>Báo cáo, nhân sự, phân quyền"]
  api["<b>cms-api</b><br/>Máy chủ NestJS, Socket.IO<br/>Chọn nội dung cho từng màn hình<br/>PostgreSQL, Redis"]
  store["<b>Kho tệp</b><br/>Cloudinary hoặc S3"]
  player["<b>cms-player trong vỏ cms</b><br/>Vỏ Electron cho laptop Windows và Linux<br/>Vỏ Kotlin WebView cho Android box từ Android 5<br/>Lưu tệp trên máy, giữ lượt phát chờ gửi"]
  screen["<b>Màn hình tại quán</b><br/>TV, máy chiếu, màn hình; mỗi màn một máy phát<br/>Ledio chưa tự bật tắt được TV và máy chiếu"]
  admin <-->|REST| api
  api --> store
  api <-->|"lịch, lệnh xuống; nhịp, lượt phát lên"| player
  store -->|tải tệp| player
  player --> screen
```

Mọi thành phần đi qua cms-api, player vẫn phát khi mất mạng.

### Luồng chính

1. Màn hình mới hiện mã 6 số. Kỹ thuật nhập mã trên trang quản trị, rồi duyệt kích hoạt.
2. Biên tập tải tệp, chọn bố cục, xếp tệp vào từng vùng và gửi duyệt.
3. Sau khi được duyệt, danh sách phát mới đặt lịch được cho một màn hình, một nhóm hoặc một chi nhánh.
4. Máy chủ chọn nội dung cho từng màn hình: khẩn cấp trước, rồi tới lịch có số ưu tiên nhỏ nhất.
5. Player tải tệp về máy, phát, rồi gửi từng lượt phát về máy chủ.

## Hiện trạng

Kết quả dưới đây lấy từ việc đọc mã nguồn nhánh main của cả 4 repo. Hệ thống chưa được chạy thử trong lần rà này. Riêng lỗi khung giờ đã được chạy lại bằng đúng đoạn mã và đúng phiên bản thư viện.

### Đã có

| Nhóm | Tính năng |
| --- | --- |
| Nội dung | Video, ảnh, âm thanh, HTML5, stream; tải từ máy, đường dẫn, YouTube; tối đa 200 MB mỗi tệp; tự chuyển mã video nếu máy chủ có ffmpeg |
| Bố cục | Trình vẽ nhiều vùng, độ phân giải tuỳ chỉnh |
| Danh sách phát | Nhiều vùng, xem trước, vòng duyệt nháp, chờ duyệt, đã duyệt, từ chối |
| Lịch | Theo ngày, thứ, tháng; khung giờ; ưu tiên; cảnh báo trùng lịch |
| Khẩn cấp | Chiếm màn hình ngay, có thời hạn, kèm chữ chạy |
| Màn hình | Ghép nối, nhóm, theo dõi CPU, RAM, nhiệt độ, dung lượng; chụp màn hình, khởi động lại, xoá bộ nhớ đệm, cập nhật ứng dụng |
| Player | Phát từ tệp đã lưu khi mất mạng, giữ lượt phát chờ gửi, tự dọn bộ nhớ |
| Báo cáo | Tỷ lệ sẵn sàng, lượt phát, nhật ký thao tác, xuất Excel |
| Quản trị | Công ty, chi nhánh, phòng ban, nhân viên, vai trò, phiên đăng nhập |

### Cần sửa hoặc làm nốt

| Mã | Vấn đề | Hậu quả | Nơi thấy |
| --- | --- | --- | --- |
| S1 | Giờ của khung giờ bị đọc thành ngày không hợp lệ | Lịch có khung giờ không bao giờ phát, cảnh báo trùng khung giờ cũng sai. Lịch theo thứ còn tính sai phần sau nửa đêm, vì lấy thứ của ngày mới | [playlist-target.helper.ts](https://github.com/HoangHoan04/cms-api/blob/main/src/common/helpers/playlist-target.helper.ts) |
| S2 | Chỉ API vai trò kiểm tra quyền; danh sách màn hình không giới hạn theo chi nhánh của người đăng nhập | Ai đăng nhập được cũng gọi được API ngoài quyền, và thấy màn hình của mọi quán | [role.controller.ts](https://github.com/HoangHoan04/cms-api/blob/main/src/modules/role/role.controller.ts), [device.service.ts](https://github.com/HoangHoan04/cms-api/blob/main/src/modules/device/device.service.ts) |
| S3 | Kết nối thời gian thực không xác thực | Người ngoài biết mã thiết bị có thể giả làm màn hình đang bật và nghe được lệnh | [socket.service.ts](https://github.com/HoangHoan04/cms-api/blob/main/src/modules/socket/socket.service.ts) |
| S4 | Màn hình không thuộc nhóm nào vượt qua được bước kiểm tra chủ lịch | Một thiết bị có thể đổi thứ tự hoặc xoá lịch của thiết bị khác | [device.service.ts](https://github.com/HoangHoan04/cms-api/blob/main/src/modules/device/device.service.ts) |
| S5 | Có ô bật cảnh báo email, không có phần gửi | Màn hình tắt mà không ai được báo | [device-cron.service.ts](https://github.com/HoangHoan04/cms-api/blob/main/src/modules/device/device-cron.service.ts) |
| S6 | Biểu mẫu khẩn cấp cho chọn “Tất cả”, máy chủ từ chối | Không phát khẩn cấp toàn hệ thống trong một lần | [emergency-broadcast.service.ts](https://github.com/HoangHoan04/cms-api/blob/main/src/modules/emergency-broadcast/emergency-broadcast.service.ts) |
| S7 | Player chỉ lưu nội dung đang phát, không lưu lịch sắp tới | Khi mất mạng, lịch không tự chuyển và đợt khẩn cấp không tự hết | [resolveContent.ts](https://github.com/HoangHoan04/cms-player/blob/main/src/core/resolver/resolveContent.ts) |
| S8 | Hàng chờ gửi tối đa 5.000 mục | Với spot 10 giây và một vùng, chỉ giữ được khoảng 14 giờ lượt phát, không phải 7 ngày như ghi chú | [outbox.ts](https://github.com/HoangHoan04/cms-player/blob/main/src/core/offline/outbox.ts) |
| S9 | Nút “Tắt màn hình” tắt cả máy phát, lệnh “Bật” luôn thất bại | Tắt xong phải cử người tới bật | [systemActions.ts](https://github.com/HoangHoan04/cms/blob/main/cms-player-desktop/src/systemActions.ts) |
| S10 | API quản lý bản cập nhật đã có, trang quản trị chưa có màn hình | Phải đăng bản player mới bằng công cụ ngoài | [app-release](https://github.com/HoangHoan04/cms-api/tree/main/src/modules/app-release) |
| S11 | Báo cáo lượt phát nạp mọi dòng vào bộ nhớ; Excel chỉ xuất trang đang xem; dữ liệu cũ không được dọn | Báo cáo chậm dần khi thêm quán, tệp Excel thiếu dòng | [proof-of-play.service.ts](https://github.com/HoangHoan04/cms-api/blob/main/src/modules/proof-of-play/proof-of-play.service.ts) |
| S12 | Mã PIN mặc định của player nằm công khai trong tệp cấu hình | Người đứng cạnh máy có thể vào phần cài đặt | [runtime-config.json](https://github.com/HoangHoan04/cms-player/blob/main/public/runtime-config.json) |
| S13 | Chưa có bài kiểm thử tự động nào | Lỗi như S1 lọt qua CI | cms-api, cms-admin, cms-player |
| S14 | Tuỳ chọn “Phát xen kẽ” được lưu nhưng máy chủ không dùng khi chọn nội dung | Người dùng bật mà không thấy khác gì | [device.service.ts](https://github.com/HoangHoan04/cms-api/blob/main/src/modules/device/device.service.ts) |

## Phần mềm tương tự

Xibo là mẫu tham khảo gần nhất cho Tự Do: mã nguồn mở, có bảng thực đơn, nhóm màn hình và lệnh bật tắt. ScreenCloud là mẫu tốt cho phần bật tắt TV theo giờ.

### Mã nguồn mở

Số sao và giấy phép lấy từ GitHub ngày 26/12/2026.

| Dự án | Sao | Giấy phép | Điểm nổi bật | Ledio nên học |
| --- | --- | --- | --- | --- |
| [Xibo CMS](https://github.com/xibosignage/xibo-cms) | 527 | AGPL-3.0 | [Hơn 250 tính năng](https://account.xibosignage.com/features); [bảng thực đơn](https://docs.xibosignage.com/media/media_menuboards) theo nhóm món, đánh dấu được món hết | Sửa món một chỗ, màn hình tự đổi mà không sửa bố cục (T8); [lệnh bật tắt màn hình](https://docs.xibosignage.com/displays/displays_command_functionality) (T4) |
| [Anthias](https://github.com/Screenly/Anthias) | 3.786 | Xem tệp LICENSE | Chạy trên Raspberry Pi và PC; [một máy điều khiển vài chục màn](https://anthias.screenly.io/features/) | Mã API riêng cho từng script, thu hồi được (T18) |
| [piSignage Server](https://github.com/colloqi/pisignage-server) | 449 | MIT | Máy chủ Node.js quản lý player piSignage trong mạng nội bộ | Cách phục vụ nhiều màn trong một mạng quán (T16) |
| [ScreenTinker](https://github.com/screentinker/screentinker) | 336 | MIT | [Ghép nhiều màn, màn cảm ứng, nhật ký phát, REST API](https://www.getapp.com/all-software/a/screentinker/) | Cách làm ghép màn trên nền JavaScript (T17) |
| [FreeKiosk](https://github.com/RushB-fr/freekiosk) | 844 | MIT | Khoá máy Android ở chế độ kiosk | Khoá TV box để khách và nhân viên không thoát ra được |
| [Garlic-Hub](https://github.com/garlic-signage/garlic-hub) | 153 | AGPL-3.0 | Dùng chuẩn mở SMIL cho danh sách phát | Định dạng lịch đủ để máy tự chạy khi mất mạng (T3) |

Xibo và Garlic-Hub dùng AGPL-3.0. Nên học cách làm, không chép mã vào Ledio nếu Ledio không mở mã nguồn. Thư viện MIT dùng được, kèm ghi công.

### Thương mại

| Sản phẩm | Hướng tới | Điểm đáng học | Giá công khai |
| --- | --- | --- | --- |
| [ScreenCloud](https://help.screencloud.com/en/articles/10749158-hdmi-cec-and-screencloud-what-you-can-do-and-which-devices-are-supported) | Doanh nghiệp, chuỗi | Bật tắt TV và chuyển cổng HDMI theo giờ qua HDMI-CEC; tự quay về cổng của máy phát khi có người đổi kênh | [20 đến 30 USD](https://www.crowntv-us.com/blog/screencloud-vs-optisigns-vs-yodeck/) mỗi màn mỗi tháng |
| [Yodeck](https://www.crowntv-us.com/blog/screencloud-vs-optisigns-vs-yodeck/) | Cửa hàng nhỏ | Hơn 400 mẫu theo ngành, miễn phí một màn | 8 đến 16 USD mỗi màn mỗi tháng |
| [OptiSigns](https://www.crowntv-us.com/blog/screencloud-vs-optisigns-vs-yodeck/) | Cửa hàng, văn phòng | Hơn 160 ứng dụng, tương tác bằng cảm ứng và mã QR | 10 đến 45 USD mỗi màn mỗi tháng |
| [Samsung VXT](https://www.samsung.com/vn/business/display-solutions/vxt-cms/) | Màn hình Samsung | Mẫu thiết kế, hẹn giờ bật tắt theo ngày nghỉ, email khi máy nóng | Theo mức sử dụng |

Giá ScreenCloud, Yodeck và OptiSigns lấy từ bài so sánh của CrownTV, một bên cùng ngành, nên cần kiểm tra lại trên trang của từng hãng trước khi so chi phí.

## Tính năng nên thêm

Chín mục “Phải có” đủ để văn phòng điều khiển cả chuỗi và từng quán tự đổi nội dung của mình. Sáu mục “Nên có” giúp làm nội dung nhanh hơn và ít sai hơn. Hoan có thể đổi ưu tiên ngay trong bảng.

Độ lớn: Nhỏ là sửa trong một repo, Vừa là hai repo, Lớn là từ ba repo trở lên hoặc cần thiết bị thật.

| Mã | Tính năng | Lợi ích cho Tự Do | Tham khảo | Ưu tiên | Độ lớn |
| --- | --- | --- | --- | --- | --- |
| T1 | Phân quyền theo chi nhánh | Quản lý quán toàn quyền với màn hình quán mình, không đụng được quán khác | Đề xuất riêng | Phải có | Vừa |
| T2 | Cảnh báo qua Telegram và email khi màn hình mất kết nối, nóng, sắp đầy bộ nhớ, gộp theo quán | Văn phòng và quán biết màn hỏng trước giờ đông khách | Samsung VXT | Phải có | Vừa |
| T3 | Lưu lịch 7 ngày trên máy phát | Mạng của quán chập chờn vẫn đổi nội dung đúng giờ | Garlic-Hub | Phải có | Vừa |
| T4 | Bật tắt hình theo giờ mở cửa của từng quán, cho TV nối Android box, TV nối laptop và máy chiếu | Nhân viên không phải đi bật tắt từng màn, đỡ tốn điện và bóng đèn máy chiếu | ScreenCloud, Xibo | Phải có | Lớn |
| T5 | Đặt lịch, gửi lệnh, chỉnh âm lượng cho cả chuỗi, nhiều quán hoặc một khu vực trong quán | Đổi nội dung mọi quán trong một lần thao tác | Xibo | Phải có | Vừa |
| T6 | Gỡ khẩn một media khỏi mọi màn hình | Sửa sai giá hoặc nội dung lỗi trong vài phút | Đề xuất riêng | Phải có | Vừa |
| T7 | Trang quản lý bản cập nhật player, phát hành theo nhóm | Thử ở một quán trước khi cập nhật cả chuỗi | Xibo | Phải có | Nhỏ |
| T8 | Thực đơn và bảng giá: sửa món, giá, đánh dấu hết món; giá riêng theo quán | Đổi giá một lần, không phải làm lại ảnh | Xibo | Nên có | Lớn |
| T9 | Mẫu khuyến mại và sự kiện, chỉ thay chữ và ảnh | Ra khuyến mại mới không cần chờ thiết kế | Yodeck, Samsung VXT | Nên có | Lớn |
| T10 | Nhường màn hình cho bóng đá hoặc truyền hình, hết giờ tự quay lại | Không phải rút dây, không quên bật lại | ScreenCloud | Phải có | Lớn |
| T11 | Quản lý quán tự đổi nội dung của quán; văn phòng đặt được phần bắt buộc | Quán tự đăng sinh nhật, ban nhạc, món trong ngày mà không phải chờ văn phòng | Đề xuất riêng | Phải có | Vừa |
| T12 | Thư mục, thẻ và hạn dùng của media | Khuyến mại hết hạn tự ngừng phát | Xibo | Nên có | Vừa |
| T13 | Đánh dấu nội dung rượu bia, bắt buộc có dòng cảnh báo, lưu hồ sơ của nhãn hàng | Tránh phát quảng cáo bia thiếu cảnh báo | Nghị định 24/2020 | Nên có | Vừa |
| T14 | Báo khi tệp không khớp kích thước vùng phát | Tránh viền đen và hình méo khi quán dùng nhiều loại màn | Đề xuất riêng | Nên có | Nhỏ |
| T15 | Trang tổng quan theo quán: số màn đang chạy, màn lỗi, nội dung đang phát | Nhìn một trang biết quán nào có vấn đề | Đề xuất riêng | Nên có | Vừa |
| T16 | Tải tệp một lần cho cả quán, các máy lấy lại từ nhau | Không nghẽn mạng khi quán có nhiều màn | piSignage | Để sau | Lớn |
| T17 | Phát đồng bộ nhiều màn, ghép thành một hình lớn | Dùng cho tường màn hình | Xibo, ScreenTinker | Để sau | Lớn |
| T18 | API mở, nối phần mềm bán hàng của quán | Giá và món hết tự cập nhật lên thực đơn | Anthias | Để sau | Vừa |
| T19 | Đăng nhập hai lớp | Bảo vệ tài khoản điều khiển được cả chuỗi | Xibo | Để sau | Vừa |
| T20 | Báo cáo lượt phát PDF cho nhãn hàng tài trợ | Đối chiếu khi hãng bia trả tiền để phát | Xibo | Để sau | Vừa |

Chưa nên làm lúc này:

- Player riêng cho TV Samsung (Tizen) và LG (webOS), vì mỗi nền thêm một bản phải bảo trì. Cắm TV box rẻ hơn cho giai đoạn đầu.
- Đếm khách bằng camera, vì [Nghị định 342/2025](https://vision-associates.com/vi/highlights-of-new-decree-providing-guidelines-for-law-on-advertising/) giới hạn việc thu thập dữ liệu cá nhân.
- Bán quảng cáo tự động qua sàn, vì màn hình của quán chủ yếu phát nội dung của Tự Do.

## Đặc tả

Phần này gồm quy tắc hệ thống phải giữ, tiêu chí nhận của tính năng mới, dữ liệu cần thêm và yêu cầu vận hành. Các con số giới hạn là đề xuất, Hoan sửa được.

### Quy tắc phát

1. Đợt khẩn cấp đang hiệu lực luôn thắng mọi lịch.
2. Sau khẩn cấp là nội dung bắt buộc của văn phòng, rồi nội dung của quán, rồi nội dung chung của chuỗi. Đây là quy tắc mới, làm ở T11. Trong cùng một cấp, số ưu tiên nhỏ hơn thắng; bằng nhau thì lịch tạo trước thắng.
3. Lịch chỉ hiệu lực khi danh sách phát đã duyệt, đúng khoảng ngày, đúng kiểu lặp, đúng khung giờ và không rơi vào ngày loại trừ.
4. Khung giờ được phép qua nửa đêm, ví dụ 17:00 đến 01:00, vì quán mở khuya. Phần sau nửa đêm tính cho ngày bắt đầu.
5. Giờ tính theo múi giờ của màn hình, không có thì theo chi nhánh, không có nữa thì theo giờ Việt Nam.
6. Danh sách phát đã duyệt thì không sửa được nội dung, muốn đổi thì tạo bản mới. Quản lý quán tự duyệt được danh sách phát của quán mình. Riêng giá và món hết (T8) sửa được, vì đó là dữ liệu.
7. Mỗi lượt phát ghi lại màn hình, media, danh sách phát, giờ bắt đầu, số giây và kết quả.
8. Hết đợt khẩn cấp hoặc hết khung giờ thì player tự chuyển, kể cả khi mất mạng. Đây là quy tắc mới, làm ở T3.

### Tính năng phải có

| Mã | Hệ thống phải làm | Coi là xong khi |
| --- | --- | --- |
| S1 | So khung giờ đúng theo múi giờ của màn hình, kể cả khung qua nửa đêm | Lịch 17:00 đến 01:00 phát đúng trong giờ và dừng ngoài giờ; có kiểm thử cho cả ngày loại trừ |
| S2, T1 | Mọi API quản trị kiểm tra vai trò và chi nhánh của người đăng nhập | Quản lý quán A đổi được nội dung quán A nhưng không đọc, không điều khiển được màn hình quán B, thử trên mọi API; tài khoản văn phòng thấy mọi quán |
| S3, S4 | Kết nối thời gian thực cần mã đăng nhập hoặc mã thiết bị; thiết bị chỉ đụng được lịch của mình | Kết nối không mã bị từ chối; xoá lịch của thiết bị khác bị từ chối |
| T2 | Báo khi mất kết nối quá 5 phút trong giờ mở cửa, nhiệt độ hoặc bộ nhớ vượt ngưỡng; báo lại khi hồi phục | Rút mạng một màn hình thì nhận tin trong 7 phút; cả quán mất mạng chỉ gửi một tin |
| T3 | Gửi trước lịch và tệp của 7 ngày tới | Rút mạng 24 giờ, player vẫn đổi đúng lịch và dừng đúng đợt khẩn cấp |
| T4 | Bật tắt hình theo giờ mở cửa hoặc bằng nút bấm, tách khỏi tắt máy phát. Android box: cho TV tắt bật theo qua HDMI-CEC. Laptop: ngắt tín hiệu hình để TV tự vào chế độ chờ. Máy chiếu có cổng mạng: dùng PJLink | Một TV nối Android box, một TV nối laptop và một máy chiếu tự bật tắt đúng giờ trong 7 ngày; màn không hỗ trợ thì hiện hình đen và báo rõ trên trang quản trị |
| T5 | Chọn cả chuỗi, nhiều quán hoặc một khu vực khi đặt lịch, phát khẩn cấp, gửi lệnh; đặt âm lượng theo khung giờ | Một lần bấm đổi được nội dung mọi quán, có danh sách màn chưa nhận; màn đánh dấu quay ra đường luôn tắt tiếng |
| T6 | Một nút gỡ media khỏi mọi danh sách phát và khỏi bộ nhớ player | Màn hình đang có mạng ngừng phát trong 1 phút; máy ngoại tuyến gỡ ngay khi có mạng; có danh sách máy chưa gỡ |
| T7 | Tải bộ cài lên, chọn quán thử trước, rồi mở cho tất cả; dừng phát hành được | Quán thử cập nhật trước; bấm dừng thì máy chưa cập nhật giữ bản cũ |
| T10 | Quản lý quán bấm “Nhường màn hình”, chọn một màn, một khu vực hoặc cả quán và giờ trả lại. Ledio ngừng tiếng, chuyển cổng HDMI nếu TV cho phép, không thì nhân viên đổi cổng bằng điều khiển | Màn đang nhường không bị báo hỏng và không ghi lượt phát; tới giờ, Ledio phát lại đúng lịch, màn phải đổi cổng bằng tay thì nhắc quản lý quán; có nhật ký ai nhường, từ khi nào |
| T11 | Quản lý quán tải tệp, tạo danh sách phát, đặt lịch cho màn hình quán mình mà không chờ văn phòng duyệt; văn phòng đánh dấu được nội dung bắt buộc | Nội dung quán A không hiện ở quán B; quán không gỡ được nội dung bắt buộc; văn phòng xem được ai đổi gì, lúc nào, và gỡ được nội dung của quán |

### Tính năng nên có

| Mã | Hệ thống phải làm | Coi là xong khi |
| --- | --- | --- |
| T8 | Danh mục món dùng chung, giá riêng theo quán, trạng thái hết món; vùng thực đơn trong bố cục | Đổi giá một món, màn hình đang có mạng đổi trong 1 phút; quán có giá riêng giữ giá của quán |
| T9 | Văn phòng tạo mẫu, khoá logo và màu; người dùng chỉ điền chữ, ảnh, giờ | Quản lý quán làm xong một tấm khuyến mại từ mẫu trong 5 phút, không cần phần mềm khác |
| T12 | Đặt ngày bắt đầu và hết hạn cho media; lọc theo thư mục, thẻ | Media hết hạn tự rời vòng phát, kể cả khi mất mạng |
| T13 | Ô đánh dấu “có quảng cáo rượu bia”; chọn một câu cảnh báo theo quy định hoặc xác nhận ảnh đã có sẵn; gắn nhãn hàng và giấy tờ | Không đặt lịch được khi thiếu cảnh báo, kể cả nội dung do quán tự đăng; media đánh dấu từ 15 độ trở lên bị chặn |
| T14 | So kích thước tệp với vùng phát lúc xếp danh sách | Tệp lệch tỷ lệ có cảnh báo kèm kích thước nên dùng |
| T15 | Mỗi quán một dòng: số màn chạy, số màn lỗi, lần cuối đổi nội dung | Bấm một quán mở được danh sách màn hình kèm ảnh chụp mới nhất |

### Dữ liệu cần thêm

| Bảng | Trường chính | Phục vụ |
| --- | --- | --- |
| user\_branches | tài khoản, chi nhánh được phép; văn phòng có cờ “mọi chi nhánh” | T1, T11 |
| alert\_rules, alert\_events | điều kiện, ngưỡng, nơi nhận; lúc mở, lúc đóng | T2 |
| opening\_hours | chi nhánh, thứ, giờ mở, giờ đóng, ngày nghỉ | T2, T4 |
| display\_controls | màn hình, loại (CEC, PJLink, không hỗ trợ), địa chỉ, cổng HDMI, lần thử cuối | T4, T10 |
| volume\_schedules | màn hình hoặc nhóm, khung giờ, mức âm lượng | T5 |
| menu\_items, menu\_prices | món, nhóm, ảnh, hết món; giá theo chi nhánh | T8 |
| templates | bố cục, phần khoá, phần cho điền | T9 |
| screen\_handovers | màn hình, người nhường, từ giờ, tới giờ | T10 |
| media\_documents | media, nhãn hàng, câu cảnh báo, số văn bản, ngày hết hạn, tệp | T13 |

Bảng media thêm chiều rộng, chiều cao, ngày bắt đầu, ngày hết hạn và chi nhánh sở hữu. Danh sách phát thêm chi nhánh sở hữu, lịch thêm cờ “bắt buộc”. Khu vực trong quán dùng lại bảng nhóm màn hình đang có, vì mỗi nhóm đã gắn với một chi nhánh.

### Yêu cầu vận hành

| Mục | Yêu cầu đề xuất |
| --- | --- |
| Quy mô mục tiêu | 500 màn hình trên một máy chủ, 5 triệu lượt phát mỗi tháng; chỉnh lại khi có số quán và số màn thật |
| Phát liên tục | 14 ngày không treo, không khung đen quá 1 giây giữa hai tệp |
| Ngoại tuyến | Phát đúng lịch 7 ngày, giữ đủ lượt phát 7 ngày với spot 10 giây |
| Đổi nội dung | Tới màn hình đang có mạng trong 1 phút, chưa tính giờ tải tệp |
| Mạng của quán | Tải tệp mới ngoài giờ đông khách, đặt được giới hạn tốc độ tải |
| Báo cáo | Mở báo cáo 30 ngày trong 3 giây |
| Lưu trữ | Nhịp thiết bị 90 ngày; lượt phát 24 tháng, cần luật sư xác nhận |
| Bảo mật | Không mật khẩu hay PIN mặc định trong mã nguồn; mỗi player một PIN; giới hạn số lần thử mã ghép nối |
| Sao lưu | Cơ sở dữ liệu mỗi ngày, thử khôi phục mỗi quý |
| Tương thích | Android 5 trở lên với WebView từ Chrome 70, Windows 10 trở lên, Linux x64 |
| Kiểm thử | Quy tắc phát và quyền theo chi nhánh đều có kiểm thử chạy trong CI |

## Kế hoạch phát triển

Kế hoạch đi từ sửa lõi, tới một quán thử, tới cả chuỗi, rồi mới tới thực đơn và khuyến mại. Mỗi giai đoạn kết thúc bằng một cổng kiểm tra thay vì một ngày cố định. Tiến độ phụ thuộc nhiều nhất vào ba việc ngoài phần code: máy chủ thật, một quán chịu thử và 14 ngày chạy thử.

```mermaid
flowchart TD
  p1["<b>Giai đoạn 1: Sửa lõi</b><br/>S1 đến S4, S6, S8, S11 đến S14 và T1:<br/>lịch theo giờ, quyền theo chi nhánh<br/>Chủ yếu ở cms-api"]
  g1{{"<b>Cổng 1</b><br/>Kiểm thử quyền và khung giờ đều qua;<br/>thử xong trên một laptop và một Android box"}}
  p2["<b>Giai đoạn 2: Chạy thử một quán</b><br/>T2, T3, T4, T7: cảnh báo, chạy khi mất mạng,<br/>bật tắt theo giờ, cập nhật player<br/>Cả 4 repo, máy chủ thật, TV và máy chiếu thật"]
  g2{{"<b>Cổng 2</b><br/>Mọi màn hình của quán thử chạy 14 ngày,<br/>không lỗi làm màn hình đen"}}
  p3["<b>Giai đoạn 3: Mở ra cả chuỗi</b><br/>T5, T6, T10 đến T15: điều khiển nhiều quán,<br/>quán tự đổi nội dung, nhường màn cho bóng đá<br/>Mở theo từng đợt vài quán, không mở cùng lúc"]
  g3{{"<b>Cổng 3</b><br/>Văn phòng đổi nội dung mọi quán trong một lần bấm;<br/>quán chỉ đổi được màn của mình"}}
  p4["<b>Giai đoạn 4: Thực đơn và khuyến mại</b><br/>T8, T9: thực đơn và bảng giá, mẫu khuyến mại<br/>T16 đến T20 làm khi có nhu cầu thật"]
  p1 --> g1 --> p2 --> g2 --> p3 --> g3 --> p4
```

Chưa đạt cổng thì chưa sang giai đoạn sau. S5, S7, S9, S10 được giải quyết trong T2, T3, T4 và T7 ở giai đoạn 2.

### Thứ tự trong giai đoạn 1

1. S1, vì đây là lỗi làm lịch theo giờ không phát. Viết kiểm thử tái hiện lỗi trước, gồm cả khung giờ qua nửa đêm, rồi sửa.
2. S2, S3, S4 và T1: quyền theo chi nhánh, kết nối thời gian thực. Phải xong trước khi phát tài khoản cho quản lý quán.
3. S6, S14: cho phát khẩn cấp tới tất cả; nối hoặc bỏ tuỳ chọn phát xen kẽ.
4. S8, S11: giữ đủ lượt phát, tính báo cáo bằng truy vấn, xuất đủ dòng, dọn dữ liệu cũ.
5. S12, S13: PIN riêng từng máy, mở rộng kiểm thử tự động.

### Việc cần chuẩn bị ngoài phần code

- [ ] Chọn máy chủ thử và máy chủ thật, để làm triển khai tự động
- [ ] Lập danh sách màn hình theo quán: loại (TV, máy chiếu, màn hình), hãng, đời máy, thiết bị đang nối, vị trí
- [ ] Chọn một quán chạy thử, có ít nhất một TV và một máy chiếu
- [ ] Một laptop và một Android box đúng loại quán đang dùng, để thử bộ cài; Android box cần có HDMI-CEC
- [ ] Đo tốc độ mạng của quán vào giờ đông khách
- [ ] Nhờ luật sư xem phần quảng cáo rượu bia trong quán, và Nghị định 342 có áp dụng cho màn hình trong quán không
- [ ] Tra nhãn hiệu và tên miền Ledio, nếu sau này bán cho đơn vị khác

## Quy định cần theo

Quảng cáo rượu bia là phần quán cần chú ý nhất: quảng cáo tại nơi bán rượu bia cũng phải có câu cảnh báo tác hại. Phần này là tóm tắt để lên tính năng, không thay cho tư vấn pháp lý.

| Quy định | Nội dung liên quan | Tính năng |
| --- | --- | --- |
| [Luật Phòng, chống tác hại của rượu, bia](https://hethongphapluat.com/luat-phong-chong-tac-hai-cua-ruou-bia-2019/dieu-12), Điều 12 | Không khuyến khích uống; không dùng hình ảnh hoặc nhắm tới người chưa đủ 18 tuổi; quảng cáo phải có cảnh báo tác hại | T13 |
| Cùng luật, [Điều 5](https://thuvienphapluat.vn/hoi-dap-phap-luat/quang-cao-ruou-tren-15-do-duoc-quang-cao-khong-327908.html) và [Điều 13](https://hethongphapluat.com/luat-phong-chong-tac-hai-cua-ruou-bia-2019/dieu-13) | Cấm quảng cáo rượu từ 15 độ. Bia từ 5,5 độ và rượu từ 5,5 đến dưới 15 độ không quảng cáo ngoài trời, trừ biển hiệu của quán | T13 |
| [Nghị định 24/2020/NĐ-CP](https://vinhcuu.dongnai.gov.vn/Lists/VanBan/Attachments/147/24_2020_ND-CP_425470.pdf), Điều 5 | Tại nơi bán rượu bia, quảng cáo phải có câu cảnh báo bằng chữ rõ nét hoặc bằng bản ghi âm, ghi hình; chọn một trong ba câu có sẵn trong Nghị định | T13 |
| [Luật 75/2025/QH15](https://thuvienphapluat.vn/van-ban/Thuong-mai/Luat-Quang-cao-sua-doi-2025-so-75-2025-QH15-555035.aspx), hiệu lực 01/01/2026 | Màn hình quảng cáo ngoài trời không dùng âm thanh; chủ màn hình phải có biện pháp chống tấn công mạng. Liên quan tới màn quay ra đường | T5, S2, S3 |
| [Nghị định 342/2025/NĐ-CP](https://thuvienphapluat.vn/van-ban/Thuong-mai/Nghi-dinh-342-2025-ND-CP-huong-dan-Luat-Quang-cao-687658.aspx) Điều 20, hiệu lực 15/02/2026 | Lưu tên sản phẩm, lịch phát, đơn vị chịu trách nhiệm, lịch sử hiển thị; gỡ nội dung vi phạm khi được yêu cầu. Cần luật sư xác nhận có áp dụng cho màn hình trong quán không | T6, T13, S8, S11 |
| [Luật Quảng cáo hợp nhất](https://luatvietnam.vn/thuong-mai/van-ban-hop-nhat-88-vbhn-vpqh-nam-2025-do-van-phong-quoc-hoi-ban-hanh-hop-nhat-luat-quang-cao-409764-d5.html) Điều 31 | Màn hình ngoài trời từ 20 m² một mặt cần giấy phép xây dựng | Lưu giấy phép trong hồ sơ màn hình |

## Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Quán dùng nhiều đời TV, có máy không nhận lệnh HDMI-CEC; [không phải cổng HDMI nào trên TV cũng hỗ trợ](https://help.screencloud.com/en/articles/10749158-hdmi-cec-and-screencloud-what-you-can-do-and-which-devices-are-supported) | Thử từng đời TV và từng mẫu Android box ở quán chạy thử, lập danh sách máy hỗ trợ; máy còn lại hiện hình đen |
| Nhiều màn hình cùng tải video làm chậm mạng của quán | Tải ngoài giờ đông khách, giới hạn tốc độ; nếu chưa đủ thì làm sớm T16 |
| Máy chiếu không có cổng mạng nên không dùng được PJLink | Ghi rõ trong danh sách màn hình; bật tắt tay hoặc chọn máy có cổng mạng khi mua mới |
| TV box yếu, WebView cũ làm video giật | Chốt một hoặc hai mẫu TV box cho cả chuỗi sau khi thử ở cổng 1 |
| Player vỏ cũ và vỏ mới chạy lẫn khi cập nhật | Cập nhật theo quán (T7), máy chủ hỗ trợ cả bản liền trước |
| Phát bóng đá, nhạc, video YouTube trong quán khi chưa có quyền | Yêu cầu xác nhận quyền sử dụng khi nhập media; hỏi nhà đài về gói dành cho địa điểm kinh doanh |
| Tệp tự chuyển sang catbox.moe khi tải video nhập từ YouTube lên kho chính bị lỗi | Bỏ đường dự phòng này, vì đây là nơi lưu tệp công khai của bên thứ ba |
| Laptop tự ngủ, bị gập nắp, tự cập nhật Windows hoặc nhân viên dùng vào việc khác | Viết hướng dẫn cài đặt nguồn điện, gập nắp và giờ cập nhật cho laptop; dùng tài khoản Windows riêng cho Ledio; ưu tiên Android box khi mua mới |
| Quán tự đăng nội dung sai giá, sai hình ảnh thương hiệu hoặc thiếu cảnh báo rượu bia | Nhật ký thay đổi cho văn phòng (T11), gỡ khẩn (T6), kiểm tra cảnh báo khi đặt lịch (T13) |
