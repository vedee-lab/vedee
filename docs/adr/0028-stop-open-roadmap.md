# 0028. Dừng các hạng mục còn mở; gỡ thư viện chuyển động D và adapter OpenAI, Google

Trạng thái: chấp nhận (23/12/2026, chủ kênh)
Ngày: 23/12/2026

## Bối cảnh

Sau khi cổng P2 đạt, lộ trình còn mở H1 (máy thật), H2–H3 (provider, router), G (đưa `tableau` vào core) và D (chiều sâu,
hoạt hình). `tableau` đã vào core từ đợt `lean-2`. Hai khối mã chưa có ai dùng: thư viện chuyển động D
(`core/renderer/fx/`), không cảnh nào và không workspace nào gọi ngoài phần bóng phẳng dưới hình; và adapter chữ, ảnh
của OpenAI và Google, chưa chạy với khoá thật trong video nào.

## Quyết định

- H1, G, D, H2–H3 dừng. P2 vẫn là giai đoạn đã đạt. Mã đã có của H1 (chế độ host) và của `tableau` giữ nguyên.
- Gỡ `core/renderer/fx/` cùng các ca thử của nó. Bóng phẳng dưới hình chuyển sang `core/renderer/ground-shadow.ts`.
- Gỡ adapter `openai`, `google` (chữ và ảnh) và đường vẽ ảnh qua router trong pha `art`. Provider còn `anthropic` và
  `antigravity`. Ảnh raster đi qua công cụ tự khai trong `vedee.tools.json` hoặc `vedee submit`.

## Hệ quả

- `@vedee/core` không còn xuất `MOTION_PRESETS` và các thành phần hiệu ứng.
- `vedee.tools.json` khai `openai` hoặc `google` trong `providers` bị báo lỗi schema. `vedee submit --provider` vẫn
  nhận tên bất kỳ, nên ảnh vẽ bằng công cụ ngoài không đổi.
- Không adapter nào sửa ảnh hay vẽ theo tham chiếu; quy tắc hạ cấp của router (ADR 0008) còn nhưng không có nơi vẽ ảnh
  nào qua router.
- Không đụng luật hay kiểm tra máy của luật.
- Muốn làm lại thì lấy mã từ lịch sử git và viết ADR mới.
