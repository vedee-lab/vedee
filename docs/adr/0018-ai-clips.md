# 0018. Clip do công cụ AI làm: giao diện trung lập, chưa gắn công cụ

Trạng thái: đề xuất (08/12/2026)
Ngày: 08/12/2026

## Bối cảnh

Bộ quy chuẩn ([video-standard](../reference/video-standard.md)) cho phép cảnh viral dùng đoạn video ngắn do công cụ AI
làm ngoài Vedee. Hiện chưa có công cụ nào được chọn, và theo [ADR 0013](0013-vedee-lean.md) bộ định tuyến nhiều nhà
cung cấp và hợp đồng agent đang đóng băng. Vedee đã có đường giao việc cho công cụ ngoài: `vedee next --json` nói việc
đang chờ, `vedee submit` nhận kết quả (hiện cho ảnh raster, contracts.md 5.7).

## Quyết định (giả định, chủ kênh duyệt khi có công cụ)

- Không gắn công cụ nào, không thêm lệnh CLI mới: clip đi cùng đường `vedee next` và `vedee submit`, như ảnh raster.
- Một clip là một phiếu có `asset` kiểu `clip` (mp4, tối đa 6 giây, đúng khung 9:16 của kênh, không âm thanh), nộp
  kèm `--provider` và `--model` để ghi nguồn.
- Clip chỉ là nền hoặc chèn trong một cảnh; chữ, số liệu, bản đồ và nhãn vẫn do renderer vẽ (L-001 và các luật tầng 1
  không đổi). Hình AI không được vẽ bản đồ, quốc kỳ, người thật hay thương hiệu.
- Clip qua kiểm máy như ảnh raster (khung hình, độ dài, không chữ lạ), rồi đạo diễn xem bằng mắt; công cụ không tự
  nhận việc của mình.
- Frame vẫn là hàm của số khung: clip đưa vào bằng `OffthreadVideo`, kèm ca `test:render`, trước khi bật cho kênh.

## Hệ quả

- Chưa có mã trong PR này; việc triển khai chờ chọn công cụ và là PR riêng.
- Khi có công cụ, chỉ cần một adapter ngoài Vedee gọi `vedee submit`.
