# 0005. Hoãn hạ tầng render và lưu trữ; không render đám mây chia đoạn

Trạng thái: đã duyệt (28/11/2026, chủ kênh). Việc "ghi thời gian render (0b)" chuyển sang S3, vì 0b đã bỏ
Ngày: 27/11/2026

## Bối cảnh

Đề xuất đầu tiên có: Git LFS cho WAV/PNG/MP4, máy chủ render Linux, rồi Remotion Lambda hoặc Cloud Run, container
chạy `plan tick` theo lịch, kho vật dùng chung cấp kênh. Số đo ngày 27/11/2026:

- 4 video; render một video khoảng 7,5 phút trên máy chủ kênh; lịch `plan/calendar.json` có 6 mục.
- Kho vedee-studio: `.git` khoảng 54 MB. MP4 không nằm trong git. Mỗi dự án thêm 5,6–7,5 MB WAV và khoảng 4 MB ảnh
  giấy.
- `plan tick` chưa có khoá dự án, và `process.exit` cắt ngang việc song song (sửa ở N4, khoá dự án ở H1, ngân sách ở
  H3).
- `remotion.config.ts` cố định 4 luồng "để cùng một dự án ra cùng file trên mọi máy". Dấu vân tay video dựa vào điều
  này.
- Mỗi dự án tự quyết diện mạo trong `5-direction.json`, có máy chống lặp diện mạo giữa các dự án.

## Các phương án

| Hạng mục | Làm ngay | Hoãn có điều kiện | Không làm |
|---|---|---|---|
| Git LFS | Kho nhỏ, lợi ít; clone chỉ có file trỏ làm sai dấu vân tay; không thu nhỏ được lịch sử vì cấm viết lại `main` | **Khi kho vượt khoảng 500 MB hoặc có file vượt 50 MB, chỉ cho file mới** | |
| Máy chủ render | Nút cổ chai hiện là cổng duyệt, không phải render | **Khi render vượt khoảng 2 giờ/tuần; trước đó chứng minh Linux và Windows ra cùng file** | |
| Lambda / Cloud Run | | | **Chia đoạn phá giả định 4 luồng; mất tái lập** |
| Container chạy theo lịch | Chưa có khoá dự án và ngân sách | **Sau H1 và H3; trước đó dùng Task Scheduler của Windows** | |
| Kho vật cấp kênh | Va với quy tắc mỗi dự án một diện mạo; sửa code kênh làm cũ mọi video của kênh | **Khi cùng một vật được vẽ ở từ 3 dự án** | |

## Quyết định

Hoãn Git LFS, máy chủ render, container chạy theo lịch và kho vật cấp kênh, mỗi mục có điều kiện kích hoạt ghi trong
[roadmap.md](../plan/roadmap.md). Không dùng render đám mây chia đoạn. Việc hạ tầng làm ngay: CI trên Windows và `test:e2e`
trong CI (N1), `test:render` trên Windows (Q+4), ghi thời gian render (0b).

## Hệ quả

- Hạ tầng hiện tại là máy chủ kênh và GitHub Actions; mọi thay đổi phải chạy được trên Windows.
- Theo dõi chỉ số thời gian render và dung lượng kho ([metrics.md](../plan/metrics.md)) để biết khi nào điều kiện kích hoạt
  đạt.
