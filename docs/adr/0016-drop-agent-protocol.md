# 0016. Bỏ giao thức ba vai Orchestrator, Builder, Reviewer và file gói

Trạng thái: đã duyệt (04/12/2026, chủ kênh)
Ngày: 04/12/2026

## Bối cảnh

[ADR 0014](0014-agent-protocol.md) đặt ba vai làm việc trên chính kho Vedee (Orchestrator, Builder, Reviewer), file gói
`build/packages/<đợt>.yaml`, phiếu giao việc tám mục, báo cáo có dòng đầu cố định và `npm run owns`. Chủ kênh thấy hệ
thống này không hiệu quả.

## Quyết định

- Bỏ ba vai, file gói, `build/` (STATE, HUMAN, packages, handoff) và `docs/agents.md`.
- Mỗi việc một nhánh và một pull request, đi hàng gộp một lần. Không vòng rà bắt buộc; chỉ rà khi chủ kênh yêu cầu.
- Giữ nguyên: ba cổng duyệt của chủ kênh, vai trong pipeline làm video (`core/roles.json`), luật nền, bốn job Check
  bắt buộc, hàng gộp, nhãn "cần chủ kênh" của `guard`, cấm bypass và cấm tắt test.
- Không còn ai giữ `main` theo đợt (ADR 0015 mục "một người giữ `main`" thôi áp dụng).

## Hệ quả

- Hết lễ nghi giao việc; đổi lại không còn bước rà độc lập tự động cho PR chạm bản đồ, luật, `CHECK_SINCE`, lock/stamp
  hay prompt vai. Phần luật và workflow vẫn được `guard` gắn nhãn và chờ chủ kênh; bản đồ (L-001) vẫn có test và kiểm
  tra máy giữ.
- `npm run owns` và `core/cli/owns.mjs` còn trong mã nhưng không còn ai bắt buộc dùng; xoá khi có đợt dọn mã.
- Các ADR 0013 và 0015 còn ghi cơ chế "một lead một đợt" như lịch sử.
