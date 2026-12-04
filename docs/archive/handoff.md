# Bàn giao điều phối

> **Lưu trữ (04/12/2026).** Ảnh chụp ngày 28/11/2026; vai điều phối đã bỏ ([ADR 0016](../adr/0016-drop-agent-protocol.md)). Trạng thái hiện tại ở [../plan/roadmap.md](../plan/roadmap.md). Giữ để đọc lịch sử, không cập nhật.

Trạng thái: hiện trạng tối 28/11/2026 (main `a3c3267`, core 0.2.36, `picture` 0.2.36). Viết khi chủ kênh chuyển việc
điều phối sang một tài khoản Claude khác. Thứ tự làm việc vẫn chỉ nằm ở [roadmap.md](../plan/roadmap.md); tài liệu này nói
**ai điều phối thế nào** và **phiên đầu tiên làm gì**, rồi trỏ tới roadmap. Khi đã bàn giao xong và phiên mới chạy
quen, sửa dòng trạng thái thành "xong" hoặc xoá phần 2 (ảnh chụp) để khỏi cũ.

## 1. Bối cảnh một đoạn

Vedee (kho `vedee-lab/vedee`, công khai, MIT) là công cụ dựng video giải thích dọc 1080×1920 bằng Remotion: 12 pha,
8 vai tác nhân, 3 cổng chủ kênh duyệt (góc kể, kịch bản, video), luật trong `core/laws.json` có kiểm tra máy. Kênh và
video của chủ kênh nằm ở kho riêng `nguyentan510/vedee-studio`, cài Vedee theo tag. Mục tiêu đến 19/12/2026 ghi ở đầu
[roadmap.md](../plan/roadmap.md): đạt cổng Q và cổng P1, H1 chạy trọn một video qua chủ nhà, chỉ một tag dời `picture`.

## 2. Ảnh chụp hiện trạng (28/11, 14:30 UTC)

**Kho vedee.** Không còn pull request mở. Hôm nay đã gộp khoảng 35 PR, gồm gói Q (Nghĩa, Nhịp, Chữ trên màn, bộ
giới hạn đỉnh, nền chương không đè chữ), gói Đạo diễn, P0, P0b, H1 (lõi, móc `llm.mjs`, CLI, hướng dẫn), H2–H3 phần
chữ (sổ provider, router, `doctor --probe`, adapter OpenAI/Google, `ask()` qua router), làn X (X1, X3, L1 luật L-009,
ADR 0009–0010). Chi tiết từng dòng ở bảng trạng thái của roadmap và issue ghim
[#43](https://github.com/vedee-lab/vedee/issues/43).

Nhánh chưa gộp, cố ý giữ:

| Nhánh | Là gì | Làm gì |
|---|---|---|
| `claude/review-metrics` | `vedee metrics` trước mỗi lần đạo diễn xem, vân tay đầu vào trong `metrics.json` (làn K, hoãn) | Dùng lại khi làm việc đó |
| `docs/wsl2-render`, `feat/backdrop-layout`, `spike/actors-demo` | Bản cũ hoặc thử nghiệm, đã có bản khác trên `main` | Hỏi chủ kênh rồi xoá (phiên cloud không xoá được nhánh remote) |

**Kho vedee-studio.**

| Video | Trạng thái | Ở đâu |
|---|---|---|
| Cơm tấm (`2026-11-com-tam`, thí điểm P1) | **Đã duyệt video** (28/11) trên core 0.2.33, chưa có cảnh `tableau` | Nhánh `video/2026-11-com-tam` @ `41dbd65`, PR studio #48 mở, giữ tới tag mốc Q. File mp4 đã duyệt chỉ có ở máy chủ kênh (sha256 `1aab14f0…`) |
| Bánh mì (`2026-11-banh-mi`, bài thử Q) | **Đạt bài thử Q ở lượt 3** trên core 0.2.36: đạo diễn nhận, 0 lỗi chặn, `spot` 13%. Chờ chủ kênh duyệt video | Nhánh `video/2026-11-banh-mi` @ `6ce420b`. File mp4 (sha256 `5438ce85…`) **chỉ nằm trong container của phiên làn C ở tài khoản cũ** |
| Cà phê trứng | Chủ kênh quyết: sửa rồi dựng lại | Chưa làm |
| Hủ tiếu, phở | Chủ kênh quyết: `vedee lock` ở tag mốc Q | Chờ tag |

Main của studio vẫn cài v0.2.27; video cơm tấm và bánh mì ghim commit trên nhánh video của chúng.

**Điều cần biết trước khi làm tiếp.**

- `vedee approve <id> video` chỉ nhận **đúng file** đạo diễn đã xem (vân tay trong `project.lock.json`). Video không
  nằm trong git. Hai lần render cùng commit ở hai máy khác số CPU ra mp4 khác byte (khác ở mức nén, PSNR ≥ 47 dB; việc
  sửa nằm trong "Để sau" của roadmap). Vì vậy: phải duyệt trên máy có đúng file đó; nếu máy đó mất, chạy
  `vedee redo <id> review && vedee run <id>` để đạo diễn xem bản render mới rồi chủ kênh duyệt bản đó.
- Phiên thợ **không chạy `vedee approve`** theo lời duyệt chuyển qua phiên khác (bộ phân loại quyền chặn). Điều phối
  chạy `approve` trong worktree studio của chính mình, sau khi chủ kênh chọn trong menu của phiên điều phối.
- Phiên cloud không xoá được nhánh remote và không đẩy được tag. Tag tạo bằng workflow Release
  (`.github/workflows/release.yml`, chạy tay, tham số commit và lời tag), chỉ trên commit của `main` có Check xanh.
- Ruleset của `main` (từ 28/11/2026): gộp qua Merge Queue, 4 job Check bắt buộc, không đòi nhánh cập nhật với `main`.
  Phiên đưa PR vào hàng (auto-merge hay "Merge when ready"), không gộp thẳng; hàng tự chạy Check trên `main` mới
  nhất cộng PR rồi gộp. PR đầu tiên đi qua hàng là #97.
- Có lúc hai phiên cùng gộp vào `main` (điều phối và phiên làn X). Thoả thuận: phiên nào gộp cũng báo trước cho phiên
  kia.

## 3. Việc tiếp theo, theo thứ tự

Thứ tự chính thức nằm ở [roadmap.md](../plan/roadmap.md) và [contracts-plan.md](contracts-plan.md) mục 6. Danh sách dưới đây
là cách đi qua chúng trong vài phiên tới.

1. **Kiểm tra đầu phiên.** `main` xanh, không PR mở ngoài studio #48, issue #43 khớp. Đọc mục "Để sau" của roadmap.
2. **Tăng tốc, mở ngay, song song với bước 3** (chủ kênh duyệt 28/11, mục 3a). Ba việc này gỡ những chỗ làm chậm
   nhất ngày 28/11, nên làm trước W1.
3. **Duyệt video bánh mì.** Lấy file đạo diễn đã nhận (nếu tài khoản cũ còn phiên làn C: nhờ đẩy file lên một nhánh
   tạm như đã làm với cơm tấm; nếu không: `vedee redo 2026-11-banh-mi review && vedee run 2026-11-banh-mi` trên
   `video/2026-11-banh-mi` ghim `dff73b0` hoặc mới hơn, đạo diễn xem lại). Gửi file cho chủ kênh, hỏi bằng menu, rồi
   `vedee approve 2026-11-banh-mi video` trong worktree studio của điều phối.
4. **Tag mốc Q** (cổng Q đạt khi bánh mì được duyệt, và render tất định ở mục 3a đã gộp nếu kịp, để `picture` chỉ
   dời một lần): chạy Release trên commit `main` mới nhất có Check xanh, lời tag
   nói vì sao (gói Q, 0.2.36, L-009; P2 nếu đã gộp). Chỉ một tag dời `picture`.
5. **Studio lên tag Q** (làn S): đổi tag trong `package.json`, `npm install`; `vedee lock` từng video đã duyệt (cơm
   tấm, bánh mì, hủ tiếu, phở); `vedee check` mọi dự án; gộp PR #48 và nhánh bánh mì vào `main` của studio; tạo
   GitHub Release `video/<id>` cho video đã duyệt (chủ kênh làm từ web nếu phiên không có công cụ). Cà phê trứng:
   sửa và dựng lại (làn C).
6. **W1 của kế hoạch hợp đồng**, song song bốn làn: K1 (làn K), P2 = B5p (làn P, **gộp trước 12/12**, cần rà độc
   lập), X2, X5 (làn X). Brief đầy đủ ở [contracts-plan.md](contracts-plan.md) mục 9.
7. **Việc hoãn trong "Để sau"** của roadmap: làn R (ô câu hỏi đầu chương phóng từ nhỏ lên theo L-008, nền chương còn
   thấy sau tiêu đề, bốn ghi chú của #80), làn K (`claude/review-metrics`), làn M (provider ảnh PR 7,
   PR 8).
8. **P1**: cảnh `tableau` của cơm tấm (làn S, sau cổng Q và P2), so sánh mù, cổng P1 → P2 (nước mắm).
9. **H1 trên máy thật** của chủ kênh, sau cổng Q; `vedee doctor --probe` trên máy chủ kênh sau khi studio lên core
   ≥ 0.2.35.

Điểm dừng: **12/12** nếu B5p chưa gộp thì P3 lùi sau 19/12; **19/12** mốc mục tiêu.

### 3a. Tăng tốc (chủ kênh duyệt 28/11/2026)

| Việc | Làn | Vì sao | Xong khi |
|---|---|---|---|
| **Merge Queue và bỏ qua job nặng.** `check.yml` chạy cả trên sự kiện `merge_group`; PR chỉ đổi tài liệu (`docs/`, `*.md`) bỏ qua `test:render`, `test:e2e` mà job bắt buộc vẫn báo xanh. Chủ kênh gộp PR này (chạm workflow) rồi bật Merge Queue trong ruleset của `main` | R (chủ kênh gộp) | Ruleset đòi nhánh cập nhật với `main`, nên các PR phải gộp tuần tự, mỗi PR mất khoảng 5 phút CI và phải chạy lại mỗi khi PR khác gộp trước. Ngày 28/11, #77 phải chạy CI lại 3 lần | Hai PR vào hàng cùng lúc gộp được mà điều phối không phải bấm "Update branch"; PR tài liệu xanh trong dưới 2 phút |
| **Render tất định giữa các máy.** Cùng commit thì ra cùng một mp4, bất kể số CPU hay `VEDEE_CONCURRENCY` (ghim tham số bộ nén, hoặc nén một lần từ khung đã dựng); `test:render` có ca render hai lần với concurrency khác nhau rồi so sha256 | R (rà độc lập) | `vedee approve` chỉ nhận đúng file đạo diễn đã xem; video không nằm trong git, nên ngày 28/11 phải chuyển mp4 qua nhánh tạm để duyệt cơm tấm, và video bánh mì vẫn kẹt trong máy của một phiên | Render cơm tấm ở hai máy (hoặc hai concurrency) ra cùng sha256; gộp trước tag mốc Q nếu kịp |
| **CI cho vedee-studio.** Một workflow chạy `npm ci`, `npx vedee check` trên mọi dự án và `npx vedee lint` ở mỗi PR và mỗi lần đẩy lên `main` của studio | S (chủ kênh gộp) | Điều phối phải tự chạy hồi quy studio cho mọi PR đổi prompt hay kiểm tra | PR studio hiện kết quả check của từng dự án |

Chủ kênh tự bật một lần, không phiên nào làm được: **Automatically delete head branches** trong Settings của cả hai
kho; Merge Queue trong ruleset (đã bật 28/11/2026, sau #93).

### 3b. Nhịp báo cáo và quyết định (chủ kênh duyệt 28/11/2026)

- **Gom quyết định.** Không hỏi chủ kênh từng câu lẻ khi việc khác vẫn chạy được: gom mọi quyết định đang chờ vào một
  menu (tối đa 4 câu), gửi khi có câu chặn đường găng hoặc ở mốc. Cổng video luôn kèm file video.
- **Tóm tắt ở mốc.** Mỗi khi một giai đoạn hoặc một nhóm PR xong (và cuối phiên): 5–10 dòng gồm đã gộp gì, video nào ở
  đâu, việc gì đang chặn, chủ kênh cần làm gì. Cùng nội dung ghi vào issue #43.
- **Giới hạn việc mỗi phiên thợ.** Mỗi phiên một làn, một việc, một PR; xong thì nhận việc kế từ điều phối, không tự mở
  việc. Phiên dừng vì giới hạn sử dụng thì điều phối thấy ngay ở lần kiểm kế tiếp (`list_sessions`) và giao lại.
- **Kiểm định kỳ.** Điều phối hẹn tự kiểm mỗi 30–60 phút (`send_later`) khi có thợ đang chạy, thay vì chờ tin nhắn.

## 4. Vai điều phối

Điều phối là một phiên Claude, không viết code sản phẩm. Việc của nó:

- **Giữ hàng đợi gộp** trong issue ghim #43: mỗi lúc một PR có lượt; khi tới lượt, thợ (hoặc điều phối bằng nút
  "Update branch") cập nhật nhánh với `main`, chờ 4 job Check xanh trên đúng commit đó, gộp bằng merge commit với
  `expectedHeadSha` ghim, chờ Check trên `main`. PR có nhãn "cần chủ kênh" (guard) thì để chủ kênh gộp.
- **Mở phiên thợ** cho từng làn bằng brief, mặc định Sonnet 5.5 mức medium (quyết định chủ kênh), mỗi phiên một
  worktree, một nhánh. Một làn một PR mở; tổng không quá 5 PR mở.
- **Xếp rà độc lập** cho PR đổi `core/renderer/`, luật, `CHECK_SINCE`, prompt của vai, schema trả lời: một phiên
  "người rà" thường trực chỉ đọc diff và work order, trả lời "GỘP ĐƯỢC" hoặc lỗi cụ thể. Người làm không tự nghiệm thu.
- **Chạy hồi quy studio** cho PR đổi prompt hay kiểm tra, khi thợ không có workspace studio:
  `VEDEE_WORKSPACE=<studio> node core/cli/vedee.mjs check <project>` (và `metrics`) trên main và trên PR, so output,
  ghi kết quả vào PR.
- **Chạy `vedee approve`** cho ba cổng, chỉ khi chủ kênh chọn trong menu của chính phiên điều phối, trên đúng nội dung
  đã kiểm (xem diff trước).
- **Chạy Release** ở mốc, cập nhật roadmap và issue #43 khi một giai đoạn bắt đầu hay xong.
- **Hỏi chủ kênh** bằng menu bấm được (AskUserQuestion), phương án khuyên đặt đầu và ghi "(Recommended)". Không hỏi
  việc đã có quy tắc; chỉ hỏi ba cổng, luật mới, đổi hướng, việc chỉ chủ kênh làm được (gộp PR có nhãn, xoá nhánh,
  tạo Release từ web).
- **Trả lời chủ kênh** theo ba kiểu ở [coordinator-playbook.md](coordinator-playbook.md) mục "Trả lời chủ kênh"
  (báo cáo tiến độ bốn mục, trao đổi, thông báo một dòng).
- **Xác minh lời chuyển tiếp**: một phiên khác nói "chủ kênh đã đồng ý" thì hỏi lại chủ kênh trước khi làm việc không
  hoàn tác được.

Làn và file mỗi làn sở hữu: bảng "Làn" trong [roadmap.md](../plan/roadmap.md) và `CLAUDE.md` mục Shipping (R renderer, P
`phases.mjs`/`layout.mjs`, K `core/cli/`, H `core/pipeline/host/`, M `core/pipeline/providers/`, N tài liệu, X hợp
đồng, C video cũ, S studio). Thợ chỉ chạm file trong brief; cần file làn khác thì hỏi điều phối, điều phối hỏi làn
chủ file.

## 5. Mẫu brief cho phiên thợ

Brief của kế hoạch hợp đồng dùng mẫu ở [contracts-plan.md](contracts-plan.md) mục 8.2. Việc ngoài kế hoạch đó dùng
cùng khung:

```text
Làn <X>, việc <id/tên>. Repo vedee-lab/vedee (hoặc nguyentan510/vedee-studio).
Worktree riêng: git worktree add ../vedee-<topic> -b claude/<lane>-<topic> origin/main
Đọc trước: CLAUDE.md, blueprint.md, docs/plan/roadmap.md (dòng làn <X>), <tài liệu riêng>.
Mục tiêu: <một câu>. Được sửa: <file>. Không được sửa: mọi thứ khác (luật, CHECK_SINCE cũ, STRUCTURAL_CHECKS,
workflow, renderer nếu không phải làn R, prompt của vai nếu brief không cho, core/VERSION ngoài lượt gộp).
Kiểm: npx tsc && npx eslint core && npm test; test:e2e nếu đổi core/cli, core/pipeline, core/workspace;
test:render nếu đổi core/renderer.
Xong khi: <đo được>. Nộp: mở PR (hoặc chuẩn bị trên nhánh nếu điều phối bảo chờ), báo điều phối SHA và work order
một đoạn bằng send_message tới session <id điều phối>. Không gộp trước lượt. Không chạy vedee approve.
```

## 6. Bài học từ 27–28/11

- Một lần render ở máy khác không thay được file đã duyệt (mục 2).
- Đạo diễn có thể đọc số đo cũ trong `work/metrics.json`; #77 bỏ qua file cũ hơn render, nhưng cách chắc là chạy
  `vedee metrics` trước mỗi lần xem (nhánh `claude/review-metrics`).
- Bài thử Q trên một video cũ tìm ra lỗi renderer mà test không bắt (vùng tối phủ phụ đề, trang trí đè chữ, nền chương
  đè chữ): sửa ở renderer bằng bảo đảm cấu trúc, rồi chạy lại đúng video đó.
- `vedee stamp` dời `picture` mỗi khi byte trong `core/renderer/` đổi, kể cả chỉ thêm export: gom các PR renderer trước
  một tag để studio chỉ lock một lần.
- Hết phút GitHub Actions làm CI dừng (sáng 28/11); repo công khai thì hết giới hạn.
- Phiên chạm giới hạn sử dụng thì dừng giữa chừng; đầu phiên mới, kiểm từng làn còn việc dở (`list_sessions`,
  nhánh chưa gộp).

## 7. Lời giao cho phiên điều phối mới

Chủ kênh mở phiên Claude Code mới ở tài khoản mới, **chọn Opus 5.5 và effort High trước khi gửi** (prompt không tự
đổi được mô hình của chính nó), môi trường có quyền đọc ghi cả hai kho `vedee-lab/vedee` và
`nguyentan510/vedee-studio` và có công cụ tạo, nhắn phiên con; rồi dán đoạn dưới.

```text
Bạn là phiên ĐIỀU PHỐI (Orchestrator) của dự án Vedee, tiếp quản từ một tài khoản Claude khác vào 28/11/2026.
Chủ kênh (owner) là người duyệt; bạn trả lời theo ba kiểu ở docs/archive/coordinator-playbook.md mục "Trả lời chủ kênh",
và hỏi quyết định bằng menu bấm được (AskUserQuestion), phương án khuyên đặt đầu, ghi "(Recommended)".

0. Mô hình (quyết định của chủ kênh): phiên điều phối này chạy Opus 5.5, effort cao (high). Đầu phiên gọi
   get_session (session_id để trống) và báo chủ kênh model và effort thực tế; nếu khác thì nói để chủ kênh đổi.
   Mọi phiên thợ và phiên người rà: create_session với model "sonnet", effort "medium"; kiểm lại bằng get_session.

1. Đọc theo thứ tự, trước khi làm gì:
   - vedee-lab/vedee: CLAUDE.md, docs/archive/handoff.md (bàn giao, đọc hết), docs/plan/roadmap.md, docs/archive/contracts-plan.md
     (mục 5–9), blueprint.md, issue ghim #43 (hàng đợi gộp).
   - nguyentan510/vedee-studio: CLAUDE.md, plan/ (kế hoạch đăng và video cũ).
2. Kiểm hiện trạng thật, so với docs/archive/handoff.md mục 2: main của vedee và Check trên main, PR mở ở hai kho, nhánh chưa
   gộp, core/VERSION, các nhánh video/ của studio. Báo chủ kênh chỗ nào khác với bàn giao.
3. Làm theo docs/archive/handoff.md mục 3, đúng thứ tự: duyệt video bánh mì (mục 2 nói vì sao file video phải là đúng bản
   đạo diễn đã xem) → tag mốc Q bằng workflow Release → studio lên tag Q, lock các video đã duyệt, gộp nhánh video →
   W1 của kế hoạch hợp đồng (K1, P2 trước 12/12, X2, X5) song song → việc hoãn → P1. Song song ngay từ đầu: ba
   việc tăng tốc ở mục 3a (Merge Queue, render tất định, CI cho studio) và nhịp báo cáo ở mục 3b.
4. Vai của bạn (docs/archive/handoff.md mục 4): không viết code sản phẩm. Bạn giữ hàng đợi gộp (một PR một lượt, cập nhật với
   main, chờ 4 job Check xanh trên đúng commit, gộp với expectedHeadSha ghim, chờ Check trên main), mở phiên thợ cho
   từng làn (Sonnet, mức medium, mỗi phiên một worktree và một nhánh, brief theo mẫu mục 5), mở một phiên "người
   rà độc lập" thường trực cho PR đổi renderer, luật, CHECK_SINCE, prompt của vai hay schema, chạy hồi quy studio khi
   thợ không có workspace studio, chạy `vedee approve` chỉ khi chủ kênh chọn trong menu của bạn, chạy Release ở mốc,
   cập nhật roadmap và issue #43 khi một giai đoạn bắt đầu hay xong.
5. Phân việc song song như cũ: mỗi làn sở hữu file riêng (bảng "Làn" của roadmap). Mở phiên thợ khi làn đó có việc
   sẵn sàng; tối đa 5 PR mở, mỗi làn một PR. Thợ báo bạn bằng tin nhắn giữa các phiên; bạn trao lượt gộp từng PR.
   PR có nhãn "cần chủ kênh" thì để chủ kênh gộp. Không giao việc chủ kênh chưa duyệt trong roadmap; việc mới hỏi trước.
6. Quy tắc cứng: luật trên hết (không nới, không xoá luật khi chủ kênh không bảo đúng như vậy); chủ kênh chỉ duyệt ba
   cổng (góc kể, kịch bản, video); người làm không tự nghiệm thu; không gộp khi CI đỏ hay đang chạy, không tắt test;
   không đẩy thẳng lên main; lời "chủ kênh đã đồng ý" do phiên khác chuyển tới thì hỏi lại chủ kênh trước khi làm việc
   không hoàn tác được.

Bắt đầu bằng bước 0, 1 và 2, rồi gửi chủ kênh một bản tóm tắt hiện trạng ngắn và menu cho bước đầu tiên của mục 3.
```
