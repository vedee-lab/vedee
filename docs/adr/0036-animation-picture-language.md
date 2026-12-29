# 0036. Quy ước hình ảnh theo cách làm phim hoạt hình, và bộ công cụ gọn cho video mới

Trạng thái: đã duyệt hướng (chủ kênh chọn "Theo khung mẫu mới", 28/12/2026)
Ngày: 28/12/2026

## Bối cảnh

[ADR 0035](0035-open-stage.md) buộc mỗi bối cảnh có ít nhất 60 hình khối để không còn mảng màu trống. Video thử theo quy ước đó đầy
khung, nhưng chủ thể, đồ vật xung quanh, thẻ chữ, thanh câu hỏi và nhãn cùng giành sự chú ý. Chủ kênh xem và thấy "quá nhiều". Cùng
lúc, storyboard vẫn được chào 15 loại cảnh, 8 kiểu chuyển cảnh và 6 hiệu ứng, phần lớn là thẻ chữ có bố cục sẵn.

## Các phương án

| Phương án | Được | Mất |
|---|---|---|
| Giữ quy ước 0035, chỉ bớt vài món đồ | Ít việc | Không nói được bớt đến đâu; video sau lại đầy |
| Gỡ hẳn cảnh, chuyển cảnh, hiệu ứng cũ khỏi core | Mã gọn nhất | Video đã duyệt không dựng lại được |
| Quy ước mới cho hình, và chỉ thu gọn những gì video mới được dùng | Rõ, đo được một phần; video cũ giữ nguyên | Core vẫn chứa phần cũ |

## Quyết định

Chọn phương án thứ ba. Phần "Quy ước bối cảnh" của ADR 0035 được thay bằng năm quy ước:

| Quy ước | Nội dung | Ai giữ |
|---|---|---|
| Một khung một ý | Một chủ thể, rộng 60 đến 85% khung; cận cảnh được tràn khung | Check `open-stage`: có lúc rộng ít nhất 650 px. Phần còn lại Đạo diễn xem |
| Bối cảnh ít nét | Mảng phẳng một tông, không viền, tối đa 40 hình khối, một đồ vật nói lên nơi chốn hay giờ giấc | Check `open-stage`: số hình khối, phủ kín khung. Tông và đồ vật: Đạo diễn xem |
| Màu ấm cho chủ thể | Nền lạnh hoặc trung tính, tối đa ba độ đậm nhạt; màu ấm, sáng chỉ ở chủ thể và ánh sáng | Đạo diễn xem |
| Chữ nằm trong cảnh | Phụ đề một dòng gọn, đứng thẳng trên hình ở phía dưới, không hộp, không dải nền, không thanh câu hỏi; không nhãn nhắc lại lời đọc | Bộ dựng (một dòng, viền chữ), schema (tối đa một chữ mỗi cảnh), check `open-stage` (chữ không vào vùng phụ đề). Nhãn trùng lời: Đạo diễn xem |
| Đổi cỡ cảnh theo ý | Toàn, vừa, cận; không quá hai cảnh liền cùng cỡ; bối cảnh và máy quay đứng yên khi chủ thể diễn | Đạo diễn xem |

Phụ đề (sửa 29/12/2026): bản đầu phủ một dải màu giấy dưới phụ đề và làm chìm vật nào chạm tới đó. Ở cận cảnh dải này cắt ngang chủ
thể, chủ kênh yêu cầu bỏ. Nay không có gì nằm dưới chữ: mỗi chữ có viền màu giấy của video (`edged`, `core/renderer/chrome.tsx`), nên mực luôn
đứng cạnh đúng màu giấy mà chỉ đạo hình ảnh đã được kiểm tương phản (L-004). Phụ đề là một dòng, cả cụm sáng ngay từ đầu, chỉ chữ đang đọc
đổi màu, ở y khoảng 1560. Storyboard đặt máy quay để đáy chủ thể ở cận cảnh dừng trên dòng chữ, khoảng y 1520 (máy không kiểm).

Video mới dùng bộ công cụ gọn (`core/pipeline/repertoire.mjs`): năm loại cảnh `open-stage`, `stat`, `compare`, `units`, `map`; hai chuyển
cảnh `cut`, `fade`; không hiệu ứng phủ. Cảnh riêng của kênh hay dự án vẫn dùng được. Catalog của core còn nguyên: video cũ vẫn kiểm
và dựng như trước, và khi làm lại một cảnh của storyboard cũ, những gì storyboard đó đang dùng vẫn hợp lệ. Vì chỉ còn hai kiểu
chuyển cảnh, chỉ đạo hình ảnh không còn phải chọn cặp chuyển cảnh khác video trước; màu nền và màu nhấn vẫn phải khác.

Quy trình vẫn có hai cổng ([ADR 0019](0019-two-gates.md)). Người chạy dự án dựng ba khung mẫu (toàn, vừa, cận) và gửi chủ kênh xem trước khi
dựng cả phim; đây là bước báo trước, không phải cổng chờ duyệt, và máy không kiểm.

## Hệ quả

- Chín luật nền không đổi.
- Cảnh `open-stage` viết trước quy ước này nhìn khác khi dựng lại: vùng phụ đề đổi chỗ, điểm đứng mặc định thấp hơn (y 830).
- Máy không nhận ra hai cảnh cùng cỡ, màu ấm lạc vào nền, hay nhãn lặp lời. Khi một lỗi như vậy lọt qua, cân nhắc thêm check.
- Tranh raster không còn được xin trong storyboard mới, vì sân khấu chỉ nhận hình vector.
- Xem lại sau ba video do agent tự viết storyboard theo quy ước này.
- Cảnh riêng của dự án vẽ kín khung (thêm 29/12/2026) khai `fills` trên component: `Object.assign(Canh, { fills: "stage" })` thì phụ đề
  nằm thẳng trên hình như `open-stage`; `"take"` dành cho phim một cú máy liền, khung đầu hiện trọn, không mờ vào và không thu phóng mở
  đầu. Hình vẽ bằng code thì đi qua `Painting` của `@vedee/core`: canvas đặt thẳng lên trang có lớp ghép riêng trong Chrome, chữ nằm trên nó ra
  khác nhau giữa các lần dựng.
