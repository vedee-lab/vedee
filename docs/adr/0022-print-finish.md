# 0022. Lớp in hoàn thiện cho minh hoạ: `motion.finish`, bắt đầu bằng `misprint`

Trạng thái: chấp nhận (10/12/2026, chủ kênh duyệt kế hoạch nâng cấp hình ảnh, nhóm C)
Ngày: 10/12/2026

## Bối cảnh

Đạo diễn mỗi video chọn một lối vẽ ("in riso hai màu chồng lệch", "cắt dán", "khắc gỗ") và hoạ sĩ chỉ biết lối đó qua
lời dặn. Renderer không làm gì để lối đó hiện trên màn, nên video in riso và video giấy cắt trông gần như nhau: mảng
phẳng đổi tông màu. Đây là khoảng cách giữa "phong cách trong direction" và "phong cách trên màn".

## Quyết định

- Thêm khoá tuỳ chọn `motion.finish` vào `5-direction.json` (và `vfx.finish` ở `channel.json`): `none` (mặc định khi
  bỏ trống) hoặc `misprint`. Không thêm khoá vào `core/channel-defaults.json`, nên video đã dựng không đổi.
- `misprint`: mỗi minh hoạ SVG được tách thành hai lớp 2D, mảng màu (bỏ nét) và nét viền (bỏ mảng màu), lớp màu lệch
  khỏi nét `MISPRINT_SHIFT` (4 và 3 đơn vị trên khung 400, khoảng 6 px ở cỡ thường). Không bộ lọc, không làm nhoè, không
  opacity, nên khung vẫn là hàm thuần của số khung và nằm trong một lớp compositor (`CLAUDE.md`).
- Chỉ minh hoạ SVG của hoạ sĩ chịu `finish`. Bản đồ và nghệ thuật vẽ bằng code của kênh không đổi (L-001).
- Kiểu mới (`halftone`, `cutout`, `woodcut`) thêm sau, mỗi kiểu một PR có ca `test:render`, và chỉ khi `misprint` đã
  dùng thật trên một video.

## Hệ quả

- Đạo diễn được hỏi `finish` trong prompt và `checkDirection` từ chối giá trị lạ; lời dặn nói `misprint` hợp với lối in.
- Tăng một nhánh trong `SvgArtView`; mỗi minh hoạ được phân tích một lần (có nhớ đệm), và mỗi khung khi đang vẽ dần.
- Chưa có video nào dùng `misprint`; xem lại sau khi một video thật dùng nó (độ lệch 4 và 3 có đủ thấy trên điện
  thoại không).
