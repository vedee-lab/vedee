# 0014. Một giao thức chung cho Orchestrator, Builder, Reviewer, theo đơn vị đợt

Trạng thái: bị thay bởi [ADR 0016](0016-drop-agent-protocol.md) (04/12/2026); đã duyệt 30/11/2026, chủ kênh
Ngày: 30/11/2026

## Bối cảnh

Cách giao việc cho các phiên nằm rải ở [handoff.md](../archive/handoff.md) (mẫu brief), [coordinator-playbook.md](../archive/coordinator-playbook.md)
và [contracts-plan.md](../archive/contracts-plan.md) mục 8.2: mỗi chỗ một mẫu brief, báo cáo của thợ và người rà không có dạng
cố định, nên điều phối phải đọc văn xuôi để biết SHA, mã thoát và CI. Không gì kiểm được thợ chỉ sửa file trong brief
("May change") ngoài mắt của điều phối.

Chủ kênh đưa một giao thức dùng chung cho nhiều dự án: file gói YAML, phiếu giao việc tám mục, báo cáo có dòng đầu cố
định, mỗi gói một pull request và gói nào cũng qua Reviewer. Phần sau ngược [ADR 0013](0013-vedee-lean.md) (một lead
một đợt, một pull request, chỉ rà khi diff chạm phần cần rà).

## Các phương án

| Phương án | Được | Mất |
|---|---|---|
| A. Áp nguyên văn | Giống các dự án khác | Thay ADR 0013 vừa duyệt; mỗi việc nhỏ lại một pull request, một vòng rà, một lượt hàng gộp |
| B. Áp phần khung, giữ đơn vị đợt của ADR 0013 | Phiếu, báo cáo, file gói, kiểm `owns` bằng máy; nhịp gộp không đổi | Khác bản dùng chung ở đơn vị việc, điều kiện có Reviewer và `max_returns` |
| C. Không áp | Không phải đổi gì | Báo cáo và phạm vi vẫn kiểm bằng mắt |

## Quyết định

B (chủ kênh chọn, 30/11/2026). docs/agents.md (đã bỏ, ADR 0016) là bản của Vedee: một gói là một đợt; Builder là lead
của đợt; Reviewer chỉ khi diff chạm phần `CLAUDE.md` bắt rà, một vòng (`max_returns: 1`), lỗi nhẹ thành issue; gộp
chỉ qua Merge Queue, không làm mới nhánh trước khi vào hàng. File gói, trạng thái điều phối, handoff và review nằm
trong `build/` ở gốc kho; kho công khai nên `no-studio-data` quét cả `build/`, và file gói gọi video theo giai đoạn
roadmap thay cho mã dự án. Phạm vi được kiểm bằng `npm run owns` (`core/cli/owns.mjs`). Roadmap vẫn là nơi duy nhất
ghi thứ tự các đợt.

## Hệ quả

- Dễ hơn: điều phối đọc dòng đầu báo cáo thay vì văn xuôi; ghi ngoài phạm vi làm `verify` đỏ.
- Khó hơn: mỗi đợt thêm một file gói và một file handoff phải giữ đúng.
- Mẫu brief cũ ở handoff.md và contracts-plan.md mục 8.2 vẫn đọc được cho lịch sử; đợt mới dùng phiếu ở agents.md
  mục 5.
- Xem lại khi vào sản xuất (cờ `enforceVersioning` bật lại), hoặc khi chủ kênh muốn khớp hẳn bản dùng chung (phương án A).
