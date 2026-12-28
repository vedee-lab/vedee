# 0031. Một chương giữ được khoảng lặng sau lời; tiếng riêng của video nằm trong cảnh của nó

Trạng thái: đề xuất (duyệt khi gộp pull request)
Ngày: 24/12/2026

## Bối cảnh

Thời gian của video được tính từ lời đọc: chương nối chương, cảnh cắt theo chữ, không có chỗ nào hình chạy mà không có lời. Một
video cần nghe trọn một câu hát, một tiếng máy hay một khoảng lặng thì không kể được, và mọi video vì thế cùng một nhịp nói liền.

## Các phương án

| Phương án | Được | Mất |
|---|---|---|
| Đọc câu hát bằng giọng kể như một beat | Không phải sửa gì | Không phải là hát; phụ đề và bản đọc lẫn lời của người khác |
| `hold` ở storyboard | Đạo diễn quyết | Độ dài ước ở kịch bản sai; storyboard làm lại thì mất |
| `hold` ở chương của kịch bản | Khoảng lặng là một phần của câu chuyện, tính vào độ dài ngay từ đầu | Chỉ đặt được giữa hai chương, không giữa chương |

## Quyết định

- Chương trong `4-script.json` nhận thêm `hold` (giây, tối đa 15, bỏ trống là không có): cảnh cuối của chương ở lại thêm chừng đó
  sau chữ cuối. Lời đọc và mốc chữ không đổi, nên không phải thu lại giọng.
- Phụ đề cuối rời màn hình một lúc sau khi đọc xong, không nằm lại suốt khoảng lặng.
- Khoảng lặng tính vào độ dài ước ở kịch bản và độ dài `vedee check` đo.
- Tiếng riêng của video (hát, tiếng động, tiếng nền) là `<Audio>` của Remotion trong cảnh của dự án, file nằm trong `media/sound/`. Core không thêm lớp âm thanh nào.
- Chương đến bằng `cut` không có tiếng chuyển chương: không có gì trượt vào thì không có tiếng.
- `World` phủ một mảng mềm màu nền sau phụ đề khi có lời, để chữ đọc được trên mọi hình 3D (L-004). (Bỏ cùng `World`, [ADR 0033](0033-one-drawn-flow.md).)

## Hệ quả

- Video không dùng `hold` dựng ra như cũ.
- Không máy nào đo tiếng riêng so với giọng đọc (L-007 chỉ đo nhạc nền): đặt nó vào khoảng lặng, và tai người nghe ở cổng video.
- Xem lại nếu cần khoảng lặng ở giữa một chương.
