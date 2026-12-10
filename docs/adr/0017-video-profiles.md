# 0017. Hồ sơ video: guide và viral

Trạng thái: đã duyệt (10/12/2026, chủ kênh); code đã vào `main` ở #191
Ngày: 08/12/2026

## Bối cảnh

Bộ quy chuẩn video ([video-standard](../reference/video-standard.md)) có hai loại video: hướng dẫn / phim tài liệu và
giải trí / viral. Viral cần nhịp cắt nhanh, nhiều chuyển cảnh nổi bật, rung, tăng tốc; L-008 (calm-motion) hiện giới hạn
một chuyển cảnh đặc biệt, hai focus, một morph mỗi video, nên viral không đạt được mà không đụng luật.

## Quyết định

- Kênh có khoá tuỳ chọn `profile` trong `channel.json`: `guide` (mặc định khi bỏ trống) hoặc `viral`.
- Một luật nền có thể có `profiles.<tên>` trong `core/laws.json`: các số thay cho `tolerance` với kênh thuộc hồ sơ đó.
  `tolerance(group, profile)` đọc qua `core/pipeline/tolerance.mjs`; check không tự gõ ngưỡng.
- Chỉ L-008 có hồ sơ `viral` (mức trung bình, chỉnh sau khi sản xuất): chuyển cảnh đặc biệt 4, focus 6, morph 3,
  cameraScale 0.12, overshoot 0.08.
- Giữ nguyên với mọi kênh không đặt `profile`: không số nào của `guide` đổi, không luật nào bị yếu đi. Luật tầng 1
  (chủ quyền, sự thật, tôn trọng pháp lý) và đọc được (readable, layout, timing, sound) giống nhau ở mọi hồ sơ.
- Không thêm khoá vào `core/channel-defaults.json`, để dấu vân tay `channel.json` của video đã xong không đổi.

## Hệ quả

- Kênh viral đặt `"profile": "viral"`; `vedee check` dùng số của hồ sơ cho check calm-motion trong storyboard.
- `checkDirection` chưa đọc hồ sơ (nó chỉ cấm chuyển cảnh đặc biệt làm mặc định, giữ cho cả hai).
- Hiệu ứng viral mới (rung, tăng tốc, match-cut, glitch) vào renderer ở PR riêng, mỗi cái có ca `test:render`.
- Sửa số trong `profiles` là việc của chủ kênh (đổi `core/laws.json`, "cần chủ kênh").
