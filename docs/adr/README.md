# Quyết định kiến trúc (ADR)

> **Số hiệu luật trong tài liệu này là số cũ** (trước 29/11/2026, khi 16 luật gộp thành chín luật L-001…L-009). Bảng cũ → mới: [`docs/laws-v2.md`](../laws-v2.md). Giữ nguyên để đọc lịch sử.

Mỗi file ghi một quyết định: bối cảnh, các phương án đã cân nhắc, quyết định, hệ quả. ADR không viết lại. Khi đổi
hướng, viết ADR mới và ghi "Thay bởi ADR xxxx" vào trạng thái của ADR cũ.

Viết ADR khi một quyết định chọn giữa nhiều hướng, khó đảo ngược, hoặc ảnh hưởng nhiều phần của Vedee (renderer,
pipeline, luật, phát hành). Quyết định nhỏ ghi trong mô tả pull request là đủ. Các quyết định trước ngày 27/11/2026
nằm ở [host-mode.md](../plan/host-mode.md) mục 3 (D1–D14); quyết định "vệ tinh" ngày 27/11/2026 đã thay bằng ADR 0008.

## Danh sách

| # | Quyết định | Trạng thái |
|---|---|---|
| [0001](0001-one-roadmap.md) | Một lộ trình hợp nhất, ít việc dở dang | Đã duyệt |
| [0002](0002-tableau-scene.md) | Cảnh `tableau` thay cho track vật xuyên cả video | Đã duyệt |
| [0003](0003-animation-after-quality.md) | Hình động làm sau vòng chất lượng, thí điểm trong một dự án trước | Đã duyệt |
| [0004](0004-keep-l010-l011.md) | Giữ nguyên L-010 và L-011 cho hình động | Đã duyệt |
| [0005](0005-defer-render-infra.md) | Hoãn hạ tầng render và lưu trữ; không render đám mây chia đoạn | Đã duyệt |
| [0006](0006-layout-checkpoints.md) | Điểm kiểm tra bố cục của Q1 suy từ các hàm thời gian của renderer | Đã duyệt |
| [0007](0007-lanes-and-merge-turns.md) | Làn theo quyền sở hữu file và lượt gộp | Thay bởi 0013 |
| [0008](0008-provider-registry-and-router.md) | Provider registry và router thay cho vệ tinh | Đã duyệt |
| [0009](0009-asset-kinds-and-one-work-order.md) | Một danh mục loại tài sản và một phiếu giao việc chung cho mọi hình và tiếng | Đã duyệt |
| [0010](0010-agent-contracts.md) | Một phong bì đầu vào, một phong bì đầu ra và một sổ cho mọi tác nhân | Đã duyệt |
| [0011](0011-channel-code-fingerprint-by-use.md) | Vân tay mã kênh của một video chỉ tính phần kênh mà video đó dùng | Đã chọn |
| [0012](0012-map-sovereignty-picture.md) | Hình nước của core đủ đảo xa, Hoàng Sa và Trường Sa theo thực thể, tên "Biển Đông" cố định | Đề xuất |
| [0013](0013-vedee-lean.md) | Vedee tinh gọn: một lead một đợt, tạm tắt quản lý phiên bản cho tới khi sản xuất | Đã duyệt |
| [0014](0014-agent-protocol.md) | Một giao thức chung cho Orchestrator, Builder, Reviewer, theo đơn vị đợt | Bị thay bởi 0016 |
| [0015](0015-flow-v2.md) | Luồng v2: điều phối theo sự kiện, phiên rà mới, cổng chạy ở nơi chủ kênh trả lời | Đã duyệt (một phần thay bởi 0016) |
| [0016](0016-drop-agent-protocol.md) | Bỏ giao thức ba vai Orchestrator, Builder, Reviewer và file gói | Đã duyệt |
| [0017](0017-video-profiles.md) | Hồ sơ video guide và viral: L-008 có số riêng cho kênh viral | Đã duyệt |
| [0018](0018-ai-clips.md) | Clip do công cụ AI làm đi qua `vedee next` và `vedee submit`, chưa gắn công cụ | Đề xuất |
| [0019](0019-two-gates.md) | Hai cổng duyệt: góc kể và video cuối; cổng video chặn kịch bản còn lỗi hay khẳng định chưa kiểm chứng | Đã duyệt |
| [0020](0020-editorial-recipes.md) | Công thức biên tập: góc kể chọn cách kể, check `scene-share`, hồ sơ theo từng video | Đã duyệt |
| [0021](0021-no-empty-hook-or-card.md) | Khung đầu có hình và chữ hook, không vẽ thẻ trống, thanh câu hỏi một dòng, âm lượng -14 LUFS | Chấp nhận |
| [0029](0029-no-ci.md) | Bỏ GitHub Actions; pull request chỉ cho mã nguồn, phiên tự chạy kiểm tra | Chấp nhận |
| [0030](0030-project-worlds.md) | Mỗi video tự dựng thế giới 3D của nó; core chỉ giữ phần không có diện mạo; bản nháp | Thay bởi 0034 |
| [0031](0031-held-silence.md) | Một chương giữ được khoảng lặng sau lời (`hold`); tiếng riêng của video nằm trong cảnh của nó | Đề xuất |
| [0032](0032-own-form-by-default.md) | Video mới mặc định có hình thức riêng do storyboard đề xuất | Thay bởi 0034 |
| [0033](0033-film-light.md) | Bản chỉ đạo chọn thêm ánh sáng điện ảnh (`motion.light`) | Thay bởi 0034 |
| [0034](0034-one-drawn-flow.md) | Một luồng dựng hình duy nhất: hình vẽ phẳng theo storyboard; bỏ thế giới 3D và lớp 2.5D | Đã duyệt |
| [0035](0035-open-stage.md) | Sân khấu mở `open-stage`: storyboard tự đặt chỗ, đường đi, nhịp và máy quay | Đã duyệt hướng; quy ước bối cảnh thay bởi 0036 |
| [0036](0036-animation-picture-language.md) | Năm quy ước hình ảnh theo cách làm phim hoạt hình; video mới dùng 5 loại cảnh, 2 chuyển cảnh, không hiệu ứng | Đã duyệt hướng |
| [0037](0037-voice-gate.md) | Cổng giọng đọc: chủ kênh nghe giọng trước khi dựng hình; từ điển cách đọc dùng chung; check `unreadable-word` | Chờ chủ kênh gộp |

## Mẫu

```markdown
# NNNN. <Quyết định, một câu>

Trạng thái: đề xuất | đã duyệt (ngày, ai) | thay bởi NNNN
Ngày: DD/MM/YYYY

## Bối cảnh
Vấn đề, bằng chứng (file:dòng, số liệu), ràng buộc.

## Các phương án
| Phương án | Được | Mất |
|---|---|---|

## Quyết định
Chọn gì, một đoạn.

## Hệ quả
Điều trở nên dễ hơn, khó hơn; việc phải làm; khi nào xem lại.
```
