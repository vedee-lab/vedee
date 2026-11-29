# 0011. Vân tay mã kênh của một video chỉ tính phần kênh mà video đó dùng

Trạng thái: đã chọn (28/11/2026, làn K; đã rà độc lập)
Ngày: 28/11/2026

## Bối cảnh

Đầu vào "channel code" của pha render (`core/cli/lock.mjs`) là băm cả `channels/<id>/index.ts`, `art/` và `scenes/`.
Làn S đo trên vedee-studio (v0.2.43): thêm một tệp rỗng `channels/vedee/scenes/probe.ts` làm cả 5 video đã duyệt thành
"~", và `vedee lock` từ chối khi mp4 không có trên máy. Vì vậy không đưa được cảnh mới (tableau) lên danh mục kênh mà
không khoá lại hoặc dựng lại mọi video.

## Các phương án

| Phương án | Được | Mất |
|---|---|---|
| A. Giữ băm cả kênh | Đơn giản, không bao giờ bỏ sót | Mỗi cảnh mới của kênh làm cũ mọi video |
| B. Băm theo mục đang dùng: phần chung của `index.ts` + từng cảnh/hình kênh mà storyboard dùng, cùng mọi tệp chúng import | Thêm hoặc sửa cảnh không dùng thì video cũ vẫn mới; sửa cảnh đang dùng vẫn làm cũ | Phải đọc `index.ts` bằng TypeScript compiler; cần lối lùi khi đọc không nổi |
| C. Khoá lưu băm từng tệp rồi so | Giải thích được "tệp nào đổi" | Lock lớn hơn; vẫn phải biết tệp nào "dùng", tức là B |

## Quyết định

B (`core/cli/channel-code.mjs`). Vân tay gồm: (1) phần chung: `index.ts` đã cắt các mục của `scenes`/`art` và các
`import` chỉ phục vụ chúng (theme, font, bộ tiếng, `sceneSfx`...) cùng tệp phần còn lại import; (2) mỗi mục `scenes`/`art`
mà một chuỗi trong `6-storyboard.json` hoặc `5-direction.json` trùng tên, hoặc mà mã của một mục đang dùng nhắc tên, gồm
văn bản mục đó và mọi tệp nó import (gồm cả tệp không phải mã như hình, font). Chỗ không hiểu nổi (spread, khoá tính toán,
`scenes` giữ trong biến, `export default` không phải literal; `import()` hoặc `require` trong tệp kênh; một specifier không
bắt đầu bằng "." mà cũng không phải gói đã cài hay module có sẵn của Node, tức là bí danh như `@channel/lib/helper`) thì lùi về băm cả `index.ts` và mọi tệp nó chạm tới:
chỉ sai theo hướng "cũ hơn thực tế", không bao giờ bỏ sót. Tên trùng ngẫu nhiên trong chuỗi cũng chỉ làm thừa.

Chuyển đổi: khoá mới ghi khoá `"channel code (used)"`; khoá cũ ghi `"channel code"`. Khi đọc một lock còn
`"channel code"` (và chưa có khoá mới), `staleInputs` tính lại theo cách cũ (băm cả kênh) để so, nên nâng Vedee không
làm lock nào thành cũ. Lock cũ không lưu băm từng tệp nên không thể chứng minh "chỉ phần không dùng đổi": nếu kênh đã đổi
trước khi lock được ghi lại theo cách mới thì nó vẫn báo "channel code" đổi như trước, không tệ đi. Cách làm đúng: nâng
Vedee, chạy `vedee lock <dự án>` trên mọi dự án (không cần mp4 khi chỉ core đổi; lúc đó lock chuyển sang cách mới),
rồi mới thêm cảnh vào kênh. `vedee lock` không cần mp4 vẫn từ chối khi mã kênh dự án dùng đã đổi.

## Hệ quả

- Không đổi renderer, không dời `picture`, không đổi `core/VERSION`.
- Thêm cảnh/hình mới vào kênh không còn đụng tới video đã xong; sửa cảnh đang dùng thì có.
- Bí danh và nạp động không bị bỏ sót: chúng đưa video về băm cả kênh. Còn lại, một mục dùng qua tên ghép từ biểu thức có
  thể bị bỏ sót: quy ước là đăng ký bằng khoá literal; nếu kênh vi phạm, hãy dùng spread để rơi vào lối lùi.
- Xem lại khi lock có chỗ lưu băm từng tệp (nếu cần giải thích chi tiết hơn "channel code (used) đổi").
