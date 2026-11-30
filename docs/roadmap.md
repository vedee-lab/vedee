# Lộ trình

> **Số hiệu luật trong tài liệu này là số cũ** (trước 29/11/2026, khi 16 luật gộp thành chín luật L-001…L-009). Bảng cũ → mới: [`docs/laws-v2.md`](laws-v2.md). Giữ nguyên để đọc lịch sử.

Trạng thái: đã duyệt (28/11/2026, chủ kênh), gồm kế hoạch chung của hội đồng 6 chuyên gia cùng ngày; cập nhật theo
`main` ngày 29/11/2026. Giai đoạn 0, N, Q, P0, P1, P0b và C xong (Q: tag v0.2.36; hợp đồng W1–W3: tag v0.2.43).
Đang làm: P2 (nước mắm), H1 máy thật, H2–H3, đợt hạ tầng trước tag v0.2.44.

Đây là **nơi duy nhất ghi thứ tự làm việc** của Vedee. Chi tiết từng việc của Q, H, C nằm ở
[host-mode.md](host-mode.md); chi tiết phần hình động (P, G) nằm ở [animation.md](animation.md); chuẩn hoá hợp đồng của tác nhân (làn X) nằm ở
[contracts-plan.md](contracts-plan.md); mục tiêu và chỉ số
nằm ở [vision.md](vision.md) và [metrics.md](metrics.md). Khi một giai đoạn bắt đầu hoặc xong, cập nhật bảng trạng
thái dưới đây trong cùng pull request. Bảng này chỉ giữ việc còn mở; việc đã xong và lịch sử nằm trong git và các
pull request.

## Mục tiêu đến 19/12/2026

Cổng Q và cổng P1 đã đạt (cơm tấm có `tableau`, chủ kênh duyệt video 29/11). Còn lại: P2 (nước mắm) tới cổng video
và đạt cổng P2 để mở G; H1 chạy trọn một video qua provider `host` trên máy thật (trên CI đã chạy). Đợt hạ tầng xong
thì tag v0.2.44 và studio lock một lần; 0 lần trùng `core/VERSION`, mọi commit trên `main` có Check xanh.

## Quy tắc vận hành

- **Làn theo quyền sở hữu file** (thay quy tắc "tối đa hai luồng code", chủ kênh 28/11/2026): một phiên điều phối,
  các làn code, làn studio, và thêm làn cho việc rẻ làm được ngay (chủ kênh, 28/11/2026); mỗi làn một pull request
  mở một lúc, trừ làn tài liệu. Phiên thợ mới chạy Sonnet 5.5, mức medium (chủ kênh, 28/11/2026). Chỉ làn R sửa
  `core/renderer/` và dời `picture`. Trước khi tách `phases.mjs`, chỉ làn P sửa nó; trước khi tách `vedee.mjs`, chỉ
  làn K sửa nó.
- **Điều phối** không viết code sản phẩm: giữ hàng đợi gộp (một issue ghim trên GitHub), trao lượt gộp, xem các phiên
  thợ mỗi giờ, chạy workflow Release ở mốc.
- **Lượt gộp** (`CLAUDE.md`, mục Shipping): mỗi lúc một pull request; thợ rebase lên `main`, nâng `core/VERSION` nếu
  cần, ghi dòng trạng thái của mình vào bảng dưới đây, chờ Check xanh trên đúng commit đó rồi gộp.
- **Mỗi luồng một worktree, một nhánh, nhiều pull request nhỏ.**
- **Gắn tag ở mốc**, gom các lần đổi `picture` để mỗi video cũ chỉ phải `vedee lock` một lần mỗi mốc.
- **Cổng giai đoạn** là điều kiện để bắt đầu giai đoạn sau, khác với ba cổng duyệt video của chủ kênh.

## Làn

| Làn | Sở hữu | Chuỗi việc |
|---|---|---|
| R · Renderer | `core/renderer/`, `.github/workflows/check.yml`, `core/pipeline/captions.mjs`, `core/pipeline/catalog.mjs` | #39 Q+4 (xong) → O6 (#52, xong) → gói Chữ trên màn (#61, xong) → export cho `kit.ts` và hai lỗi chặn của bài thử Q (#69, xong) → nền chương không đè chữ (#80, xong, core 0.2.36) → tag mốc Q (v0.2.36, xong) → G1 |
| P · Pipeline | `core/pipeline/phases.mjs`, `layout.mjs`, `.github/workflows/guard.yml` | T0 (#44, chủ kênh gộp) → gói Nghĩa (xong, #47) → ghi tên kiểm tra vào `laws.json` (chủ kênh gộp) → gói Nhịp → `data-box="mark"` trong kiểm tra bố cục → P0 (sau O6) → gói Đạo diễn (xong, #77) → B5p (#92, xong) → luật kịch bản vào prompt (#95, xong) → core/roles.json (#118, xong) → P-SCOPED-REDO, P10, `vedee resolve` (storyboard, direction; #134), `vedee art` dựng lại art-sheet (#135) (xong) → nợ: N3 sổ nộp việc (schema `submission`), N4 storyboard tự áp ghi chú đạo diễn đã lưu, ghi đè sửa tay |
| K · CLI | `core/cli/`, file mới | `npm run bump` (xong, #45) → tách `vedee.mjs` (xong, #65) → P0b (phần CLI xong, #74) → phần CLI của H1 (xong, #76) → K5 (xong) → vân tay mã kênh theo phần dùng (#133, ADR 0011, xong) → K-a `dirHash` (xong, 3cefa38) → K-b `stamp` (xong: `vedee stamp --keep-picture`, `npm run bump -- --keep-picture` #159); còn: K-c `vedee metrics` trước mỗi lần đạo diễn xem (nhánh `claude/review-metrics`) |
| H · Chủ nhà | `core/pipeline/host/`, móc trong `core/pipeline/llm.mjs` | lõi H1: phiếu lần hỏi, phát lại, khoá dự án, chủ nhà giả (xong, #46) → móc vào `llm.mjs` (xong, #71) → hướng dẫn chủ nhà (xong, #79) |
| M · Provider | `core/pipeline/providers/`, `imagegen.mjs`, `raster.mjs`, `satellites.mjs`, `core/schemas/tools.schema.json`, `image-request.schema.json` | H2 sổ năng lực và H3 bộ phân việc: registry, probe, router (D11), provider chữ và ảnh; gỡ Muse khỏi hạ tầng ảnh |
| N · Tài liệu | `README.md`, `glossary.md`, `blueprint.md`, `docs/` trừ bảng này | hướng dẫn dựng trên WSL2, thuật ngữ, ADR 0007, rà `kit.ts`, hợp đồng `data-box` |
| C · Video cũ | vedee-studio `plan/old-videos.md` | xong (29/11): cà phê trứng duyệt, Release `video/2026-11-ca-phe-trung`; studio trên v0.2.43 |
| S · Studio | vedee-studio | P1 cơm tấm xong (chủ kênh duyệt video 29/11, studio#56, Release `video/2026-11-com-tam`) → P2 nước mắm (`2026-11-nuoc-mam`, góc a1, kịch bản duyệt 29/11) làm tới cổng video |
| X · Hợp đồng | File mới: `core/tests/contracts.test.mjs`, `fingerprints.test.mjs`, `prompts.golden.test.mjs`, `core/tests/golden/`, `docs/contracts.md`; sau H1 thêm `core/schemas/` trừ `tools.schema.json` và `image-request.schema.json` | Phiên Claude thợ, điều phối giao theo brief: W1–W3 xong, T1 = tag v0.2.43 (chi tiết, cửa sổ và điểm dừng 05/12, 12/12 ở [contracts-plan.md](contracts-plan.md), chủ kênh duyệt 28/11/2026) |

Kế hoạch hợp đồng ([contracts-plan.md](contracts-plan.md)) thêm vào chuỗi việc của các làn khác: P · L1 (luật L-016, chủ kênh gộp), B5p (P2,
trước 12/12) → B0 (P3, sau bài kiểm tra Q); K · K1 → K3; M · M3 → M1. Phần W3 (H1a, P5–P11, K4, K5, H1b, M2) làm ở H2, trước G3.

Tăng tốc, làm ngay, trước W1 (chủ kênh, 28/11/2026; chi tiết ở [handoff.md](handoff.md) mục 3a):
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
| P2 | Thí điểm thứ hai, `tableau` ở catalog kênh | — | Cổng P1 | Agent tự viết `tableau` đạt kiểm tra từ 80% số lần; luật dừng không kích hoạt | M | Đang làm: nước mắm (`2026-11-nuoc-mam`), góc a1, kịch bản duyệt 29/11, làm tới cổng video; `tableau` mức dự án; cổng P2 như cũ |
| H1 | Chủ nhà: phiếu, `vedee answer`, khoá dự án | 4 | Tách `vedee.mjs`; phần máy thật chờ cổng Q | Một video chạy trọn qua provider `host` (CI và máy thật) | L | Đang làm: lõi (#46), móc `llm.mjs` (#71), CLI (#76: `vedee answer`, khoá dự án quanh mọi lệnh, `next --json` có `asks`; e2e trên CI chạy trọn đường host), hướng dẫn (#79) xong; máy thật còn chờ |
| H2–H3 | Sổ năng lực, bộ phân việc (router, D11, ngân sách), provider chữ và ảnh | 4 | H1 | `doctor --json` trên máy chủ kênh đúng provider và năng lực đã xác minh; một video có hình raster qua provider ảnh; người duyệt khác người làm khi có từ hai provider | L | Đang làm (làn M), trước G: sổ provider (#63), router (#67), `doctor --probe` (#68, core 0.2.34), tài liệu và ADR 0008 (#70) xong; adapter chữ openai, google (#72), `ask()` qua router (#73, core 0.2.35) xong; provider ảnh (PR 7) và tên trong code (PR 8) hoãn theo chủ kênh (28/11) |
| G | Đưa `tableau` vào core (G1–G5; phần O6 của G1 đã chuyển lên làn R) | — | Cổng P2, H1 | Các bước G1–G5 gộp, một tag mốc, 4 video cũ `vedee lock` không phát sinh lỗi mới | L | Chờ P2; hiệu ứng D làm trước thành clip demo trên nhánh thử (xem quyết định 29/11) |
| D | Chiều sâu và hoạt hình: 5 kỹ thuật ở [animation.md](animation.md#sau-g-chiều-sâu-và-hoạt-hình) | — | G | `test:render` có ca mới cho từng kỹ thuật, không tách lớp vẽ trên Ubuntu và Windows; đạo diễn nhận trong tối đa 2 lượt; chủ kênh chọn video có D trong so sánh mù ([animation.md](animation.md#cổng-thí-điểm)) | L | Chờ G; xem quyết định 29/11 |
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
| Git LFS | Kho vedee-studio vượt khoảng 500 MB, hoặc có file vượt 50 MB. Khi đó chỉ áp cho file mới ([ADR 0005](adr/0005-defer-render-infra.md)) |
| Máy chủ render | Tổng thời gian render vượt khoảng 2 giờ mỗi tuần. Trước đó phải chứng minh Linux và Windows render ra giống nhau |
| H5 (đo và chọn mặc định) | Đã bỏ. H4, hướng dẫn chủ nhà, xong ở #79 |
| Container chạy `plan tick` theo lịch | Sau H1 (khoá dự án) và H3 (ngân sách). Trước đó dùng Task Scheduler của Windows |
| Tách `phases.mjs` thành module (`vedee.mjs` đã tách ở #65) | Khi không còn luồng nào khác đang sửa file này |
| `vedee stamp` giữ `picture` khi chỉ thêm export (hoặc tách fingerprint): #69 dời `picture` dù không đổi pixel | Xong (K-b): `vedee stamp --keep-picture`, `npm run bump -- --keep-picture` |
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
| — | W1 và W2 của kế hoạch hợp đồng xong 28/11 (K1, P2, X2, X5; P3, K3, M3, X4, M1); W3 bắt đầu ngay thay vì sau 19/12, đúng thứ tự của [contracts-plan.md](contracts-plan.md) mục 6 (H1a → P5 → X6 → P6 …; song song H1b, M2, P10, K4, P11). Provider ảnh (PR 7) là M2 + P10 trong đó (chủ kênh, 28/11/2026) | H, P, K, M, X |
| — | Phiên điều phối cũ dừng; chỉ phiên điều phối hiện tại giao việc và gộp vào vedee. Quy tắc thực thi ở [coordinator-playbook.md](coordinator-playbook.md) (chủ kênh, 28/11/2026) | Mọi làn |
| — | 29/11/2026: chưa sản xuất dự án mới sau nước mắm; ưu tiên chuẩn hoá hạ tầng. G vẫn chờ cổng P2. Hiệu ứng D (follow-through + depth-tint, ambient, cast-shadow, parallax, rồi thêm theo ưu tiên kỹ thuật) làm trước thành clip demo trên nhánh thử, vào core sau G. Thử nghiệm continuous motion (`spike/continuous-motion`) chủ kênh xem và đóng: "khá ổn". Đợt hạ tầng (N3, N4, K-a `dirHash` (xong), K-b `stamp`, K-c `metrics`, rà tài liệu) rồi tag v0.2.44 và studio lock một lần | P, K, R, S |
| — | Quy tắc thường trực (28/11, nhắc 29/11): phiên tự cài thư viện thiếu, không cần báo chủ kênh; phiên treo thì điều phối mở phiên mới cùng làn | Mọi làn |
| — | 29/11/2026, quy tắc điều phối mới (thay Làn theo tệp): chia việc theo việc, tối đa 3 phiên thợ + 1 người rà, xong đóng ngay; rà độc lập chỉ khi chạm bản đồ, luật, `CHECK_SINCE`, lock/stamp, schema hợp đồng, prompt vai (tối đa 2 vòng); ưu tiên bảo đảm cấu trúc trong renderer, kiểm tra máy mới chạy thử trên video studio trước khi duyệt; lỗi chặn video thì studio ghim commit; tag đổi hình khoảng 1 lần/tuần; mỗi video ghi thời gian từng pha và số vòng đạo diễn trả, tính năng không dùng 2 video liên tiếp thì đề xuất đóng băng; đóng băng hợp đồng/sổ asks-orders-kinds, router, ngân sách (đủ cho H1), không thêm lệnh CLI mới. Thứ tự: P2 nước mắm → G → D (8 hiệu ứng thành thư viện chuyển động) → đo 2–3 video → ADR "Vedee tinh gọn" → nhân vật (ADR riêng) | Mọi việc |
| — | 29/11/2026, cảnh `map` biết đất: nhãn không đè đảo hay ghim, icon luôn đứng trên biển (dời ra chỗ biển trống gần nhất, có đường nối khi dời xa), nhãn ven biển ra biển (core 0.2.48, nước mắm c07-s1/outro-s3 bị đạo diễn trả hai vòng) | P2 |
| — | 29/11/2026, hình nước đủ đảo xa (Bạch Long Vĩ, Cô Tô, Cồn Cỏ, Lý Sơn, Phú Quý, Thổ Chu, Hòn Khoai), Hoàng Sa và Trường Sa theo thực thể (Natural Earth), chữ "Biển Đông" cố định, lớp cấm che quần đảo, test ghim chủ quyền; ADR 0012; cần rà độc lập (chủ kênh duyệt 29/11) | P2 |
