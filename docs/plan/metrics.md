# Chỉ số

Trạng thái: đã duyệt cùng [vision.md](vision.md) (28/11/2026). Mốc lấy từ 4 video của vedee-studio (phở, hủ tiếu, cà phê trứng, bánh mì).

Chỉ số đo **kết quả và việc dùng**, không đếm số tính năng đã xây. Mỗi chỉ số có nguồn dữ liệu cụ thể trong máy. Lấy mốc trước
khi đổi một thứ, rồi so sau khi đổi. Mục tiêu nằm ở [vision.md](vision.md); giai đoạn nằm ở [roadmap.md](roadmap.md).

**Chặn** nghĩa là máy từ chối (kiểm tra máy hoặc cổng giai đoạn). **Báo cáo** nghĩa là chỉ in ra cho đạo diễn và chủ
kênh xem.

## 1. Đúng và an toàn

| Chỉ số | Định nghĩa | Nguồn | Mốc | Mục tiêu | Loại |
|---|---|---|---|---|---|
| Lỗi luật lọt tới cổng chủ kênh | Số lỗi vi phạm luật mà chủ kênh hoặc người xem phát hiện sau cổng video | Ghi chú của chủ kênh, `review.json` | Có: "2 xu – 5 xu" (phở), "Hơn 150 năm trước" (bánh mì) | 0 | Chặn (qua Q3, Q6) |
| Chữ và số trên màn không có nguồn | Số nhãn hoặc tiêu đề có số mà không có claim khớp | `vedee check` sau Q3 | Chưa đo (L-002 chưa đọc nhãn) | 0 | Chặn |

## 2. Chủ kênh chỉ duyệt nội dung

| Chỉ số | Định nghĩa | Nguồn | Mốc (phở / hủ tiếu / cà phê trứng / bánh mì) | Mục tiêu | Loại |
|---|---|---|---|---|---|
| Video tới cổng đã được đạo diễn nhận | Đạo diễn nhận, không còn lỗi chặn, lần nghiệm thu mới hơn bản render | `review.json`, `project.lock.json` | 0/4 nhận sạch | 100% | Chặn (Q5) |
| Lượt đạo diễn xem | Số vòng nghiệm thu trước khi tới cổng | `review.json` | 2 / 1 / 2 / 2 | ≤ 2 | Báo cáo |
| Lỗi chặn còn mở khi tới cổng | | `review.json` | 0 / 0 / 3 / 4 | 0 | Chặn (Q5) |
| Ghi chú còn mở | Lỗi nhỏ đạo diễn ghi mà chưa sửa, không tính lỗi chặn | `review.json` | 7 / 10 / 4 / 8 | Giảm dần | Báo cáo |
| Lỗi trong renderer (`code`) | Lỗi đạo diễn gắn `fix: "code"` | `review.json`, `work/core-issues.json` (Q4) | 0 / 4 / 0 / 3 | 0 lỗi lặp ở hai video | Báo cáo (Q4) |

## 3. Ổn định và tái lập

| Chỉ số | Định nghĩa | Nguồn | Mốc | Mục tiêu | Loại |
|---|---|---|---|---|---|
| CI xanh trên hai hệ điều hành | Tỉ lệ pull request gộp với CI xanh trên Ubuntu và Windows | GitHub Actions | Job `check` chạy Ubuntu và Windows từ N1 (27/11/2026); `test:render` và `test:e2e` còn chỉ chạy Ubuntu | 100% | Chặn |
| Lỗi chỉ có trên Windows phát hiện sau khi gộp | | Báo cáo của chủ kênh | 6 trong ngày 27/11/2026 | 0 | Báo cáo |
| Render lặp lại | Mọi composition trong `test:render` ra cùng khung khi render lại và khi render song song, vẽ trong một lớp | `npm run test:render` | Đạt (Ubuntu) | Đạt trên Ubuntu và Windows | Chặn |
| Phiên bản làm cũ video | Số lần `picture` tăng giữa hai tag | `core/renderer.stamp.json`, lịch sử tag | — | ≤ 1 mỗi mốc | Báo cáo |

## 4. Nhịp hình

Chỉ báo cáo, phục vụ cổng thí điểm `tableau` (P1, P2) và giai đoạn D. Không đo người xem: Vedee không đăng video (chủ kênh,
28/11/2026).

| Chỉ số | Định nghĩa | Nguồn | Mốc | Mục tiêu | Loại |
|---|---|---|---|---|---|
| Khoảng không có sự kiện hình dài nhất | Thời gian dài nhất giữa hai sự kiện hình (cảnh mới, phần tử bắt đầu hiện hay di chuyển, bước `tableau`) | `vedee metrics` (Q+3): `work/layout.json` + thời gian các cảnh | phở 4,2 giây / hủ tiếu 4,7 / cà phê trứng 5,2 / bánh mì 4,2 (28/11/2026) | Đặt sau khi có mốc | Báo cáo |
| Sự kiện hình mỗi phút | Số khung có một sự kiện hình, chia số phút của video | `vedee metrics` | 78,5 / 57,8 / 47,7 / 61,8 | Đặt sau khi có mốc | Báo cáo |
| Chuyển động trong cảnh | Số khoảng di chuyển (người đi, đường đi, biến hình, máy quay tiến lại gần, cân nghiêng) | `vedee metrics` | 2 / 6 / 2 / 1 | Tăng ở P1 | Báo cáo |
| Chuyển động phụ mỗi phút | Số khoảng `ambient` (hơi nước, khói, lấp lánh) chia số phút của video; mỗi khoảng một lần đếm | `vedee metrics` (thêm ở D) | 0 ở 4 video cũ | Báo cáo, không đặt mục tiêu trước khi có mốc | Báo cáo |
| Tỉ lệ cảnh một hình một chữ (`spot`) | Số cảnh `spot` chia tổng số cảnh | `6-storyboard.json` | 2/16 (13%) / 2/14 (14%) / 4/14 (29%) / 7/15 (47%) | < 25% mỗi video | Báo cáo |
| Video dùng `tableau` | | `6-storyboard.json` | 0/4 | ≥ 50% sau P2 | Báo cáo |

Tham khảo: video mẫu (GoSeller, thú cưng) có khoảng 43 lần đổi hình trong 72,5 giây, tức 1,7 giây một lần. Nó chỉ
có 1 điểm cắt cảnh; phần lớn lần đổi hình là vật biến đổi chứ không phải cảnh mới.

## 5. Công và chi phí

| Chỉ số | Định nghĩa | Nguồn | Mốc | Mục tiêu | Loại |
|---|---|---|---|---|---|
| Token mỗi pha | | `project.json` | Đã ghi | Theo dõi | Báo cáo |
| Chi phí mỗi video | Tiền gọi mô hình và công cụ vẽ | `work/asks.json` (H3) | Chưa có | Trần do chủ kênh đặt (H3) | Chặn khi có trần |
| Thời gian render | Từ lúc bắt đầu tới lúc xong `out/<id>.mp4` | Nhật ký render (S3) | Bánh mì khoảng 7,5 phút (theo mốc thời gian các pha) | Không tăng quá 20% khi thêm `tableau` | Cổng P1 |
| Số lần hỏi lại mỗi pha | | `work/asks.json` (H3) | Chưa có | Theo dõi | Báo cáo |
| `tableau` đạt kiểm tra trong số lần hỏi lại cho phép | | Nhật ký pha storyboard | — | ≥ 80% | Cổng P2 |

## Nhịp đo

- **Mỗi video:** các chỉ số mục 2, 4 và 5 lúc tới cổng video.
- **Mỗi mốc gắn tag:** tổng hợp lại, so với mốc trước; ghi vào mô tả pull request của mốc.
