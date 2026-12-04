# 0003. Hình động làm sau vòng chất lượng, thí điểm trong một dự án trước

Trạng thái: đã duyệt (27/11/2026, chủ kênh)
Ngày: 27/11/2026

## Bối cảnh

Lỗi đạo diễn bắt được ở 4 video đều là lỗi khung tĩnh: đồ trang trí đè tiêu đề, nhãn không có hình riêng, tiêu đề ngắt
dòng, chữ quá nhỏ. Không lỗi nào là "hình quá đứng". `vedee check` báo đạt trong khi đạo diễn bắt được 4 lỗi chặn ở
bánh mì. Vòng chất lượng Q ([host-mode.md](../plan/host-mode.md) mục 5) nhắm đúng các lỗi đó.

Thêm vật chuyển động khi máy chưa kiểm được bố cục sẽ sinh thêm đúng loại lỗi chồng lấn. Bản demo đầu tiên đã đặt
vật đè lên dải phụ đề.

Kênh làm lịch sử ẩm thực: kịch bản ít số không phải năm (0–8 trên 16–20 câu), và chưa cảnh nào dùng `stat`,
`compare`, `units`.

## Các phương án

| Phương án | Được | Mất |
|---|---|---|
| Làm hình động trước Q | Thấy hình mới sớm | Video thí điểm dính lỗi khung tĩnh mà Q chưa bắt; làm bẩn số đo của Q |
| Song song với Q, chỉ ở vedee-studio | Nhanh hơn | Thêm một luồng phải giám sát; vẫn thiếu kiểm tra bố cục |
| **Sau cổng Q, thí điểm trong một dự án, rồi mới vào core** | Có kiểm tra bố cục (Q1); core không đổi tới khi thí điểm đạt | Chờ lâu hơn |

## Quyết định

Làm sau cổng Q. P1 là cảnh riêng của một dự án ẩm thực có số liệu (cơm tấm hoặc nước mắm); P2 là thí điểm thứ hai,
ở catalog kênh; G đưa vào core. Có luật dừng: hai thí điểm không cải thiện đánh giá của chủ kênh hay số giữ chân thì
dừng ở mức dự án.

## Hệ quả

- Chạy thử S1–S3 được làm sớm vì không đụng `main`.
- Q thêm bốn việc nhỏ phục vụ P1 (Q+1 đến Q+4 trong roadmap.md).
- Không nâng phiên bản core cho tới G, trừ nhánh số lăn và bóng ma (0.2.23, gộp cùng đợt Q1).
