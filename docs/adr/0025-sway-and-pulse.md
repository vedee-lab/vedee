# 0025. Thêm `sway` và `pulse` cho bộ phận tự chuyển động

Trạng thái: chấp nhận (10/12/2026, chủ kênh chọn làm hướng hình động 1 và 2)
Ngày: 10/12/2026

## Bối cảnh

[ADR 0024](0024-moving-parts.md) chỉ cho dịch chuyển (`bob`, `drift`). Đèn treo, muôi, lá, nắp nồi cần quay quanh một
điểm treo hoặc phập phồng nhẹ; dịch chuyển không diễn được. Bản xoay và co giãn 2D trong SVG không dùng lớp compositor
riêng (khác 3D), nên không phá tính tất định của khung hình.

## Quyết định

- `data-move="sway"`: xoay chậm ±4 độ quanh tâm, chu kỳ 3,5 giây. `data-move="pulse"`: co giãn ±3%, chu kỳ 2,5 giây.
- Tâm xoay là `data-pivot="x y"` trên cùng `<g>` (đơn vị của khung hình), mặc định giữa khung 400 đơn vị.
- Vẫn tối đa 3 bộ phận mỗi hình, vẫn là hàm thuần của số khung; `moveTransform` và `pivotOf` ở `moves.mjs`.
- Lời nhắc hoạ sĩ nêu bốn kiểu và `data-pivot`. Không thêm luật, không thêm check mới.

## Hệ quả

- Ca `Moves` của `test:render` có thêm một phần sway và một phần pulse.
- Vẫn chưa có kiểu chuyển động lặp có đầu cuối (giọt rơi, hơi bốc lên rồi mất): cần mờ dần, mà opacity lồng nhau bị cấm;
  việc đó thuộc hướng nhiều trạng thái (hình đổi trạng thái theo lời đọc).
