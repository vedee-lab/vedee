# 0034. Một luồng dựng hình duy nhất: hình vẽ phẳng theo storyboard

Trạng thái: đã duyệt (chủ kênh, 28/12/2026, #228)
Ngày: 28/12/2026

## Bối cảnh

Từ 24/12/2026 Vedee có hai đường dựng hình. Đường cũ: storyboard chọn cảnh, hoạ sĩ vẽ minh hoạ SVG, Remotion dựng. Đường mới,
mặc định cho mọi dự án mới ([ADR 0030](0030-project-worlds.md), [ADR 0032](0032-own-form-by-default.md)): storyboard đề xuất một
thế giới 3D, người chạy dự án viết code three.js, một bộ dựng riêng chia đoạn. Song song có các bản thử 2.5D nhiều lớp dựng ngoài
Vedee, và ánh sáng, chiều sâu chọn theo video (`motion.light`, #227, [ADR 0033](0033-film-light.md)).

- Với dự án `own`, `vedee run` không ra được video khi chưa ai viết code; kiểm tra máy không nhìn được vào hình 3D.
- Chỉ hai dự án dùng thế giới 3D; các dự án còn lại đi đường hình vẽ.
- Chủ kênh yêu cầu (28/12/2026): quay lại hình vẽ thay các lớp 2.5D, gom về một luồng, bỏ các nhánh không cần thiết.

## Các phương án

| Phương án | Được | Mất |
|---|---|---|
| Đổi mặc định về cảnh có sẵn, giữ 3D làm lựa chọn | Hai dự án 3D dựng lại được trên bản mới | Vẫn hai đường, hai bộ dựng, thêm phụ thuộc phải giữ |
| Gỡ hẳn đường 3D và lớp 2.5D | Một đường, mọi kiểm tra áp cho mọi video | Hai dự án 3D chỉ dựng lại được bằng bản Vedee cũ |

## Quyết định

- Một luồng: từ khoá → góc kể (cổng 1) → nghiên cứu, kịch bản → định hướng → storyboard → hình vẽ, tiếng, giọng → dựng → nghiệm
  thu (cổng 2). Hình là minh hoạ do hoạ sĩ vẽ, đặt vào cảnh của core, của kênh hay cảnh vẽ riêng của dự án.
- Gỡ `defineWorld`, `World`, `own-form.mjs`, trường `form` và cờ `--form`, `6-world.json`, `cli/pieces.mjs`, phụ thuộc `three`,
  các check `own-form` và `form-built`.
- Gỡ `motion.light` của #227 (gộp cùng ngày). Giữ hai phần còn lại của nó: lời dặn hoạ sĩ vẽ theo một nguồn sáng, và bản sửa cảnh chưa có gì để vẽ thì chờ, cảnh trước trong
  cùng chương ở lại (`waitFrames`). Cảnh đầu chương không có cảnh nào của
  chương ở lại, nên hình đầu tiên của nó được đưa lên đầu cảnh, tiếng động và hiệu ứng cùng mốc đi theo (`OPEN_BY`).
- Mỗi chương, kể cả hook và outro, mở bằng một hình vẽ: `chapter-opens-drawn` chặn chương mở bằng `stamp`, `stat`,
  `compare` hay `units`; `stamp-share` giữ thẻ chữ ở tối đa 20% số cảnh. Dự án tạo trước 28/12/2026 chỉ bị nhắc.
- Giữ những thứ dùng cho mọi video: `vedee render --draft`, khoảng lặng `hold` ([ADR 0031](0031-held-silence.md)).
- Khác biệt giữa các video đến từ công thức kể (ADR 0020), định hướng riêng của mỗi dự án và cảnh vẽ riêng, không từ bộ dựng khác.

## Hệ quả

- `vedee run` lại đi một mạch từ góc kể tới cổng video cho mọi dự án mới.
- Dự án dùng `defineWorld` không dựng lại được trên bản này, dù `vedee check` có thể vẫn đạt vì nó không biên dịch cảnh riêng.
  Workspace cất chúng riêng, ghi commit Vedee đã dựng ra chúng.
- Xem lại nếu có máy dựng dùng card đồ hoạ và một nhu cầu 3D mà hình vẽ không kể được; code cũ nằm trong lịch sử git (#223, #225).
