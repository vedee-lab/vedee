# 0033. Ánh sáng điện ảnh là một lựa chọn của bản chỉ đạo

Trạng thái: thay bởi [0034](0034-one-drawn-flow.md) (đã gộp 28/12/2026, #227); lời dặn hoạ sĩ về một nguồn sáng vẫn giữ
Ngày: 26/12/2026

## Bối cảnh

Chủ kênh muốn video có thủ thuật điện ảnh để khác biệt và hấp dẫn hơn (26/12/2026). Khung dựng từ cảnh có sẵn đang
phẳng: nền, hình và chữ cùng một mặt, không có nguồn sáng, nền chỉ lắc nhẹ.

## Quyết định

`5-direction.json` có thêm `motion.light`, không bắt buộc: `none` (mặc định), `warm`, `cool`, `arc` (lạnh ở đầu, ấm ở
cuối). Khi bật, renderer (`core/renderer/light.tsx`) thêm lớp mờ tách nền khỏi hình, quầng sáng sau chủ thể (bừng nhẹ khi
sang chương), tối bốn góc, đèn bật lên trong giây đầu, và nền trôi chậm hơn hình. Không lớp nào phủ vùng phụ đề (L-004);
máy quay và mức ±5% của L-008 không đổi. Lời dặn hoạ sĩ thống nhất một nguồn sáng từ trên bên trái, có viền sáng và bóng.

## Hệ quả

- Video cũ không có trường này nên khung hình không đổi.
- `npm run test:render` có thêm `FullVideoLit`.
- Cảnh 3D riêng của dự án (ADR 0030) không dùng các lớp này để tạo chiều sâu bên trong cảnh.
