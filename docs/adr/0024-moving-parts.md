# 0024. Bộ phận minh hoạ tự chuyển động: `data-move`

Trạng thái: chấp nhận (10/12/2026, chủ kênh duyệt kế hoạch nâng cấp hình ảnh, nhóm G)
Ngày: 10/12/2026

## Bối cảnh

Minh hoạ SVG của hoạ sĩ đứng yên: chỉ cảnh làm chúng hiện, trượt hay nảy. Hơi nước, đèn treo, lá cờ không động đậy, nên
hình trông chết. SMIL và CSS transform trong `style` bị cấm (`checkSvg`), vì khung hình phải là hàm thuần của số khung
và không được đưa hình lên lớp compositor riêng. Phim hoạt hình điện ảnh nằm ngoài format (chủ kênh).

## Quyết định

- Hoạ sĩ có thể gắn `data-move="bob"` (lên xuống 5 đơn vị, chu kỳ 3 giây) hoặc `data-move="drift"` (ngang 7 đơn vị,
  4,5 giây) lên một `<g>`. Tối đa 3 bộ phận mỗi hình, không phải thân chính, và chỉ khi tự nhiên.
- Renderer (`moving.ts`) đặt `translate` trước transform sẵn có của bộ phận ở mỗi khung, tính từ số khung; chỉ dịch chuyển
  2D, không xoay, không mờ, không opacity. Phần tính ở `moves.mjs` (thuần, kiểm bằng node).
- `checkSvg` từ chối tên `data-move` lạ và hơn 3 bộ phận. Không phải luật mới, không có check mới trong `core/laws.json`.
- `test:render` có ca `Moves` (dựng lặp và song song giống nhau, một lớp compositor, có chuyển động).

## Hệ quả

- Hình tĩnh vẫn là mặc định; chuyển động chỉ khi hoạ sĩ chọn. Biên độ nằm trong `moves.mjs`, chưa lấy từ `tolerance`
  của L-008 (số `drift` của L-008 đang chờ chủ kênh, roadmap #152).
- Thêm `useCurrentFrame` vào `SvgArtView`; hình có `data-move` được phân tích lại ở mỗi khung.
- Chưa video nào dùng; xem lại biên độ khi có video thật.
