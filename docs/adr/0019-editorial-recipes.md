# 0019. Công thức biên tập: mỗi góc kể chọn cách kể của nó

Trạng thái: đề xuất (09/12/2026), PR tự gộp (không chạm luật hay `CHECK_SINCE`)
Ngày: 09/12/2026

## Bối cảnh

Chủ kênh thấy các video "đi theo một motif chung", như sản xuất hàng loạt. Đo trên năm video 12/2026: cả năm cùng một
công thức (mở bằng câu hỏi, 6–9 chương hỏi đáp, poll cuối), ghi cứng trong `editorial.format` của kênh; khoảng 76% cảnh
thuộc bốn loại (stamp, callouts, spot, lineup); hồ sơ `viral` (ADR 0017) có trong core nhưng chưa dự án nào bật. Hướng
làm phim hoạt hình và hướng đổi khung giao diện (báo giấy, chat, điện ảnh) đã bị chủ kênh bác, nên ADR này đi vào cách kể,
không đổi khung.

## Quyết định

- **Công thức** là dữ liệu của core: `core/recipes.json`. Năm công thức: `qa` (hỏi đáp theo chương, cách cũ), `countdown`
  (đếm ngược), `one-line` (một câu xuyên suốt nhiều hoàn cảnh), `compare` (so sánh hai bên), `myth-bust` (bóc tách hiểu
  lầm). Mỗi công thức có lời dặn cho kịch bản, số chương, và loại cảnh hợp / không hợp.
- **Góc kể chọn công thức.** Mỗi góc trong `2-angles.json` có trường tuỳ chọn `recipe`. Pha `angle` được đưa danh sách
  công thức, và ba video gần nhất của kênh (công thức, số cảnh từng loại) để chọn khác đi. Chủ kênh vẫn chỉ duyệt góc kể;
  không thêm cổng nào. Góc không có `recipe` là `qa`, nên video cũ và dự án cũ không đổi.
- **Kịch bản và storyboard theo công thức.** Prompt `script` thêm lời dặn của công thức và nói rõ nó thắng cấu trúc chương
  trong `editorial.format` của kênh (độ dài và khổ dọc vẫn giữ). Prompt `storyboard` nhận loại cảnh hợp / không hợp và
  bảng ba video gần nhất để không lặp.
- **Check `scene-share`** (storyboard, từ 10 cảnh): một loại cảnh (trừ `spot`, đã có `spot-share`) không quá 40%. Số 40%
  nằm ở `core/recipes.json` (`sceneShareMax`), không phải luật nên đổi nó không cần chủ kênh. Đã chạy trên 12 storyboard
  studio: không video nào bị đánh dấu (cao nhất 37%, mắm tôm); vì vậy đây là chốt chặn, không phải thứ tạo ra sự đa dạng:
  sự đa dạng đến từ công thức và từ bảng xoay vòng trong prompt.
- **Hồ sơ theo từng video**: `project.json` có trường tuỳ chọn `profile` (`guide` | `viral`), thắng `profile` của kênh. Để
  thử `viral` trên một video mới mà không đổi `channel.json` (đổi nó làm dấu vân tay mọi video đã xong lệch).

## Không làm

- Chưa có check máy cho cấu trúc chương theo công thức (đếm ngược có thật là đếm ngược): chỉ có lời dặn trong prompt, và
  đạo diễn xem bằng mắt. Thêm khi có video thật để chạy thử.
- Chưa có check xoay vòng giữa hai video liền nhau: chạy trên video studio thì sẽ đánh dấu video đã duyệt.
- Không đổi `core/laws.json`.

## Hệ quả

- Prompt `angle`, `script`, `storyboard` đổi (golden `core/tests/golden/asks/` ghi lại).
- Kênh muốn cấm một công thức hay đặt công thức mặc định khác chưa có khoá riêng; thêm khi cần.
