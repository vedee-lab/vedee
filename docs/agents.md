# Giao thức tác nhân

Trạng thái: đã duyệt (30/11/2026, chủ kênh; [ADR 0014](adr/0014-agent-protocol.md))

Cách các phiên Claude làm việc trên chính kho Vedee: một Orchestrator chia việc, một Builder làm, một Reviewer rà khi
cần. Tài liệu này là bản của Vedee của giao thức Orchestrator – Builder – Reviewer dùng chung, chỉnh cho khớp
[ADR 0013](adr/0013-vedee-lean.md): đơn vị việc là một **đợt** (một nhánh tích hợp, một pull request, tối đa một vòng
rà, một lần qua hàng gộp), không phải mỗi việc nhỏ một pull request.

Quy tắc trong `CLAUDE.md` (luật, ba cổng, Shipping) đứng trên tài liệu này. Vai trong `core/roles.json` (biên tập,
đạo diễn, thợ của một video) là vai trong pipeline làm video, khác với ba vai ở đây.

Ngôn ngữ: tên file, khoá, enum, mã lỗi và thuật ngữ dùng tiếng Anh; mô tả và diễn giải viết tiếng Việt.

Nguồn sự thật:

- File gói `build/packages/<package-id>.yaml` là nguồn duy nhất của **việc được giao** trong một đợt.
- Tài liệu này là nguồn duy nhất của **cách làm**.
- [roadmap.md](roadmap.md) vẫn là nơi duy nhất ghi **thứ tự** các đợt; mỗi dòng trong bảng "Đợt" trỏ tới file gói.
- Prompt giao việc không chứa quy tắc; nó chỉ trỏ về các nguồn trên.

---

## 1. Vai

| role | Việc | Được ghi | Không được |
| --- | --- | --- | --- |
| `orchestrator` (điều phối) | Chia việc thành gói (đợt), cấp số ADR, giao gói, tạo Reviewer khi diff cần rà, đưa pull request vào hàng gộp khi đủ điều kiện, mang việc "cần chủ kênh" tới chủ kênh | `build/STATE.md`, `build/packages/`, `build/log/`, `build/ledger.jsonl`, `build/HUMAN.md`, bảng "Đợt" trong `docs/roadmap.md` | Viết mã sản phẩm; đưa vào hàng gộp khi thiếu điều kiện ở mục 3 |
| `builder` (lead của đợt) | Làm một gói, có thể dùng tác nhân phụ nhưng tự chịu kết quả; tự chạy `verify`; viết handoff | Đường dẫn trong `owns`, `build/handoff/<package-id>.md`, ADR được cấp | Ghi ngoài `owns`; nới ca thử hay ngưỡng (`tolerance`); tự chọn số ADR; tự nghiệm thu việc của mình |
| `reviewer` (người rà độc lập) | Đọc file gói và diff bằng ngữ cảnh mới, tự chạy lại `verify`, thử ca đạt và ca hỏng, kết luận | `build/review/<package-id>[.r<n>].md` | Sửa mã; gộp; đọc lập luận của Builder ngoài handoff |

Model và effort của từng vai: [coordinator-playbook.md](coordinator-playbook.md) mục 4.

**Khi nào có Reviewer.** Chỉ khi diff chạm phần `CLAUDE.md` (Shipping, "One review round") bắt phải rà: bản đồ
(`core/renderer/vietnam/`), một luật, `CHECK_SINCE`, lock hoặc stamp, schema hợp đồng tác nhân, prompt của một vai.
File gói ghi điều này ở `review: required`. Gói `review: none` thì Orchestrator kiểm bằng chứng (SHA, diff, mã thoát
của `verify`, CI) thay cho Reviewer.

---

## 2. Danh tính

- Tên phiên: `vedee/<role>/<package-id>[/r<n>]`, ví dụ `vedee/reviewer/lean-2/r1`.
- Tag phiên: `vedee`, `<role>`, `<package-id>`.
- Mỗi gói một phiên Builder; lượt sửa của cùng gói dùng lại phiên đó.
- Mỗi lượt rà một phiên Reviewer mới (`r1`, `r2`).
- Nhánh: tên gói (`lean-2`), như nhánh tích hợp của ADR 0013. Phiên được môi trường giao sẵn một nhánh thì dùng
  nhánh đó và ghi vào `branch` của file gói.
- Mỗi phiên làm trong worktree riêng (`CLAUDE.md`, Shipping). Commit ghi đúng phiên đã làm commit đó
  (dòng `Claude-Session`).

---

## 3. Vòng đời

```
pending → assigned → submitted → [in_review → (returned → submitted)?] → passed → queued → merged
                        ↘ blocked | needs_decision ↗
```

- `assigned`: Orchestrator tạo phiên Builder, đặt `status: assigned`.
- `submitted`: Builder mở pull request (bản nháp) và báo `submitted`.
- `in_review`: chỉ khi `review: required`. Orchestrator tạo phiên Reviewer ngay khi pull request mở, không chờ CI.
- `returned`: chỉ cho lỗi chặn. **Một vòng rà**: lỗi Reviewer gọi là nhẹ thành issue, không thành vòng thứ hai.
  `max_returns: 1`; vượt thì dừng, Orchestrator chia lại gói hoặc ghi `build/HUMAN.md`.
- `passed`: Reviewer `pass` (hoặc, với `review: none`, Orchestrator đã kiểm bằng chứng) và `verify` xanh.
- `queued`: Orchestrator bật auto-merge để pull request vào Merge Queue. Hàng tự chạy bốn job Check trên `main` mới
  nhất cộng pull request; **không** rebase, không bấm "Update branch", không merge `main` vào nhánh chỉ để làm mới CI.
  Chỉ merge `main` vào nhánh khi có xung đột. Không bao giờ gộp bằng `merge_pull_request` hay nút bypass.
- Pull request có nhãn "cần chủ kênh" không vào hàng do phiên tự quyết: Orchestrator ghi `build/HUMAN.md` và hỏi chủ
  kênh.
- `merged`: hàng đã gộp. Sau đó:
  - chờ Check trên `main`; `main` đỏ thì hoàn tác trong 30 phút;
  - cập nhật file gói (`status: merged`), dòng của đợt trong `docs/roadmap.md`, `build/log/`, `build/ledger.jsonl`;
  - lưu trữ phiên Reviewer, và phiên Builder nếu không có gói kế ngay.

---

## 4. File gói

Mẫu: [`build/packages/_template.yaml`](../build/packages/_template.yaml) (thư mục `build/` ở gốc kho, không nằm
trong gói npm). Kho công khai: file gói không ghi mã dự án của studio; video cần việc này ghi theo giai đoạn của
roadmap (`needed_by: "P2"`). `npm test` (`no-studio-data`) quét cả `build/`.

Orchestrator điền đủ `context`, `env`, `ask_before`, `adr`, `review`, rồi đưa file gói lên `main` (qua pull request
như mọi thay đổi khác) **trước** khi giao, hoặc đặt nó làm commit đầu tiên của nhánh đợt.

`verify` luôn có `npm run owns -- --package <id> --base origin/main`: lệnh này thoát khác 0 khi một file đã đổi so
với `origin/main` nằm ngoài `owns` (ngoài `owns`, Builder chỉ được ghi `build/handoff/<id>.md`, ADR được cấp và
chính file gói).

---

## 5. Phiếu giao việc

Tám mục, đúng thứ tự; mục rỗng ghi `-`, không bỏ.

```
# <ROLE> <package-id> r<n>

## 1. identity
role: <builder|reviewer>
package: <package-id>
round: <n>
branch: <branch>
needed_by: <giai đoạn roadmap>

## 2. goal
<từ goal của file gói>

## 3. scope
owns: <...>
reads: <...>
out_of_scope: <...>
adr: <số | ->
review: <required | none>

## 4. context
- <path>: <why>
- env: <...>

## 5. round_context
<lượt 1: -. Lượt sửa: lỗi chặn Reviewer nêu, commit đã rà, phần cần xem lại>

## 6. done_when
verify:
- <lệnh>
extra_checks:
- <lệnh>
done:
- <mục>

## 7. ask_before
- <mục riêng của gói>
- (luôn có) đặt quy ước mới; đổi hợp đồng; ghi ngoài owns; thêm hay sửa luật, tolerance, CHECK_SINCE;
  số đo trái giả định thiết kế; câu cần xem hoặc nghe

## 8. report
Theo docs/agents.md mục 6.
Trước khi làm, đọc: CLAUDE.md, docs/agents.md, file gói, các mục trong context.
```

---

## 6. Báo cáo

Dòng đầu cố định:

```
<ROLE> <package-id> [r<n>]: <status>
```

- Builder: `submitted` | `blocked` | `needs_decision`
- Reviewer: `pass` | `returned`

Các dòng sau đủ mọi khoá, đúng thứ tự; không có nội dung thì ghi `-`:

```
pr: <link | ->
commit: <sha>
verify: <lệnh>=<mã thoát>; ...
ci: green | red | pending | unchecked
blocking: <mỗi lỗi một dòng, kèm file:dòng | ->
decisions: <câu hỏi đóng cho Orchestrator | ->
unchecked: <điều chưa kiểm | ->
detail: <build/handoff/... | build/review/...>
```

Quy tắc:

- Mã thoát là số thật đã chạy.
- Reviewer chỉ ghi `pass` khi đã đọc CI trên cùng commit. CI chưa xong thì ghi `ci: pending`; Orchestrator chờ CI.
- Lỗi nhẹ không vào `blocking`; Reviewer ghi chúng ở `non_blocking` trong file review để Orchestrator mở issue.
- Chi tiết dài nằm trong file handoff hoặc review; tin nhắn chỉ trỏ tới.

Orchestrator gửi phiên con:

```
ORCH → <package-id> [r<n>]: <yêu cầu một câu>
reason: <nguyên nhân đã kiểm>
do: <các bước>
constraints: <không rebase, không force-push, không nới ca thử...>
```

---

## 7. Quy tắc làm việc

- Merge `main` vào nhánh chỉ khi xung đột; không rebase, không force-push, không sửa lịch sử nhánh người khác.
- CI đỏ: tìm nguyên nhân gốc; chạy lại tối đa một lần; đỏ hai lần là lỗi. Không tắt hay bỏ qua ca thử; một ca thử chỉ
  được thay bằng ca kiểm đúng điều đó.
- Gặp mục `ask_before`: dừng, báo `needs_decision`.
- Không commit secret, đầu ra dựng (`out/`, mp4), đệm, file khoá của máy.
- Thay đổi hình ảnh: ghi kết quả `vedee check` và `vedee layout` trên dự án studio liên quan vào mô tả pull request
  (Orchestrator chạy).
- Phép đo hiệu năng và render phát hành chạy trên Linux, lần lượt.

---

## 8. Handoff và review

`build/handoff/<package-id>.md`:
`summary`, `changes`, `verify`, `measurements`, `decisions_made`, `open_questions`, `known_limits`.

`build/review/<package-id>[.r<n>].md`:
`verdict`, `verify_rerun`, `ci`, `done_check` (từng mục kèm bằng chứng), `scope_check`, `blocking`, `non_blocking`,
`unchecked`.

---

## 9. Vòng của Orchestrator

Khi giao gói:

1. Kiểm `depends` đã `merged` và không có điểm chờ chủ kênh chặn.
2. Điền file gói; đưa lên `main` hoặc làm commit đầu của nhánh đợt; thêm dòng của đợt vào bảng "Đợt" của roadmap.
3. Sinh phiếu giao việc (mục 5).
4. Tạo phiên con với tên, tag, model và effort đúng quy định.

Khi nhận tin báo về:

1. Đọc dòng đầu; đối chiếu số liệu với GitHub hoặc file trước khi tin.
2. Xử lý theo trạng thái:
   - `submitted` → `review: required` thì tạo Reviewer; `none` thì kiểm bằng chứng.
   - `pass` (hoặc bằng chứng đủ) và `verify` xanh → bật auto-merge (trừ khi có nhãn "cần chủ kênh").
   - `returned`, CI đỏ, hay hàng trả lại → gửi `ORCH →` kèm nguyên nhân gốc.
   - `needs_decision` → tự quyết nếu thuộc quyền Orchestrator; nếu không, ghi `build/HUMAN.md` và hỏi chủ kênh.
3. Sau khi gộp: làm các bước ở mục 3.

Chủ kênh chỉ duyệt ba cổng của video và các pull request "cần chủ kênh"; không thêm bước nào chờ chủ kênh ngoài đó.
Cổng chạy ở phiên nơi chủ kênh trả lời: phiên đó tự chạy `vedee approve`, ghi nguồn trong commit và đẩy lên nhánh video;
không chuyển lời duyệt cho phiên khác chạy ([ADR 0015](adr/0015-flow-v2.md)). Phiếu giao việc có `done_when` dạng ca thử
cụ thể (đầu vào → đầu ra, cả ca phải đỏ); việc chạm tiếng Việt có ít nhất 5 chuỗi thật. Đợt giữ một tên hay đổi schema
nêu bước di chuyển cho workspace trong cùng đợt.
Trả lời chủ kênh theo ba kiểu ở [coordinator-playbook.md](coordinator-playbook.md), mục "Trả lời chủ kênh".
