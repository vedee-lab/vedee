# 0010. Một phong bì đầu vào, một phong bì đầu ra và một sổ cho mọi tác nhân

Trạng thái: đã duyệt (28/11/2026, chủ kênh, cùng [kế hoạch chuẩn hoá hợp đồng](../archive/contracts-plan.md))
Ngày: 28/11/2026

Liên quan: [ADR 0008](0008-provider-registry-and-router.md) (provider và router), [ADR 0009](0009-asset-kinds-and-one-work-order.md)
(loại tài sản). Thứ tự làm và brief từng việc: [contracts-plan.md](../archive/contracts-plan.md).

## Bối cảnh

Bản kiểm kê ở [contracts-plan.md](../archive/contracts-plan.md) mục 2 đếm 16 hợp đồng giữa Vedee và một tác nhân. Chúng có
cùng một việc (giao một hạng mục, nhận lại, kiểm, nghiệm thu) nhưng mỗi cái một hình dạng:

- Phiếu giao việc là văn xuôi trong prompt (`workOrder` trong `phases.mjs`), chỉ 5 trong 15 call có phiếu, và in khoá
  tiêu chí (`art`) thay cho tên vai (`illustrator`).
- Bảng "call nào, schema trả lời nào, vai nào, làm hay duyệt" nằm ở sáu chỗ: `SCHEMA`, các chỗ đọc thẳng file schema,
  `SCHEMA_OF`, `PHASE_INFO.schema`, `CRITERIA_ROLE` và `CALL_ROLES` của router. `PHASE_INFO.schema` sai ở storyboard
  và sound.
- Luật đến tác nhân theo ba hình dạng (`lawsFor`, `rasterRequests`, `next --json`).
- Ba hình dạng phán quyết (`review-script`, `review-art`, `review-video`); `review-video` cho phép lỗi chặn đi kèm
  `fix: none` (hủ tiếu 2 lần).
- Ticket của chủ nhà, `next --json`, `vedee answer`, `vedee submit` không có `version`.
- Không có sổ ghi ai đã làm hạng mục nào, nên router không áp được D11 theo từng hạng mục và `manifest.provenance` chỉ
  có cho ảnh nộp từ ngoài.

Ràng buộc: tên `call` là khoá của fixture, chủ nhà giả và router; `askFingerprint` là id của ticket; `artFingerprint`
và lock giữ video đã khoá; schema trả lời được gửi nguyên văn cho mô hình.

## Các phương án

| Phương án | Được | Mất |
|---|---|---|
| Để nguyên, chỉ viết tài liệu mô tả | Không chạm code | Sáu bảng vẫn lệch; mỗi vai mới hay loại hình mới lại thêm một hình dạng |
| Viết lại prompt và schema theo một khuôn mới | Sạch nhất | Đổi mọi ticket id và hành vi đúng lúc bài kiểm tra Q đang đo; phải migrate dự án |
| **Bọc: phong bì là dữ liệu đi kèm prompt hiện có, prompt giống từng byte; chỉ thêm trường** | Có một hình dạng chung mà không đổi hành vi; đo được bằng test golden | Phải làm theo thứ tự chặt (golden trước, bọc sau); một thời gian có cả phong bì lẫn văn xuôi |

## Quyết định

1. **Phong bì đầu vào `work-order` v1** cho mọi vai và mọi call: `version`, `id` (= `askId`), `project`, `phase`,
   `call`, `agent` (vai trong `core/roles.json`), `lead`, `role` (`maker` hoặc `reviewer`, như `ask()` và router),
   `item`, `round`, `previous`, `deliverable`, `criteria[]`, `laws[]` (`{id, rule, why, check}`), `inputs[]`, `needs`,
   `reply`, `asset` (ADR 0009), `instructions` (`{system, user}`), `fingerprint`, `handIn`. `renderOrder` cho ra đúng
   prompt hiện nay, giống từng byte.
2. **Phong bì đầu ra `submission` v1** cho mọi đường nộp (`ask` trả về, `vedee answer`, `vedee submit`, provider
   ảnh): `order`, `item`, `agent`, `role`, `by` (provider, model), `via`, `files[]`, `promptHash`, `images`, `usage`,
   `check`, `at`.
3. **Một phán quyết** `{target, ok, severity, fix, note}` cho mọi bước nghiệm thu. Quy tắc "lỗi chặn thì `fix` không
   là `none`" kiểm bằng code, không bằng `if/then` trong schema, vì schema trả lời nằm trong `askFingerprint`.
4. **Một sổ** `work/asks.json`, mỗi mục là một `submission`. `manifest.provenance` và `history` của router suy ra từ
   sổ.
5. **Một bảng vai và call** `core/roles.json`; sáu chỗ hiện có đọc từ đó.
6. **Version**: mọi phong bì có `version` nguyên; bên đọc coi bản không có `version` là 1; đổi version thì đổi bên ghi,
   bên đọc, test và `docs/guide/host-guide.md` trong cùng một PR (không còn bên đọc ngoài Vedee sau khi gỡ Muse). File dự án
   chỉ thêm trường tới tag G; trường bắt buộc thêm sau ghi trong `core/schemas/since.json`.
7. **Năng lực ảnh** của router: `image-generation`, `image-edit`, `image-reference`, mỗi cái chỉ tính sau probe; thiếu
   `image-edit` thì lùi về tạo mới, thiếu tạo mới thì vẽ vector. Không đặt ngân sách API (chủ kênh, Q12).
8. Các bất biến I1–I13 ở [contracts-plan.md](../archive/contracts-plan.md) mục 4 là một phần của quyết định này.

## Hệ quả

- Hai test giữ cho việc bọc không đổi hành vi: `contracts.test.mjs` (X1, đã gộp) ghim schema và fixture;
  `prompts.golden.test.mjs` (X5) ghim prompt của 15 call. Không bước bọc nào gộp khi golden đổi, trừ PR đổi prompt
  có chủ ý và có review độc lập.
- Ticket id của chủ nhà, `artFingerprint` và lock không đổi; không video nào phải migrate hay render lại.
- Tên `call` đóng băng.
- Việc nằm ở các làn H, P, K, M, X theo [contracts-plan.md](../archive/contracts-plan.md) mục 7; phần code chính ở H2, trước
  G3, cùng lúc tách `phases.mjs`.
- Một tag hợp đồng ở cuối W3 (chỉ thêm trường); studio chỉ cần `vedee check`.
- Xem lại nếu sau P6 phong bì và văn xuôi vẫn phải sửa ở hai chỗ cho cùng một thay đổi: khi đó bước kế tiếp là để
  `renderOrder` sinh văn xuôi từ phong bì, qua một PR đổi prompt có review độc lập.
