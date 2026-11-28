# 0009. Mọi hình và tiếng của video đi qua một danh mục loại tài sản và một phiếu giao việc chung

Trạng thái: đề xuất
Ngày: 28/11/2026

Liên quan: [ADR 0008](0008-provider-registry-and-router.md) (provider registry và router). Kế hoạch triển khai: [contracts-plan.md](../contracts-plan.md).

## Bối cảnh

Vedee đặt hàng hình và tiếng cho một video theo năm đường riêng. Mỗi đường giữ quy ước của nó ở một chỗ khác nhau:
trong tên file, trong câu mô tả viết bằng văn xuôi, hay trong một chuỗi được so khớp.

| Thứ cần làm | Ai đặt | Quy ước nằm ở đâu | Máy kiểm | Ai nghiệm thu |
|---|---|---|---|---|
| Minh hoạ vector | Dựng cảnh, `newArt` với `medium: "vector"` | prompt trong `art()` (`core/pipeline/phases.mjs:1747`) | `checkSvg` | `reviewArt` |
| Minh hoạ raster | Dựng cảnh, `medium: "raster"` | `rasterPrompt()` (`phases.mjs:1692`), `image-request.schema.json` | `checkRasterImage` (`raster.mjs`) | `reviewArt` |
| Phông cảnh | Đạo diễn, `backdrops` | tiền tố tên `backdrop-` (`phases.mjs:1634`); khung 1080×1920 và dải trống y 1040–1720 chỉ được viết trong câu mô tả gửi hoạ sĩ | `checkSvg` kiểm khung; dải trống chưa máy nào kiểm ở pha art (nhánh `feat/backdrop-layout`, Q4b, đang thử ở bước bố cục) | `reviewArt` |
| Hoạ tiết nền | Đạo diễn, `background.texture` | tên cố định `background-tile` (`phases.mjs:1633`); "lặp liền mạch" chỉ là lời dặn | `checkSvg`; không kiểm mép nối | `reviewArt` |
| Hình biến dạng (`morph`) | Dựng cảnh, gián tiếp qua kiểu cảnh | chuỗi `MORPH_SILHOUETTE` chèn vào `usedIn` rồi so khớp lại (`phases.mjs:1207`, `:1860`) | `checkSilhouette` | `reviewArt` |
| Vật chứa của `tableau` (G3, sắp có) | Dựng cảnh, `cast` | quy ước tên `<tên>-back`, `<tên>-front` ([animation.md](../animation.md)) | chưa có | `reviewArt` |
| Nhạc nền, tiếng động | Đạo diễn, `music`, `sound` | prompt trong `sound()` (`phases.mjs:1925`) | `checkMusic`, khoảng số; làm lại 1 lần (art: 2 lần) | **không ai**: `PHASE_INFO.sound.acceptor` ghi `director` nhưng không có hàm nghiệm thu; tai chủ kênh ở cổng 3 là lần nghe đầu tiên |

Sáu chỗ hở theo sau:

- **A1. Quy ước ẩn.** Loại của một hình được suy ra từ tiền tố tên, từ câu văn hay từ so khớp chuỗi. Thêm một loại
  (vật chứa của `tableau`, lớp tiền cảnh `parallax` ở D) là sửa 4–5 chỗ trong `phases.mjs` (làn P), `raster.mjs`
  (làn M) và renderer (làn R), và không có test nào nói đã sửa đủ chỗ.
- **A2. Hai hình dạng phiếu.** Hoạ sĩ vector được biết cỡ hiển thị và nhãn đi kèm (`usedIn`), phiếu raster thì
  không. Phiếu raster mang `forbidden` và `laws` dưới dạng dữ liệu; phiếu vector chỉ có chúng trong văn xuôi.
- **A3. Trả lại chỉ bằng cách vẽ lại.** Hình bị đạo diễn trả lại được vẽ lại từ đầu, ghi chú nối vào prompt, nên
  phần đã đạt thường mất. `references` trong phiếu raster luôn rỗng, nên không có gì giữ cả bộ hình đồng bộ ngoài
  câu style brief. Số liệu từ `work/review-art.json` của 4 video vedee-studio: cùng một hình bị trả nhiều lần
  (`flower-whisk-stick` 3 lần, `faceless-barman`, `hand-holding-short-loaf`, `bat-pho-bo` mỗi hình 2 lần), và cả 4
  video không có hình raster nào. Vậy chỗ đau hiện nay là sửa **hình vector**, chưa phải raster.
- **A1, bằng chứng.** Bánh mì có hình `backdrop-backdrop-alley-bread-stall-saigon-1950s`: tên trong định hướng đã có
  tiền tố, code thêm một lần nữa, không kiểm tra nào bắt.
- **A4. Tiếng không có người nghiệm thu.** Trái nguyên tắc "giao → làm → máy kiểm → người giao nghiệm thu" của
  `blueprint.md`.
- **A5. Router chỉ biết "vẽ được ảnh".** `needsOf` (`providers/router.mjs`) có một năng lực `image-generation`.
  Tài liệu chủ kênh gửi ngày 28/11/2026, đối chiếu GPT Image và Gemini Nano Banana, cho thấy hai nhà cung cấp đều
  có tạo ảnh, sửa ảnh từ ảnh nguồn và nhận nhiều ảnh tham chiếu, nhưng mức hỗ trợ khác nhau theo model. Router chưa
  nối vào các pha.
- **A6. Không có đường truy vết lưu lại.** Hình nào phục vụ cảnh nào, beat nào được tính lại lúc vẽ (`artUsage`),
  không ghi vào đơn hàng. Ghi chú của đạo diễn về một cảnh không tự đi tới đúng hình.

Ràng buộc giữ nguyên: L-001/L-002 (không hoạ sĩ nào vẽ bản đồ), L-010 (chữ và số chỉ do renderer viết, nên hình
không có chữ), khung hình là hàm thuần của số khung, ảnh raster hiện như tấm thẻ trên nền giấy (không tách alpha,
[satellites.md](../satellites.md) mục 1), dấu vân tay và `project.lock.json`, người làm không tự duyệt, vệ tinh
chỉ nộp qua `vedee submit`. Giọng đọc, giấy WebGL, bản đồ và ảnh bìa (khung hình đạo diễn chọn) không bao giờ được
đặt hàng.

## Các phương án

| Phương án | Được | Mất |
|---|---|---|
| Giữ nguyên, vá từng chỗ: thêm `usedIn` vào `rasterPrompt`, thêm `reviewSound` | Nhỏ, nhanh | Mỗi loại mới của G và D lại thêm một quy ước ẩn; hai hình dạng phiếu vẫn lệch |
| Lấy nguyên schema chung kiểu GPT Image / Nano Banana (`asset_type` marketing, logo, infographic; `overlay`; 5 tỷ lệ khung; nền trong suốt) | Sẵn cho hai nhà cung cấp | Phần lớn loại không có chỗ trong video; chữ trong ảnh trái L-010; nền trong suốt trái quyết định "ảnh là thẻ"; schema đi theo nhà cung cấp chứ không theo mạch nội dung |
| **Danh mục loại tài sản trong core, một phiếu giao việc chung, bộ chuyển đổi theo nhà cung cấp** | Thêm loại là thêm một mục dữ liệu; mọi người làm (Claude, công cụ ảnh, vệ tinh, chủ nhà) nhận cùng một phiếu; có sửa ảnh và ảnh tham chiếu; có truy vết | Đổi schema `image-request` (v1 → v2, cần tag); chạm ba làn |

## Quyết định (đề xuất)

Chọn phương án thứ ba. Một tài sản đi theo đúng mạch nội dung, và mỗi bước đọc cùng một định nghĩa loại:

```
dữ kiện → beat → cảnh (storyboard) ──┐
định hướng (style, bảng màu, brief) ──┼─► phiếu tài sản ─► người làm (router chọn) ─► nộp ─► máy kiểm theo loại
luật ─────────────────────────────────┘                                                    │
                       renderer vẽ theo loại ◄─ manifest + lock ◄─ đạo diễn nghiệm thu theo loại
```

### 1. Danh mục loại tài sản

Một file dữ liệu trong core (đề xuất `core/assets/kinds.json`) là nơi duy nhất định nghĩa một loại. Mỗi loại
khai báo:

- `medium`: `vector`, `raster` hoặc `data`, và thứ tự ưu tiên khi thiếu người làm (raster lùi về vector);
- `canvas`: viewBox, hoặc tỷ lệ và cạnh ngắn tối thiểu; `zones`: dải phải để trống, vùng an toàn;
- `orderedBy`: ai đặt hàng (`storyboard.newArt`, `direction.backdrops`, `direction.background`, `tableau.cast`,
  `direction.music`, `direction.sound`);
- `needs`: năng lực router cần (`svg-generation`, `image-generate`, `image-edit`, `structured-output`);
- `checks`: tên các hàm kiểm tra máy, như mọi kiểm tra khác (`check "<name>"`);
- `review`: cách nghiệm thu và tiêu chí (`ROLE_CRITERIA` cộng `acceptance` của định hướng);
- `prompt`: đoạn chỉ dẫn tiếng Anh riêng của loại (khung, chỗ để trống, cái cấm);
- `edit`, `maxReferences`: loại này có được sửa từ ảnh nguồn, nhận tối đa bao nhiêu ảnh tham chiếu.

Các loại ban đầu, đúng những gì Vedee đang làm:

| Loại | Medium | Khung | Đặt bởi | Máy kiểm | Nghiệm thu |
|---|---|---|---|---|---|
| `subject` | vector, raster | 400×400; vuông ≥ 1024 px | `storyboard.newArt` | `checkSvg` / `checkRasterImage`, `art-parts-named` | `reviewArt` |
| `silhouette` | vector | 400×400, một `<path>` | cảnh `morph` | `morph-silhouette` | `reviewArt` |
| `backdrop` | vector | 1080×1920, trống y 1040–1720 | `direction.backdrops` | `checkSvg`, dải trống (mới) | `reviewArt` |
| `background-tile` | vector | 400×400, lặp | `direction.background` | `checkSvg`, mép nối (mới) | `reviewArt` |
| `music-score` | data | 8 ô nhịp | `direction.music` | `checkMusic` | `reviewSound` (mới) |
| `sfx-kit` | data | 5 tiếng | `direction.sound` | khoảng số | `reviewSound` (mới) |

Loại là một trường, không phải tiền tố tên. Tên vẫn là tiếng Anh kebab-case. Phông cảnh giữ tiền tố `backdrop-` vì
hình trong video đã khoá giữ tên của nó.

### 2. Một phiếu giao việc chung: `asset-order` v2

Thay `image-request` v1. Một hàm dựng phiếu từ loại, đơn hàng và ngữ cảnh. Prompt cho Claude vẽ vector, prompt cho
công cụ ảnh, JSON cho vệ tinh (`vedee next --json`) và phiếu của chủ nhà đều sinh ra từ phiếu này, như
`rasterPrompt()` hôm nay đã phục vụ cả đường đẩy và đường kéo.

```json
{
  "version": 2,
  "project": "2026-11-com-tam",
  "item": "art/cho-lon-alley-child",
  "kind": "subject",
  "medium": "raster",
  "operation": "edit",
  "brief": {
    "subject": "Góc hẻm Chợ Lớn xưa theo kiểu giấy cắt dán…",
    "parts": [],
    "preserve": ["Bố cục hẻm", "Dáng đứa trẻ nhìn từ phía sau"],
    "composition": "Chủ thể ở giữa, chừa lề; hiện rộng khoảng 600 px trong cảnh spot"
  },
  "images": [
    { "path": "art/cho-lon-alley-child.png", "role": "source", "instruction": "Đạo diễn trả lại: đĩa cơm quá nhỏ, khó nhận ra" },
    { "path": "art/broken-rice-plate.png", "role": "reference", "instruction": "Chỉ tham chiếu mép giấy cắt và bảng màu" }
  ],
  "output": { "canvas": "square", "minSide": 1024, "formats": ["png", "jpg"] },
  "style": { "artStyle": "…", "palette": { "paper": "#E2B49A", "…": "…" }, "concept": "…" },
  "paper": "#E2B49A",
  "forbidden": ["text", "lettering", "watermark", "real-face", "map", "country-outline"],
  "laws": [{ "id": "L-002", "rule": "…" }],
  "criteria": ["Recognisable at the size it is used.", "…"],
  "trace": { "scenes": ["c03-s1"], "beats": ["c03-b1"] },
  "prompt": "…",
  "fingerprint": "…",
  "round": 1,
  "submit": "vedee submit 2026-11-com-tam art/cho-lon-alley-child <file> --provider <name> --model <name>"
}
```

- **`operation`**: `generate` cho lần đầu. Khi đạo diễn trả lại một loại có `edit: true`, phiếu là `edit`: ảnh
  hiện có là `source`, ghi chú là `instruction`, những gì đạo diễn không chê vào `preserve`. Vẫn trả lại tối đa
  hai lần.
- **`images` có vai trò `reference`**: code chọn, không ai khai trong art brief (giữ quyết định của satellites.md):
  tối đa `maxReferences` hình cùng medium của cùng video đã được nhận, ưu tiên hình ở cảnh liền kề. Đây là thứ
  giữ cả bộ hình đồng bộ.
- **Không có chữ trong ảnh.** Ý `overlay` của tài liệu đối chiếu đã là cách Vedee làm: nhãn và tiêu đề do renderer
  viết. Không có `asset_type` marketing, logo hay infographic, và không có nền trong suốt.
- **`trace`** ghi cảnh và beat đã đặt hình, lúc đặt hàng chứ không tính lại lúc vẽ. Ghi chú của đạo diễn về một
  cảnh trong video đi được tới đúng hình và thành một phiếu `edit`.
- **Dấu vân tay** giữ đúng công thức hiện nay (`artFingerprint(styleHash, description)`) cho các loại đã có, để
  không video đã khoá nào thành cũ. Loại mới và phiếu `edit` thêm `kind`, `canvas` và dấu vân tay của ảnh nguồn.
  Nhà cung cấp không vào dấu vân tay (như router đã quy định).

### 3. Bộ chuyển đổi theo nhà cung cấp (làn M)

- Tách năng lực `image-generation` thành `image-generate`, `image-edit` và `image-reference` (kèm số ảnh tối đa).
  Mỗi năng lực chỉ được tính sau khi probe chạy thật trên máy đó, như mọi năng lực khác.
- Một bộ chuyển đổi cho mỗi nhà cung cấp, ánh xạ phiếu v2 sang API của nó (OpenAI: `images/generations`,
  `images/edits`; Google: một yêu cầu gồm phần chữ và phần ảnh). Công cụ dòng lệnh trong `vedee.tools.json` nhận
  thêm `{source}` và `{refs}`.
- Ảnh trả về được đổi sang PNG trước khi kiểm. Manifest ghi thêm MIME gốc, kích thước thật và dấu vân tay ảnh nguồn
  cạnh `provider`, `model`, `promptHash`.
- Tên model chỉ nằm trong bảng của `registry.mjs`, và chỉ vào đó sau khi đã đối chiếu với tài liệu chính thức. Các
  tên trong tài liệu đối chiếu (GPT-Image-2.6, Nano Banana 2.1 / Gemini 3.1 Flash Image) chưa được kiểm.

### 4. Nghiệm thu theo loại

- `reviewArt` đọc tiêu chí của từng loại; bảng minh hoạ giữ nguyên.
- `reviewSound` mới: đạo diễn đọc bản nhạc dưới dạng dữ liệu cùng số đo của bản đã tổng hợp (độ to, mật độ nốt,
  khoảng cách giọng và nhạc), và chấm theo đúng các tiêu chí âm thanh đã giao. Đây là "nhìn tận mắt" của phần tiếng,
  vì không có mô hình nghe. Nếu chủ kênh không muốn bước này, thì ghi rõ trong `blueprint.md` và `PHASE_INFO` rằng
  tiếng chỉ có máy kiểm.

### 5. Mở rộng theo mạch nội dung

Các việc đã có trong lộ trình đi vào danh mục như sau:

- G3 (`tableau`): thêm loại `container-back` và `container-front` (một cặp, chỉ vector) và một kiểm tra "đủ cặp".
  Không thêm quy ước tên nào khác.
- D (`parallax`): thêm loại `foreground-layer` nếu cần một lớp tiền cảnh do hoạ sĩ vẽ. `cast-shadow` và `ambient`
  do code vẽ, nên không phải loại.
- Hoạt hình có nhân vật (ADR riêng, sau G) sẽ là một loại mới hoặc một pipeline riêng. Danh mục không quyết thay
  ADR đó.
- Thư viện hình của kênh (`channels/<id>/art`, mà `catalog.art` đã đọc) có thể nhận hình `subject` đã được nhận từ
  một video. Việc này để sau, cùng quy tắc chống lặp của định hướng.

## Hệ quả

- `image-request.schema.json` v1 được thay bằng `asset-order.schema.json` v2. `vedee next --json` và `vedee submit`
  đọc v2. Đây là thay đổi mà workspace phải biết, nên cần một tag. Chưa vệ tinh nào nộp ảnh thật (P7 trong
  host-mode.md), nên giá đổi thấp.
- Bước 1–3 không đổi renderer: không dời `picture`, video đã khoá không bị ảnh hưởng. Luật giữ nguyên. Các kiểm tra
  mới (dải trống của phông cảnh, mép nối của hoạ tiết, đủ cặp vật chứa) gắn vào luật đã có (L-015 cho dải trống) và
  dùng `CHECK_SINCE`, nên video cũ chỉ bị cảnh báo.
- Chia việc theo làn, để điều phối xếp vào [roadmap.md](../roadmap.md) khi ADR được duyệt:

| # | Việc | Làn | Cỡ | Xong khi |
|---|---|---|---|---|
| B1 | `kinds.json` và hàm dựng phiếu. Các pha đọc loại thay cho tiền tố tên và chuỗi `MORPH_SILHOUETTE`; không đổi hành vi | P | S | Prompt và dấu vân tay của 5 video vedee-studio ra giống hệt trước |
| B2 | `asset-order` v2, `next` và `submit` đọc v2, `edit` và `reference` cho raster; `usedIn` vào phiếu raster | M, K | M | Một hình bị trả lại được sửa từ ảnh nguồn qua `vedee submit`; ca phải qua và phải hỏng trong test |
| B3 | Năng lực `image-edit`/`image-reference`, probe, bộ chuyển đổi OpenAI và Google | M (thuộc H2–H3) | M | `vedee doctor --json` liệt kê đúng năng lực đã probe; một video có hình raster qua một nhà cung cấp API |
| B4 | `reviewSound`, và ghi chú của đạo diễn về cảnh đi tới phiếu `edit` của hình qua `trace` | P | S | Tiêu chí âm thanh có người chấm; một ghi chú cảnh thành một phiếu `edit` |
| B5 | Loại vật chứa của `tableau` | R, P (trong G3) | S | Như cổng G3 |

- Rủi ro: B1 và B4 sửa `phases.mjs`, file đang đông người nhất. Nên làm B1 cùng lúc tách `phases.mjs` thành module ở
  H2, như roadmap đã định.

Thứ tự đề xuất, theo số liệu ở A3 (chưa có hình raster nào, hình vector bị trả lại nhiều lần):

| Khi nào | Việc | Vì sao |
|---|---|---|
| Ngay, sau bài kiểm tra Q (hoặc trước, nếu hình của bánh mì còn bị trả) | **B0**: khi đạo diễn trả lại một hình vector, hoạ sĩ nhận SVG cũ cùng ghi chú và sửa trên đó; `checkDirection` từ chối tên phông cảnh đã có tiền tố `backdrop-`; `PHASE_INFO` và `blueprint.md` nói đúng ai nghiệm thu tiếng. Làn P, cỡ S, không đổi dấu vân tay | Đúng chỗ đau hiện nay, rẻ, không chờ gì |
| Quyết ngay, làm trong H2–H3 | Tách năng lực ảnh của router (B3) trước khi router nối vào các pha | Đổi lúc chưa ai dùng thì rẻ |
| Trước G3, cùng lúc tách `phases.mjs` | B1, rồi B5 | G3 là lúc loại mới đầu tiên xuất hiện |
| Khi có hình raster thật chạy qua (B3 xong, hoặc Muse vẽ thật) | B2, và phần `trace` của B4 | Trước đó không có gì để sửa hay tham chiếu |
| Sau bài kiểm tra Q, khi chủ kênh quyết | `reviewSound` (B4) | Tiếng chưa gây lỗi chặn nào trong 4 video |
- Xem lại nếu sau B3 vẫn chỉ có một nhà cung cấp ảnh dùng được trên máy chủ kênh, hoặc nếu phiếu `edit` không làm
  giảm số lượt trả lại so với vẽ lại.
