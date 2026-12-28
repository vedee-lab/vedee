# 0035. Sân khấu mở: AI tự đặt chỗ, tự cho vật chuyển động

Trạng thái: đề xuất (chờ chủ kênh xem video thử)
Ngày: 28/12/2026

## Bối cảnh

Storyboard chỉ được chọn cảnh trong catalog của core (`strictTypes`). Mỗi loại cảnh tự quyết chỗ đứng, cách vào và nhịp; AI chỉ
điền chữ và hình. Đếm trên 14 video của studio (199 cảnh): bốn loại `stamp`, `callouts`, `spot`, `lineup` chiếm 74%; 190 cảnh để
máy quay mặc định, 195 cảnh để chuyển cảnh mặc định. Video khác đề tài nhưng cùng một dáng. `tableau` đã cho vật biến đổi theo
lời, nhưng vẫn xếp vật theo các bố cục có sẵn và chỉ có một danh sách cách di chuyển.

## Các phương án

| Phương án | Được | Mất |
|---|---|---|
| Thêm mẫu cảnh mới | Ít rủi ro | Vẫn là mẫu; sau vài video lại lặp |
| AI viết code cảnh cho từng video | Tự do nhất | Máy khó kiểm; dễ hỏng khung; [ADR 0034](0034-one-drawn-flow.md) vừa bỏ đường này |
| Một cảnh mở, mô tả bằng dữ liệu | Tự do về chỗ, đường đi, nhịp, máy quay; máy vẫn đọc và kiểm được | Storyboard dài hơn, đòi hỏi dàn dựng tốt hơn |

## Quyết định

Thêm loại cảnh `open-stage` vào core. Storyboard khai trong `props`:

- `places`: nơi câu chuyện diễn ra, bắt buộc (xem "Quy ước bối cảnh").
- `actors`: vật và chỗ đứng (`x`, `y`, cỡ `s`, góc `r`, co giãn `k`, độ mờ `o`, phần lộ ra `show`). Một vật có thể đứng `on` vật
  khác và đi theo vật đó.
- `moves`: từ lúc nghe chữ nào, vật nào đổi gì, trong bao nhiêu khung, theo nhịp nào, đường cong ra sao.
- `camera`: máy quay riêng của cảnh. `life`: rung, nổi, đung đưa, thở, nảy. `emit`: hơi, bọt, hạt, vụn, tia lửa, giọt.
- `words`: tối đa bốn nhãn hay tựa, vẽ ngoài máy quay.

Những thứ core vẫn giữ: phụ đề đứng trên tấm nền đặc riêng (L-004), chữ nằm trên hình và trong khung (L-004, L-005), bản đồ Việt Nam
không bao giờ là một vật trên sân khấu (L-001), mỗi khung là hàm của số khung. `vedee check` có thêm `open-stage`: tên phải có
thật, bước nào cũng phải đổi gì đó, sân khấu không lúc nào trống, chỉ dùng hình vector.

### Quy ước bối cảnh

Bản đầu cho hình mờ dần từ y 1110 để chừa phụ đề, nên gần 40% khung dọc chỉ là màu nền, và nền phía sau là một mảng màu không nói
được ta đang ở đâu. Từ nay mọi cảnh `open-stage` theo năm điều:

1. **Có nơi chốn.** `places` là hình tên `place-…`, lời kể nhắc tới hoặc hiểu ngay được (bếp lửa, sân phơi), không phải mảng màu.
2. **Phủ kín khung.** Vẽ trên cả 1080 x 1920, xuống tận đáy. Máy quay không bao giờ nhìn ra ngoài bối cảnh (`cameraAt` tự giữ).
3. **Chi tiết.** Ít nhất 60 hình khối, gồm các đồ vật thuộc về nơi đó và việc đó; vật xa nhạt, vật gần đậm.
4. **Đứng yên.** Không xoay, không trượt. Thời gian trôi bằng ánh sáng: cùng góc nhìn ấy vẽ lúc đêm, hoà sang theo lời.
5. **Chủ thể to và có chỗ đứng.** Có lúc rộng ít nhất 500 px, đứng trên mặt bàn, bệ bếp hay mặt đất của bối cảnh.

Phụ đề có tấm nền đặc màu giấy của video (y 1236 đến 1434), nên tương phản đúng như chỉ đạo hình ảnh đã được kiểm. Check
`open-stage` giữ các điều đo được: có `places`, tên và lúc đổi, hình phủ kín khung, số hình khối, cỡ chủ thể, chữ không nằm dưới tấm
nền phụ đề. Máy không biết bối cảnh có hợp lời kể không; Đạo diễn xem bằng mắt.

Hai cảnh `open-stage` liền nhau được xem là một bối cảnh: hình ở lại chỉ tính một lần cho `art-reuse` (bối cảnh thì không tính), và loại cảnh này không
tính vào `scene-share`.

Các cảnh mẫu cũ **chưa bị gỡ**. Việc gỡ mẫu nào do chủ kênh quyết sau khi so video thử với bản cũ.

## Hệ quả

- Hình phải vẽ theo lớp (nắp, nước, vật bên trong tách rời) thì mới có gì để chuyển động; hoạ sĩ có thêm việc. Mỗi lớp là một
  hình, nên storyboard có `open-stage` được đặt tối đa 30 hình thay vì 12.
- L-008 là hướng dẫn về phong cách "chuyển động nhẹ". Phần có số (vượt đích tối đa 3%) vẫn giữ; vật xoay vòng và máy quay lao vào
  thì mạnh hơn tinh thần của luật. Nếu chủ kênh chọn hướng này, câu chữ của L-008 cần được xem lại.
- Máy chỉ biết sân khấu không trống và chữ không ra khỏi khung. Nó không biết một chuyển động có đẹp hay đúng nghĩa không; Đạo
  diễn vẫn phải xem khung hình.
- Video thử do người chạy dự án dàn dựng tay, chưa phải storyboard tự viết. Xem lại quyết định sau khi agent tự viết
  `open-stage` cho ít nhất một video.
