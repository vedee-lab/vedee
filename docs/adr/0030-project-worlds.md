# 0030. Mỗi video tự dựng thế giới 3D của nó bằng three.js; core chỉ giữ phần không có diện mạo

Trạng thái: đề xuất (chủ kênh chọn hướng ngày 24/12/2026; duyệt khi gộp pull request)
Ngày: 24/12/2026

## Bối cảnh

Chủ kênh muốn Vedee là khung mở cho AI sáng tạo: mỗi video là một sáng tạo riêng, hạn chế dùng lại và khuôn giống nhau
(23/12/2026). Một phim thử 66 giây dựng bằng three.js ngoài Vedee được duyệt về hình, nhưng nằm ngoài Vedee thì không có phụ đề
theo giọng, không qua kiểm tra luật và không tới được cổng video.

## Các phương án

| Phương án | Được | Mất |
|---|---|---|
| Thư viện cảnh 3D có sẵn trong core | Dễ dùng cho mọi video | Sinh ra khuôn mới, đúng điều đang muốn tránh |
| Bộ dựng riêng, song song với Remotion | Nhanh nhất | Hai đường dựng, phải làm lại phụ đề, âm thanh, kiểm tra luật |
| Cảnh riêng của dự án vẽ three.js bên trong Remotion | Giữ nguyên phụ đề, giọng, bản đồ, mọi kiểm tra | Chậm hơn bộ dựng riêng |

## Quyết định

- Kit thêm `defineWorld`, `World` và `THREE` (`core/renderer/world.tsx`). Dự án hoặc kênh viết toàn bộ thế giới; core không có mẫu
  cảnh, vật liệu hay ánh sáng nào. Kit cũng xuất vài công cụ không mang diện mạo (`bakeNoise`, `wordTexture`, `Reflector`,
  `mergeGeometries`).
- Một tab có một WebGL renderer. Hình được đưa vào trang bằng `<img>` chứ không bằng `<canvas>`: canvas bị Chrome vẽ thành một lớp
  compositor riêng, làm khung có thể khác nhau giữa hai lần dựng (ca `World` của `test:render` giữ điều này).
- Dự án có thế giới 3D được dựng theo đoạn 150 khung trong nhiều trình duyệt (`core/cli/pieces.mjs`), vì mọi tab của một Chrome
  vẽ WebGL lần lượt trong một tiến trình. Chỗ cắt chỉ phụ thuộc độ dài video, nên số trình duyệt không đổi kết quả. Đây là
  chia đoạn trên một máy; việc hoãn render đám mây (ADR 0005) giữ nguyên.
- `vedee render --draft` cho mọi dự án: nửa cỡ, vẫn qua `vedee check`, không đo bố cục, không đổi trạng thái và khoá.

## Hệ quả

- Dự án không có thế giới 3D vẫn dựng như cũ, từng byte.
- Máy không nhìn được vào hình 3D: chữ vẽ trong thế giới và một bản đồ tự vẽ không bị kiểm tra nào bắt. Hai điều này chỉ được dặn
  ([guide/world.md](../guide/world.md)) và do đạo diễn nhìn.
- File ra chỉ giống nhau khi dựng bằng cùng một trình duyệt (`VEDEE_BROWSER`).
- Storyboard chưa tự đề xuất thế giới 3D: dự án khai cảnh trong `catalog.json` thì storyboard mới chọn được.
- Thêm phụ thuộc `three` (MIT). Xem lại khi có máy dựng dùng card đồ hoạ.
