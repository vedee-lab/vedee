# 0001. Một lộ trình hợp nhất, ít việc dở dang

Trạng thái: đã duyệt (28/11/2026, chủ kênh). Giai đoạn 0b (đăng và đo) sau đó bị bỏ: Vedee không đăng video
Ngày: 27/11/2026

## Bối cảnh

Ngày 27/11/2026 có hai kế hoạch cùng chạy: kế hoạch N/Q/H/C ([host-mode.md](../plan/host-mode.md)) do một phiên làm trên
nhánh `feat/foundation`, và kế hoạch hình động do một phiên khác viết. Hai phiên cùng dùng số phiên bản 0.2.22 cho hai
thay đổi khác nhau. Một thay đổi renderer chưa commit nằm trong checkout mà phiên kia dùng để gộp.

Cũng trong ngày đó: Vedee có 121 commit trong 2 ngày, vedee-studio phải ghim commit 3 lần, và chưa có video nào được
đăng (`plan/published.json` rỗng). Không kế hoạch nào có việc "đăng và đo", nên không ai biết người xem phản ứng ra sao.

## Các phương án

| Phương án | Được | Mất |
|---|---|---|
| Mỗi kế hoạch tự giữ thứ tự riêng | Không phải gộp tài liệu | Va phiên bản, va file, không biết việc nào trước |
| Một lộ trình, không giới hạn việc dở dang | Một thứ tự | Nhiều luồng cùng sửa `phases.mjs` và `vedee.mjs`, gộp khó |
| **Một lộ trình, tối đa hai luồng code và một luồng nội dung** | Một thứ tự, ít xung đột, có luồng đăng video | Một số việc phải chờ |

## Quyết định

[roadmap.md](../plan/roadmap.md) là nơi duy nhất ghi thứ tự làm việc. Tối đa hai luồng code và một luồng nội dung cùng lúc,
mỗi luồng một worktree. Thêm giai đoạn 0 (dọn nhà) và 0b (đăng và đo, chạy ngay). Mục tiêu và chỉ số ghi ở
[vision.md](../plan/vision.md) và [metrics.md](../plan/metrics.md).

## Hệ quả

- Mỗi pull request bắt đầu hoặc xong một giai đoạn phải cập nhật bảng trạng thái trong roadmap.md.
- Các tài liệu kế hoạch khác (host-mode.md, animation.md) giữ chi tiết, không giữ thứ tự.
- Chạy nhiều agent song song chỉ trong giới hạn hai luồng code; các cổng duyệt của người vẫn đi lần lượt.
- Xem lại khi có từ hai người hoặc hai máy cùng làm Vedee thường xuyên.
