# 0023. Font tiêu đề riêng của dự án: `titleFont` trong `index.tsx`

Trạng thái: chấp nhận (10/12/2026, chủ kênh chọn Be Vietnam Pro cho nhóm D1 của kế hoạch nâng cấp hình ảnh)
Ngày: 10/12/2026

## Bối cảnh

Mọi video của kênh dùng một font (Lexend) cho mọi chữ, nên tiêu đề của video khắc gỗ và video in riso nghe cùng một
giọng chữ. Cần cho một dự án có font tiêu đề riêng mà không đổi chữ còn lại (phụ đề, nhãn, thanh câu hỏi), và không
làm hỏng bảo đảm của L-004: chữ trên màn chỉ dùng ký tự font vẽ được.

## Quyết định

- `Extension.titleFont?: { family, url }`: dự án (hoặc kênh) khai trong `index.tsx` một font chỉ cho tiêu đề lớn và từ
  của thẻ `stamp`. Bỏ trống thì mọi thứ như cũ.
- Renderer (`theme.ts`): `titleFontFamily` mặc định là font kênh; `applyTitleFont` nạp font riêng và dùng cùng cơ chế
  chờ như font kênh, nên không có gì được đo trước khi font vào. `Title` và thẻ stamp (`scenes/parts.tsx`) đo và vẽ
  bằng `titleFontFamily`; `fit.ts` nhận tên font như tham số tuỳ chọn.
- Kiểm tra `vedee check` (check `font-glyphs`, L-004): font tiêu đề của dự án phải vẽ trọn bộ chữ Việt, chữ Latin cơ
  bản và dấu câu của tiêu đề (`TITLE_FONT_SET` trong `glyphs.mjs`). Kiểm một lần cho font thay vì từng tiêu đề, vì
  chữ ngoài bộ này đã bị font kênh chặn.
- Font nằm cùng dự án (file .ttf hoặc .otf, giấy phép tự do, ví dụ OFL), không nằm trong core.

## Hệ quả

- Không có khoá trong `direction.json`: font là việc của người dựng dự án, không phải lựa chọn tự động của đạo diễn.
  Nếu sau này muốn đạo diễn chọn, thêm khoá và danh sách font ở một ADR riêng.
- Chữ ngoài `TITLE_FONT_SET` mà font kênh có (ví dụ `ñ`) vẫn rơi về font dự phòng trong tiêu đề; chưa có video nào cần.
