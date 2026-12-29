# Lộ trình

> **Số hiệu luật trong tài liệu này là số cũ** (trước 29/11/2026, khi 16 luật gộp thành chín luật L-001…L-009). Bảng cũ → mới: [`docs/laws-v2.md`](../laws-v2.md). Giữ nguyên để đọc lịch sử.

Trạng thái: đã duyệt (28/11/2026, chủ kênh), gồm kế hoạch chung của hội đồng 6 chuyên gia cùng ngày; cập nhật theo
`main` ngày 29/11/2026. Giai đoạn 0, N, Q, P0, P1, P0b và C xong (Q: tag v0.2.36; hợp đồng W1–W3: tag v0.2.43).
P2 xong (23/12/2026). H1, G, D, H2–H3 **đã dừng** (chủ kênh, 23/12/2026, [ADR 0028](../adr/0028-stop-open-roadmap.md)); không còn giai đoạn nào đang làm. Đợt `lean-1` xong (#162).
Cập nhật 09/12/2026: năm video ẩm thực đã release ngày 9/12; môi trường cloud của studio chạy qua studio#70; chế độ host
(provider `host`) chạy trọn trên CI; duyệt còn hai cổng, góc kể và video ([ADR 0019](../adr/0019-two-gates.md)); `core/cli/vedee.mjs`
tách thành `shared.mjs` và `commands/` (đợt `cli-split`).
Cập nhật 18/12/2026: L-003 có check máy cho một vế (`brand-names`, danh sách ở `core/brand-names.json`, #209; các vế còn lại vẫn do
Biên tập trưởng và đạo diễn giữ); studio ghim `49fc418` và `vedee check` đạt cả 14 dự án; mốc chỉ số hình mới cho 12 video
(mốc cũ ở [metrics.md](metrics.md) là 4 video). Chiều 18/12: P2 (nước mắm) đã qua cổng video, chủ kênh duyệt (studio#81); cổng P2 còn chờ số lần
qua và so sánh mù. H1 máy thật chưa chạy; H1, cùng E và F của `visual-upgrade`, là việc mở cho lộ trình tới.
Cập nhật 23/12/2026: chủ kênh duyệt cổng P2. Số qua `check tableau` ở lượt đầu, cùng một phiếu (#213, #216): 8/10. So sánh mù
làm trên một bản dựng thử của nước mắm (không phải bản đã duyệt); chủ kênh duyệt chung, không chấm từng câu.

Đây là **nơi duy nhất ghi thứ tự làm việc** của Vedee. Chi tiết từng việc của Q, H, C nằm ở
[host-mode.md](host-mode.md); chi tiết phần hình động (P, G) nằm ở [animation.md](animation.md); chuẩn hoá hợp đồng của tác nhân (làn X) nằm ở
[contracts-plan.md](../archive/contracts-plan.md); mục tiêu và chỉ số
nằm ở [vision.md](vision.md) và [metrics.md](metrics.md). Khi một giai đoạn bắt đầu hoặc xong, cập nhật bảng trạng
thái dưới đây trong cùng pull request. Bảng này chỉ giữ việc còn mở; việc đã xong và lịch sử nằm trong git và các
pull request.

## Các hạng mục đã dừng (23/12/2026)

Chủ kênh dừng H1, G, D và H2–H3 ([ADR 0028](../adr/0028-stop-open-roadmap.md)). Những việc còn mở nhắc tới ở dưới
(đợt, gói, "Để sau") thuộc các hạng mục này cũng dừng theo. Yêu cầu còn hiệu lực: kiểm tra chạy xanh trước khi gộp vào `main` (không còn CI, [ADR 0029](../adr/0029-no-ci.md));
không tag cho tới khi sản xuất (ADR 0013, 30/11/2026); studio ghim commit của `main`.

## Cách làm việc

Từ 30/11/2026 (chủ kênh; [ADR 0013](../adr/0013-vedee-lean.md), thay làn theo file của ADR 0007 và quy tắc 29/11):

- **Một nhánh, một pull request** cho mỗi việc, đi hàng gộp một lần. Không có vai cố định (điều phối, lead, rà) và không có file gói; từ 04/12/2026 theo [ADR 0016](../adr/0016-drop-agent-protocol.md). PR "cần chủ kênh" vẫn chờ chủ kênh.
- **Không nâng phiên bản theo từng thay đổi.** `core/production.json` `"enforceVersioning": false`: đổi renderer không
  cần nâng `core/VERSION` hay `vedee stamp`, core mới không làm video đã render thành cũ. Lead nâng `core/VERSION` một
  lần ở cuối đợt. Vẫn giữ `npm run test:render` (khung là hàm thuần của số khung).
- **Không tag cho tới khi sản xuất.** Studio ghim một commit của `main` và dời khi cần.
- **Cổng giai đoạn** là điều kiện để bắt đầu giai đoạn sau, khác với hai cổng duyệt của chủ kênh (góc kể, video).

## Đợt

| Đợt | Nhánh | Việc | Trạng thái |
|---|---|---|---|
| lean-1 | `lean-1` | A: gom `no-studio-data` (mẫu thử giả, test chặn dữ liệu studio), `g1-schedule-clean` (G1: lịch khung thuần; `.srt` và mốc dùng chung), `map-backdrop` (#154 điểm 1: cảnh `map` dọn nền chương trên đất và đảo, có ca `test:render` và đột biến); B: cờ `core/production.json`; C: ADR 0013, bỏ mã chết, viết lại quy trình; D: #152 "Vitamin B12" | Xong (#162, `main` 604cea0) |
| cli-split | `claude/project-thread-iz81f7` | Tách `core/cli/vedee.mjs` (1.864 dòng) thành `vedee.mjs` (chạy lệnh), `shared.mjs` (kiểm tra, chạy một pha, khoá dự án) và năm file lệnh trong `commands/`; bảng pha (`PHASES`, `PARALLEL`, `GATE_AFTER`, `PHASE_OF_GATE`, `RUNS_PHASES`, `SCHEMA_OF`) gom ở `context.mjs`; `PHASE_INFO.script` do biên tập trưởng nghiệm thu | Xong (09/12/2026) |
| lean-2 | `lean-2` | 1: chín đề xuất ADR 0013 chủ kênh duyệt (nhãn anh em một cỡ thành bảo đảm của renderer; `caption-split` giữ; sổ, hợp đồng, vai gọn lại; `origin` của luật trung tính); 2: năm điểm rà #162 (`videoSrt`, một định nghĩa "con số", bật lại phiên bản); 3: G2, G3 (`tableau` vào core); 4: #154 điểm 2 (tên ghim gần nhau, đường nối không cắt tên khác); 5: thư viện chuyển động D | Xong (#168) |
| map-labels | gói cũ `map-labels` (đã bỏ, ADR 0016) | #154 điểm 2: đường nối tên–ghim trên bản đồ không chạy qua tên khác, tên không chồng nhau khi bản đồ chật; cần cho P2 | Bỏ (chủ kênh, 04/12/2026): không làm, nhánh `map-labels-review` đã xoá |
| lean-3 | gói cũ `lean-3` (đã bỏ, ADR 0016) | #170: nhãn `tableau` một cỡ (đo ở khung có nhãn); G4: tiếng động theo bước, cảnh `tableau` trong mẫu thử e2e, lời dặn đạo diễn; G5: `vedee check` kiểm thời gian các bước khi có giọng | Xong (#171, `main` 0e1ea6f) |
| lean-4 | gói cũ `lean-4` (đã bỏ, ADR 0016) | #173: storyboard tự chọn `tableau`, không bước tableau trống, ghi chú của chủ kênh tới storyboard (N4), năm lỗi hình; #172 dải khung theo bước; phần còn lại của #152, #169; README cài theo commit | Xong (#176, `main` a6f42fd); bỏ đuôi `cue-gap` (#177), lỗi nhẹ của vòng rà (#178) |
| video-standard | `claude/project-thread-l36c1x` | Đợt 0 và 1: [reference/video-standard.md](../reference/video-standard.md) (năm lớp theo 12 pha, kiểm kê máy kiểm); đợt 2 (đo hệ số trên video thật), 2b (máy kiểm còn thiếu, "cần chủ kênh"), 3 (hồ sơ Viral, chờ quyết định về L-008), 4 (clip AI, chờ chọn công cụ), 5 (video thí điểm) | Đợt 0, 1 xong (#188), đợt 2 xong (hệ số đo trên 7 video), 2b xong (#190); đợt 3a xong (#191, ADR 0017); đợt 4 viết ADR 0018; đa dạng cách kể: công thức biên tập, check `scene-share`, hồ sơ theo từng video (ADR 0020, nhánh `claude/project-thread-4bw3n3`); hệ số ở mức trung bình, chỉnh khi sản xuất (chủ kênh, 08/12/2026) |
| visual-upgrade | `claude/project-thread-fu91xc` | Nâng cấp hình ảnh theo kế hoạch 10/12/2026: nhóm A (công thức ưu tiên cảnh có hình, #200), B1 (hoạ sĩ vẽ theo lớp, #201), C (`motion.finish`, kiểu `misprint`, [ADR 0022](../adr/0022-print-finish.md), #202), D1 (`titleFont` của dự án, [ADR 0023](../adr/0023-project-title-font.md)); G (`data-move`, [ADR 0024](../adr/0024-moving-parts.md); `sway`, `pulse`, [ADR 0025](../adr/0025-sway-and-pulse.md); `data-flip`, [ADR 0026](../adr/0026-flip-frames.md)); công thức `untangle` và kiểm tra `repeated-line` ([ADR 0027](../adr/0027-untangle-recipe.md)); E1 (mở đầu chuyển động: camera lắng vào trong 1,2 giây đầu, `openingScale`); F xong (nhạc đã tự hạ khi có giọng; kênh mẫu thêm 4 tiếng động CC0 `click`, `tap`, `switch`, `latch`) | C xong (#202), D1 xong (#203), G xong (#204–#206), `untangle` xong (#207), F xong; E1 xong; E2 (chấm mở đầu bằng video bún bò Huế) còn lại |
| hook-first | `claude/project-thread-0vtqgk` | Mục 5, 6, 7 của danh sách 09/12/2026: `hook-first-frame` (L-006, khung 1,5 giây đầu có chữ hook đủ và hình), renderer không vẽ thẻ, biển, chip trống và thẻ stamp hiện cùng chữ, thanh câu hỏi luôn một dòng, âm lượng về -14 LUFS ([ADR 0021](../adr/0021-no-empty-hook-or-card.md)). Mục 8 (rút cổng duyệt, ADR 0019, #194), 10 (tách `vedee.mjs`, #197) và 9 (đa dạng, ADR 0020, #195) ở các nhánh khác, đều đã gộp | Xong (#196, `main` f214feb) |
| project-worlds | `claude/project-thread-55hurh` | Thế giới 3D riêng của từng video (`defineWorld`), `vedee render --draft` ([ADR 0030](../adr/0030-project-worlds.md), [ADR 0032](../adr/0032-own-form-by-default.md)); khoảng lặng sau lời `hold` ([ADR 0031](../adr/0031-held-silence.md)) | Đã bỏ phần 3D (28/12/2026, [ADR 0034](../adr/0034-one-drawn-flow.md)); giữ `--draft` và `hold` |
| film-light | `claude/project-thread-oic9t3` | Ánh sáng và chiều sâu điện ảnh (`motion.light`, [ADR 0033](../adr/0033-film-light.md)) | Gộp (#227) rồi gỡ (28/12/2026, ADR 0034); giữ một nguồn sáng cho hình vẽ |
| one-drawn-flow | `claude/project-thread-4xjwma` | Gom về một luồng hình vẽ: gỡ `defineWorld`, `form`, three.js và bộ dựng chia đoạn; cảnh không mở ra trên khung trống (`waitFrames`); mỗi chương mở bằng một hình vẽ, bớt thẻ chữ ([ADR 0034](../adr/0034-one-drawn-flow.md)) | Xong (#228); phần mở chương ở pull request riêng |
| open-stage | `claude/project-thread-28eurm` | Cảnh `open-stage`: storyboard tự đặt vật, đường đi, nhịp, máy quay, trước bối cảnh phủ kín khung; check `open-stage` ([ADR 0035](../adr/0035-open-stage.md)) | Chủ kênh chọn hướng (28/12/2026); quy ước bối cảnh thay bởi ADR 0036 |
| picture-language | `claude/project-thread-efew2o` | Năm quy ước hình ảnh; video mới dùng 5 loại cảnh, 2 chuyển cảnh, không hiệu ứng ([ADR 0036](../adr/0036-animation-picture-language.md)) | Chờ gộp; xem lại sau ba video agent tự viết |
| voice-gate | `claude/project-thread-k1eqyb` | Cổng giọng đọc ngay sau định hướng, trước dựng cảnh; từ điển cách đọc của kênh (`vedee voice --say`); check `unreadable-word` ([ADR 0037](../adr/0037-voice-gate.md)) | Chờ chủ kênh gộp |

Việc còn mở từ các làn cũ, chưa giao vào đợt nào (phần thuộc H1, H2–H3 đã dừng 23/12/2026): N3 sổ nộp việc (schema `submission`); K-c `vedee metrics` trước mỗi
lần đạo diễn xem (nhánh `claude/review-metrics`); H1 trên máy thật; H2–H3 provider ảnh (PR 7, PR 8); P2 nước mắm tới
cổng video (studio); #152 còn: số `drift` vào `tolerance` của L-008 (chờ chủ kênh, đề xuất ở [l008-drift.md](l008-drift.md)), danh từ đếm không phải đơn vị ("ba
chén"), đổi tên `hedges.mjs`, hộp `lineup` 4 có tính chuyển động lúc vào không; #169 và #175 xong (dọn nợ nhỏ 18/12/2026: đường nối tên–ghim không cắt nhau; lề phải 100 px cho nhãn, `LABEL_MARGIN`); cảnh cuối đứng yên sau lời (#177); đường nối callout khi không có chỗ sạch (#178). K-b `stamp` không cần nữa trong lúc tắt quản lý phiên bản. N4 (storyboard áp ghi chú
đã lưu, cả của chủ kênh: `vedee storyboard <dự án> --note`) làm trong lean-4.

Kế hoạch hợp đồng ([contracts-plan.md](../archive/contracts-plan.md)) thêm vào chuỗi việc của các làn khác: P · L1 (luật L-016, chủ kênh gộp), B5p (P2,
trước 12/12) → B0 (P3, sau bài kiểm tra Q); K · K1 → K3; M · M3 → M1. Phần W3 (H1a, P5–P11, K4, K5, H1b, M2) làm ở H2, trước G3.

Tăng tốc, làm ngay, trước W1 (chủ kênh, 28/11/2026; chi tiết ở [handoff.md](../archive/handoff.md) mục 3a):
Merge Queue và bỏ qua job nặng cho PR tài liệu (làn R, chủ kênh gộp; xong 28/11: #93, #97, hàng chờ đã bật);
render tất định giữa các máy, cùng commit ra cùng mp4 (làn R, rà độc lập, trước tag mốc Q nếu kịp); CI cho vedee-studio (làn S, chủ kênh gộp).

Bắt đầu không chờ cổng Q: T0, các gói của làn P, P0, `npm run bump`, tách `vedee.mjs`, P0b, phần H1 dùng chủ nhà giả.
Phần H1 chạy trên máy thật và G1 thì chờ.

| Gói | Việc | Xong khi |
|---|---|---|
| T0 | `guard.yml` gắn nhãn "cần chủ kênh" (không tự gộp) khi diff chạm `core/laws.json`, `channels/*/laws.json`, `core/channel-defaults.json`, `CHECK_SINCE`, `.github/workflows/`, `STRUCTURAL_CHECKS`, `eslint.config.mjs`, hay xoá ca thử; test ghim tập luật nền (chỉ thêm) và luật có `check`. Chưa có T0 thì chỉ điều phối gộp | Ca phải gắn nhãn và không gắn nhãn chạy trên một PR thử |
| Nghĩa | Phụ đề không cắt sau chữ phủ định hay hư từ (`caption-split`, L-014); câu mở đầu tối đa 12 chữ và cảnh mở đầu không phải `spot`; chữ tiêu đề có trong lời của cảnh; mỗi nhãn một hình riêng (mở rộng `art-parts-named`, L-003); `spot` tối đa 25%, số trong `spot` dùng `stamp` hay `stat`, một hình tối đa 3 cảnh, hai cảnh liền nhau không cùng hình chính | Bắt lại được lỗi cũ: bánh mì c05-s2 ("được xác minh."), c02-s1, c05-s2 (nhãn), 7/15 `spot`; phở qua |
| Nhịp | `cue-gap`: ước mốc lời theo vị trí chữ, mỗi cảnh không quá 3,5 giây không có gì mới; prompt dựng cảnh cho 1–3 cảnh mỗi chương | Bắt được cà phê trứng c05-s1, hủ tiếu c06-s1 |
| Đạo diễn | Đạo diễn thấy `work/metrics.json`; lỗi nhỏ loại `storyboard` đi kèm lượt làm lại; brief nhạc chỉ nhắc nhạc cụ và nhịp bộ tổng hợp có; `label-size-even` (`layout.mjs`) | Ghi chú còn mở ở video sau ít hơn mốc 7/10/4/8 |
| O6 | Tách phần mô tả cảnh cho prompt ra khỏi `core/renderer/` (chuyển từ G1); renderer chỉ giữ `transitionFrames`, `paperShade`; làm trước P0 vì cùng `loadCatalog` | Test: sửa mô tả không đổi `rendererFingerprint` |
| Chữ trên màn | Cách chia phụ đề trong renderer không cắt sau chữ phủ định hay hư từ; nhãn anh em cùng cỡ chữ; gạch chân nằm dưới dấu nặng, vòng khoanh nằm trong khung, nét nhấn có `data-box` | Cà phê trứng c06-s2 ("Gà chay bô"), c03-s1 hết lỗi; `test:render` xanh hai hệ điều hành |

Mọi kiểm tra mới dùng `CHECK_SINCE` (video cũ chỉ cảnh báo), gắn vào luật đã có; cần luật mới thì hỏi chủ kênh (O14).
Gói Nghĩa gộp trước khi chạy lại bánh mì, để bài kiểm tra Q đo luôn các kiểm tra đó.

## Sơ đồ

```mermaid
flowchart LR
  Q["Q · Vòng chất lượng"] --> GQ{"Cổng Q"}
  GQ --> P1["P1 · Thí điểm tableau"]
  P1 --> GP1{"Cổng P1"}
  GP1 --> P2["P2 · Thí điểm thứ hai"]
  P2 --> GP2{"Cổng P2"}
  GQ --> H1["H1 · Chủ nhà"]
  H1 --> H2["H2–H3 · Provider, router"]
  H2 --> G
  GP2 --> G["G · tableau vào core"]
  H1 --> G
  GQ --> C["C · Sửa video cũ"]
  P0["P0 · Danh mục cảnh của dự án"] --> P1
  P0b["P0b · Xem chuyển động"] --> P1
  G --> D["D · Chiều sâu"]
```

## Các giai đoạn

Mục tiêu đánh số theo [vision.md](vision.md).

| Mã | Giai đoạn | Mục tiêu | Cần trước | Cổng: xong khi | Cỡ | Trạng thái |
|---|---|---|---|---|---|---|
| Q | Vòng chất lượng | 1, 2 | — | Bánh mì render trên tag mốc Q, đạo diễn nhận trong tối đa 2 lượt, 0 lỗi chặn, `spot` dưới 25%; `test:render` (Ubuntu, theo O17) xanh trên commit được tag; `vedee check` 4 dự án không có lỗi chặn mới | L | Xong (28/11/2026): bánh mì lượt 3 trên core 0.2.36, đạo diễn nhận ở lần xem thứ 2, 0 lỗi chặn, `spot` 13%; chủ kênh duyệt video (vedee-studio `75928ba`); tag mốc Q `v0.2.36` trên main `a690f5f` (Check xanh). 10 lỗi nhẹ còn mở chuyển sang "Để sau" của làn R |
| P0 | Danh mục cảnh của dự án (mục "Trước P1") | — | O6, gói Nghĩa | Như ở mục dưới | S | Xong (#60) |
| P0b | Xem chuyển động: `vedee frames` thêm khung dọc mỗi lần di chuyển và ảnh chồng mờ (mục "Trước P1") | 2 | Q+2, tách `vedee.mjs` | Như ở mục dưới | S | Xong: phần CLI (#74), lời dặn đạo diễn (#77); nghiệm thu trên lần đạo diễn xem cơm tấm |
| P1 | Thí điểm `tableau` trong một dự án | — | Cổng Q, P0, P0b | Các điều kiện ở [animation.md](animation.md#cổng-thí-điểm) | M | Xong (29/11): cơm tấm có `tableau`, chủ kênh duyệt video (studio#56) |
| P2 | Thí điểm thứ hai, `tableau` ở catalog kênh | — | Cổng P1 | Agent tự viết `tableau` đạt kiểm tra từ 80% số lần; luật dừng không kích hoạt | M | Xong (23/12): chủ kênh duyệt cổng P2; 8/10 lượt đầu qua `check tableau` trên cùng một phiếu; so sánh mù trên bản dựng thử của `2026-11-nuoc-mam`, không chấm từng câu (bản đã duyệt 18/12, studio#81, không có cảnh `tableau`) |
| H1 | Chủ nhà: phiếu, `vedee answer`, khoá dự án | 4 | Tách `vedee.mjs`; phần máy thật chờ cổng Q | Một video chạy trọn qua provider `host` (CI và máy thật) | L | Đã dừng (23/12/2026). Lúc dừng: Đang làm: lõi (#46), móc `llm.mjs` (#71), CLI (#76: `vedee answer`, khoá dự án quanh mọi lệnh, `next --json` có `asks`; e2e trên CI chạy trọn đường host), hướng dẫn (#79) xong; máy thật còn chờ |
| H2–H3 | Sổ năng lực, bộ phân việc (router, D11, ngân sách), provider chữ và ảnh | 4 | H1 | `doctor --json` trên máy chủ kênh đúng provider và năng lực đã xác minh; một video có hình raster qua provider ảnh; người duyệt khác người làm khi có từ hai provider | L | Đã dừng (23/12/2026). Lúc dừng: Đang làm (làn M), trước G: sổ provider (#63), router (#67), `doctor --probe` (#68, core 0.2.34), tài liệu và ADR 0008 (#70) xong; adapter chữ openai, google (#72), `ask()` qua router (#73, core 0.2.35) xong; provider ảnh (PR 7) và tên trong code (PR 8) hoãn theo chủ kênh (28/11) |
| G | Đưa `tableau` vào core (G1–G5; phần O6 của G1 đã chuyển lên làn R) | — | Cổng P2, H1 | Các bước G1–G5 gộp, một tag mốc, 4 video cũ `vedee lock` không phát sinh lỗi mới | L | Đã dừng (23/12/2026). Lúc dừng: Chờ H1 (cổng P2 đã đạt 23/12), trừ G1: lịch khung thuần `core/renderer/schedule.mjs` (đợt lean-1); hiệu ứng D làm sau đợt tinh gọn (30/11) |
| D | Chiều sâu và hoạt hình: 5 kỹ thuật ở [animation.md](animation.md#sau-g-chiều-sâu-và-hoạt-hình) | — | G | `test:render` có ca mới cho từng kỹ thuật, không tách lớp vẽ trên Ubuntu và Windows; đạo diễn nhận trong tối đa 2 lượt; chủ kênh chọn video có D trong so sánh mù ([animation.md](animation.md#cổng-thí-điểm)) | L | Đã dừng (23/12/2026). Lúc dừng: Thư viện preset đã vào renderer (lean-2, thư viện chuyển động); chờ G để dùng trong cảnh |
| C | Video cũ: `vedee check` và `vedee lock` ở tag mốc Q | 1, 2 | Tag mốc Q | Chủ kênh quyết cả 4 video một lần; chỉ sửa nội dung video nào chủ kênh muốn | S | Xong (29/11): cà phê trứng chủ kênh duyệt, studio trên v0.2.43 |

P1, P2, G và D phục vụ chặng "hình biết kể" của [vision.md](vision.md), không phục vụ một chỉ số người xem. Cỡ là ước
lượng tương đối (S nhỏ, M vừa, L lớn), chưa phải lịch.

### Q · việc còn lại

| # | Việc | Xong khi |
|---|---|---|
| Q+4 | Ca `FullVideo` dựng cả `VedeeVideo` (chuyển cảnh, máy quay, hai cảnh chồng nhau), so ở cỡ thật; `test:render` chỉ chạy trên Ubuntu (O17) | CI xanh với ca mới (#39) |

Sau đó là bài kiểm tra của Q ([host-mode.md](host-mode.md) mục 5). Tự gộp khi CI xanh; chỉ hỏi chủ kênh khi cần
luật mới ngoài L-015, khi một kiểm tra chặn video đang làm, hoặc khi studio phải lock thêm (O14).

### Trước P1

S1–S3, P0 và P0b xong; kết quả ở [animation.md](animation.md#chạy-thử). Mục này giữ lại điều kiện nghiệm thu:

| # | Việc | Xong khi |
|---|---|---|
| P0b | Xem chuyển động: `frames()` cắt 4 khung đều nhau dọc mỗi lần di chuyển trong `work/layout.json` và ghép một ảnh chồng mờ; lời dặn của đạo diễn nói cách đọc. Đặt trước P1 chứ không ở D, vì cổng P1 đã cần đạo diễn duyệt từng bước; chỉ sửa CLI, không đổi hình | Đạo diễn thấy đường đi của mọi lần di chuyển ở một video cũ (hủ tiếu có 6) |
| P0 | Danh mục cảnh của dự án: `loadCatalog` đọc thêm `projects/<id>/catalog.json`, chỉ nhận tên core và kênh chưa dùng | `vedee check` kiểm `props` và số đếm của một cảnh dự án; pha storyboard ở chế độ chặt nhận cảnh đó; có ca phải qua và phải hỏng |

## Để sau, và khi nào làm

| Hạng mục | Làm khi |
|---|---|
| ADR hoạt hình có nhân vật (cử động, nhép miệng, cốt truyện): mở rộng Vedee hay làm pipeline riêng, có nới L-011 cho kênh đó không | Sau G (chủ kênh, 28/11/2026) |
| Git LFS | Kho vedee-studio vượt khoảng 500 MB, hoặc có file vượt 50 MB. Khi đó chỉ áp cho file mới ([ADR 0005](../adr/0005-defer-render-infra.md)) |
| Máy chủ render | Tổng thời gian render vượt khoảng 2 giờ mỗi tuần. Trước đó phải chứng minh Linux và Windows render ra giống nhau |
| H5 (đo và chọn mặc định) | Đã bỏ. H4, hướng dẫn chủ nhà, xong ở #79 |
| Container chạy `plan tick` theo lịch | Sau H1 (khoá dự án) và H3 (ngân sách). Trước đó dùng Task Scheduler của Windows |
| Tách `phases.mjs` thành module (`vedee.mjs` đã tách ở #65 và tách tiếp thành `commands/` ngày 09/12/2026) | Khi không còn luồng nào khác đang sửa file này |
| `vedee stamp` giữ `picture` khi chỉ thêm export (hoặc tách fingerprint): #69 dời `picture` dù không đổi pixel | Đợt hạ tầng trước v0.2.44 (K-b); làn K, R |
| Lỗi nhẹ bài thử Q lượt 3 (ô câu hỏi đầu chương phóng từ nhỏ lên, L-011; nền chương còn thấy mờ sau tiêu đề) và bốn ghi chú không chặn của #80 (khoảng sáng sau tiêu đề lệch nền khi máy quay chạy, `id="bg-tile"` trùng, chi phí vẽ thêm nền, khoảng sáng che hình sau tiêu đề) | Sau lượt 3 bài thử Q; làn R |
| `vedee metrics` trước mỗi lần đạo diễn xem, vân tay đầu vào trong `metrics.json` (nhánh `claude/review-metrics`) | Đợt hạ tầng trước v0.2.44 (K-c); làn K |
| Provider ảnh (PR 7), tên trong code (PR 8) | M2 + P10 trong W3 (P10 xong); làn M |

Những việc quyết định không làm được ghi ở [vision.md](vision.md#không-làm). Các kỹ thuật hình động đã bỏ ghi ở
[animation.md](animation.md#danh-mục-kỹ-thuật).

## Quyết định của chủ kênh còn hiệu lực

Các quyết định đã chốt mà việc còn mở dựa vào. Câu hỏi đã trả lời xong việc thì xoá khỏi đây.

| # | Quyết định (28/11/2026) | Dùng ở |
|---|---|---|
| O4 | Không mang vật qua ranh giới chương; `carry` bỏ hẳn | P1, G |
| O5 | Vai màu "kỳ trước" và "tiền" khai báo trong `5-direction.json` của dự án thí điểm; vào `channel-defaults` ở G nếu đạt | P1, G |
| O6 | Tách phần mô tả cảnh cho prompt ra khỏi `core/renderer/`, ở bước G1 | G |
| O7 | Kiểm tra mới chỉ cảnh báo trên dự án tạo trước kiểm tra đó (`CHECK_SINCE`); dự án mới bị chặn | Q, G |
| O8 | Chọn mặc định theo chất lượng; người duyệt là mô hình khác người làm khi có từ hai provider (D11); giữ D14 | H |
| O13 | Giữ chặt luật rào đón của Q6; chỉ nới khi chặn nhầm một kịch bản thật từ 2 lần | Q |
| O14 | Thứ tự còn lại của Q và khi nào hỏi chủ kênh (mục Q ở trên) | Q |
| — | Đà theo (`follow-through`) vượt tối đa 3% quãng đường, một lần, không lặp: không tính là nảy, cho phép từ giai đoạn D. Thí điểm P1 vẫn không nảy, không đà theo. L-011 không đổi | D |
| — | Guard: một PR chỉ thêm key vào `CHECK_SINCE` không bị gắn nhãn; sửa hay xoá key thì có (a-A) | Mọi làn |
| — | Kiểm tra chất lượng không gắn luật: câu và cảnh mở đầu, chữ tiêu đề có trong lời, `spot` tối đa 25% (b-A). `caption-split` thuộc L-014, `art-reuse` thuộc L-003, `spot-numbers` thuộc L-010 | P |
| — | Tăng tốc trước W1: Merge Queue, render tất định, CI cho studio; điều phối gom quyết định vào một menu, tóm tắt ở mốc; điều phối chạy Opus 5.5 effort cao, thợ chạy Sonnet effort trung bình | Mọi làn |
| — | #41 (tăng tốc CI) không thêm `cancel-in-progress` riêng cho PR; chủ kênh tự gộp | R |
| — | Đề tài P1 do Chiến lược đề xuất từ `plan/calendar.json`; chủ kênh chọn ở cổng góc kể | P1 |
| O17 | Video phát hành chỉ dựng trên Linux (Ubuntu, hoặc WSL2 trên cùng máy Windows); Windows là máy phụ để viết, xem thử, `vedee check`, `vedee lint`. CI giữ `check` trên Windows, bỏ `test:render` trên Windows: Chrome trên Windows vẽ cùng một khung khác nhau giữa hai lần dựng | Q, P1, D |
| — | Làn theo quyền sở hữu file thay "tối đa hai luồng code"; O6 chuyển từ G1 lên làn R; T0, lượt gộp, phản biện độc lập vào `CLAUDE.md` | Mọi làn |
| — | Cắt: video đối chứng bún chả (đối chứng là các chương không có `tableau` của cơm tấm), `tableau-morph`, tiêu chí "ít nhất 3 kỹ thuật" của D, H5; H3–H4 sau G; C chỉ còn `check` và `lock` | P1, D, H, C |
| — | Gỡ Muse khỏi hạ tầng ảnh: ảnh raster đi qua provider (OpenAI, Google, Antigravity); H2, H3 lên ngay sau H1, trước G; mở làn M (chủ kênh, 28/11/2026) | H, M |
| — | Vật trong `tableau` do Hoạ sĩ SVG của pipeline vẽ (qua `checkSvg`); phông cảnh và hình raster chính đi qua provider ảnh. Ghi vào `5-direction.json` của dự án P1 | P1 |
| — | Bỏ giai đoạn đăng và đo (0b) cùng hai mục tiêu đăng video và giữ chân người xem | — |
| — | Render tất định (cùng commit ra cùng mp4 ở mọi số luồng, thời gian render khoảng +55%): làn R chuẩn bị trên nhánh `claude/r-deterministic-render`, có rà độc lập, gộp cùng các sửa renderer khác vào tag sau để `picture` chỉ dời một lần (chủ kênh, 28/11/2026) | R |
| — | P1 cơm tấm làm ngay, nhánh video ghim commit của `main` (có P2) thay vì đợi tag; P0b nghiệm thu trên lần đạo diễn xem cơm tấm P1 vì mp4 hủ tiếu không có trên cloud (chủ kênh, 28/11/2026) | P1, P0b |
| — | Luật có `applies: script` vào prompt của `script` và `review-script` (#95); CI cho vedee-studio (studio#52); video đã duyệt cất bằng workflow `video-release` của studio (chủ kênh, 28/11/2026) | P, S |
| — | W1 và W2 của kế hoạch hợp đồng xong 28/11 (K1, P2, X2, X5; P3, K3, M3, X4, M1); W3 bắt đầu ngay thay vì sau 19/12, đúng thứ tự của [contracts-plan.md](../archive/contracts-plan.md) mục 6 (H1a → P5 → X6 → P6 …; song song H1b, M2, P10, K4, P11). Provider ảnh (PR 7) là M2 + P10 trong đó (chủ kênh, 28/11/2026) | H, P, K, M, X |
| — | Phiên điều phối cũ dừng; chỉ phiên điều phối hiện tại giao việc và gộp vào vedee. Quy tắc thực thi ở [coordinator-playbook.md](../archive/coordinator-playbook.md) (chủ kênh, 28/11/2026) | Mọi làn |
| — | 29/11/2026: chưa sản xuất dự án mới sau nước mắm; ưu tiên chuẩn hoá hạ tầng. G vẫn chờ cổng P2. Hiệu ứng D (follow-through + depth-tint, ambient, cast-shadow, parallax, rồi thêm theo ưu tiên kỹ thuật) làm trước thành clip demo trên nhánh thử, vào core sau G. Thử nghiệm continuous motion (`spike/continuous-motion`) chủ kênh xem và đóng: "khá ổn". Đợt hạ tầng (N3, N4, K-a `dirHash` (xong), K-b `stamp`, K-c `metrics`, rà tài liệu) rồi tag v0.2.44 và studio lock một lần | P, K, R, S |
| — | Quy tắc thường trực (28/11, nhắc 29/11): phiên tự cài thư viện thiếu, không cần báo chủ kênh; phiên treo thì điều phối mở phiên mới cùng làn | Mọi làn |
| — | 30/11/2026, Vedee tinh gọn (ADR 0013): một lead một đợt, một PR, một vòng rà; tạm tắt quản lý phiên bản (`core/production.json`), nâng `core/VERSION` một lần mỗi đợt; không tag tới khi sản xuất, studio ghim commit `main`; tinh gọn trước, hiệu ứng D sau; dựng lại video cũ có thể khác đi | Mọi việc |
| — | 29/11/2026, quy tắc điều phối mới (thay Làn theo tệp; nay thay bởi ADR 0013): chia việc theo việc, tối đa 3 phiên thợ + 1 người rà, xong đóng ngay; rà độc lập chỉ khi chạm bản đồ, luật, `CHECK_SINCE`, lock/stamp, schema hợp đồng, prompt vai (tối đa 2 vòng); ưu tiên bảo đảm cấu trúc trong renderer, kiểm tra máy mới chạy thử trên video studio trước khi duyệt; lỗi chặn video thì studio ghim commit; tag đổi hình khoảng 1 lần/tuần; mỗi video ghi thời gian từng pha và số vòng đạo diễn trả, tính năng không dùng 2 video liên tiếp thì đề xuất đóng băng; đóng băng hợp đồng/sổ asks-orders-kinds, router, ngân sách (đủ cho H1), không thêm lệnh CLI mới. Thứ tự: P2 nước mắm → G → D (8 hiệu ứng thành thư viện chuyển động) → đo 2–3 video → ADR "Vedee tinh gọn" → nhân vật (ADR riêng) | Mọi việc |
| — | 29/11/2026, cảnh `map` biết đất: nhãn không đè đảo hay ghim, icon luôn đứng trên biển (dời ra chỗ biển trống gần nhất, có đường nối khi dời xa), nhãn ven biển ra biển (core 0.2.48, nước mắm c07-s1/outro-s3 bị đạo diễn trả hai vòng) | P2 |
| — | 29/11/2026, hình nước đủ đảo xa (Bạch Long Vĩ, Cô Tô, Cồn Cỏ, Lý Sơn, Phú Quý, Thổ Chu, Hòn Khoai), Hoàng Sa và Trường Sa theo thực thể (Natural Earth), chữ "Biển Đông" cố định, lớp cấm che quần đảo, test ghim chủ quyền; ADR 0012; cần rà độc lập (chủ kênh duyệt 29/11) | P2 |
