# 0032. Video mới mặc định có hình thức riêng do storyboard đề xuất

Trạng thái: thay bởi [0034](0034-one-drawn-flow.md)
Ngày: 24/12/2026

## Bối cảnh

ADR 0030 cho một video tự dựng thế giới 3D, nhưng storyboard chỉ chọn thế giới đó khi người làm đã khai nó trước. Vì thế 14
trong 15 video vẫn dựng từ cùng một bộ cảnh. Chủ kênh muốn mỗi video là một sáng tạo riêng (23/12/2026) và đồng ý để
storyboard tự đề xuất hình thức (24/12/2026).

## Các phương án

| Phương án | Được | Mất |
|---|---|---|
| Thêm lời dặn "hãy sáng tạo" vào prompt | Rẻ | Storyboard vẫn chỉ chọn được cảnh đã khai, không đổi gì |
| Core sinh sẵn một thế giới mẫu cho dự án mới | Dựng được ngay | Thành khuôn mới |
| Storyboard đề xuất thế giới, người chạy dự án viết code | Mỗi video một hình; giữ mọi kiểm tra | Thêm việc viết code cho mỗi video; dựng 3D chậm hơn |

## Quyết định

- `vedee new` ghi `"form": "own"` vào `project.json`; `--form catalog` là dựng từ cảnh có sẵn. Dự án không có trường này (mọi
  dự án cũ) không đổi.
- Với dự án `own`, storyboard phải trả thêm `world`: tên, ý, hình, máy quay, các đoạn. Check `own-form`: tên chưa dùng trong
  kênh, đoạn nào cũng được dùng, ít nhất một nửa số cảnh thuộc thế giới. Cảnh có sẵn là lựa chọn phụ.
- Vedee ghi `6-world.json` và khai thế giới trong `catalog.json` của dự án với một bộ props cố định (`part`, `title`, `labels`,
  `moves`), để các kiểm tra chữ, số và nhịp vẫn đọc được.
- Code `scenes/<tên>.tsx` do người (tác nhân) chạy dự án viết. Check `form-built` của `vedee check` chặn render khi chưa có.
- `scene-share` không tính cảnh riêng của dự án.
- Dự án đã có cảnh viết tay thì không bị đòi thêm thế giới.

## Hệ quả

- `vedee run` một mạch không còn ra video mới nếu chưa ai viết thế giới; phần chữ, tiếng và giọng vẫn chạy.
- Dựng 3D không có card đồ hoạ tốn khoảng 0,3 đến 0,45 giây một khung (trang hướng dẫn đã bỏ cùng đường này); xem nháp bằng
  `vedee render --draft`.
- Máy không nhìn được vào hình 3D (ADR 0030); đạo diễn và chủ kênh xem.
