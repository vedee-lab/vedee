# 0019. Hai cổng duyệt: góc kể và video cuối

Trạng thái: đã duyệt (09/12/2026, chủ kênh: "tối giản phần duyệt thôi: 1. Góc kể 2. Chốt cuối video")
Ngày: 09/12/2026

Bổ sung 29/12/2026: [ADR 0037](0037-voice-gate.md) thêm cổng giọng đọc giữa hai cổng này; kịch bản vẫn không có cổng.

## Bối cảnh

Chủ kênh duyệt ba cổng: góc kể, kịch bản, video. Kịch bản đã qua biên tập trưởng (đọc đối chiếu từng beat với
khẳng định đã kiểm chứng, trả lại tối đa hai lần) và các kiểm tra máy của `checkScript` trước khi tới cổng, nên cổng
kịch bản phần lớn là đọc lại việc đã được nghiệm thu. Chủ kênh muốn dồn sự chú ý vào hai chỗ chỉ người quyết được:
chọn hướng kể và chốt video.

## Quyết định

- Còn hai cổng: `angle` và `video`. `GATE_AFTER` và `PHASE_OF_GATE` bỏ `script`; `gates.script` bỏ khỏi
  `channel-defaults.json` và khỏi trường bắt buộc của schema (một `channel.json` còn ghi `gates.script` vẫn hợp lệ,
  khoá đó bị bỏ qua). Pha `script` xong thì tự đánh dấu `done`; `vedee approve <project> script` báo lỗi và chỉ đường.
- Rủi ro khi bỏ cổng: chỉ còn AI kiểm sự thật. Vì vậy cổng video chặn bằng máy (`scriptGateProblems`,
  `core/pipeline/phases/words.mjs`): nó chạy lại `checkResearch` và `checkScript` trên file hiện tại (cả khi sửa tay),
  và từ chối nếu kịch bản dựa vào khẳng định biên tập trưởng chưa kiểm chứng hay đã bác. Như mọi vấn đề của cổng
  video, chỉ vượt được bằng `--force --reason "<lý do>"`, lý do được khoá trong `project.lock.json`.
- Không thêm luật mới: L-002 (`truth`) đã có và các kiểm tra cũ giữ nguyên; đây chỉ là chỗ chạy chúng thêm một lần.

## Hệ quả

- Chủ kênh không còn đọc kịch bản trước khi video được dựng; sửa lời sau cổng góc kể tốn một lần dựng lại. Chấp nhận.
- Video đã khoá không đổi: `approvals.script` còn trong `project.lock.json` cũ là vô hại.
- Xem lại khi có video đăng với khẳng định sai dù đã qua cổng cuối.
