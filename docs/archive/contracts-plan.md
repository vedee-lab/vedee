# Kế hoạch chuẩn hoá hợp đồng của các tác nhân

> **Lưu trữ (04/12/2026).** Kế hoạch này đã thực hiện; hiện trạng ở [../reference/contracts.md](../reference/contracts.md), quyết định ở [ADR 0009](../adr/0009-asset-kinds-and-one-work-order.md) và [ADR 0010](../adr/0010-agent-contracts.md). Giữ để đọc lịch sử, không cập nhật.

> **Số hiệu luật trong tài liệu này là số cũ** (trước 29/11/2026, khi 16 luật gộp thành chín luật L-001…L-009). Bảng cũ → mới: [`docs/laws-v2.md`](../laws-v2.md). Giữ nguyên để đọc lịch sử.

Trạng thái: đã duyệt (28/11/2026, chủ kênh). Phiên Claude điều phối giao việc cho các phiên Claude thợ theo brief ở
mục 9.

Kế hoạch này xếp việc chuẩn hoá vào [roadmap.md](../plan/roadmap.md) mà không dời mục tiêu 19/12 (cổng Q, cổng P1, H1). Nó thực
hiện hướng của [ADR 0009](../adr/0009-asset-kinds-and-one-work-order.md) và của ADR 0010 sẽ viết (Đ2). Hội đồng 4 chuyên
gia lập bản đầu; bất đồng của hội đồng và cách xử lý nằm trong lịch sử git của file này.

Mốc đối chiếu: `origin/main` 8328e3c (28/11, sau #73 và #74, core 0.2.35). Khi dẫn chỗ trong code, tài liệu ghi tên
hàm trước; số dòng chỉ để tìm nhanh và sẽ lệch. Mỗi brief ở mục 9 bắt đầu bằng việc kiểm lại bối cảnh trên `main` lúc
nhận việc.

## 1. Mục tiêu và phạm vi

### Mục tiêu

1. Mọi vai nhận việc qua một phong bì đầu vào `work-order` v1. Mọi người làm (Claude qua `ask`, chủ nhà, vệ tinh,
   provider qua router) nộp qua một phong bì đầu ra `submission` v1. Mọi bước nghiệm thu trả về một hình dạng phán
   quyết. Có một sổ ghi ai đã làm hạng mục nào.
2. Hình và tiếng của video đi qua một danh mục loại tài sản (`core/kinds.json`, ADR 0009). Phiếu tài sản là
   `work-order` cộng khối `asset`, không phải một hợp đồng thứ ba.
3. Mọi hợp đồng có `version` và có máy kiểm: schema trong `core/schemas/`, test trong `core/tests/`.
4. Một bảng vai duy nhất (`core/roles.json`) và một bảng call duy nhất thay cho sáu chỗ đang giữ chúng.
5. Giữ nguyên ba điều: mục tiêu 19/12; chỉ một tag dời `picture` (mốc Q); 4 video đã khoá không phải vẽ lại, không
   phải migrate.

### Không làm

- Không đổi luật ngoài L1 (Q6). Không thêm vai, không thêm cổng duyệt.
- Không đổi tên `call` (`brief`, `angle.notes`, …, `review-video`). Đó là khoá của fixture, của chủ nhà giả và của
  `CALL_ROLES` trong router.
- Không đổi chữ prompt trước khi có test golden (X5). Bước bọc đầu tiên phải cho ra prompt giống hệt từng byte.
- Từ tài liệu đề xuất của chủ kênh, không lấy: `asset_type` marketing/logo/infographic, chữ trong ảnh, nền trong suốt,
  5 tỷ lệ khung. Chỉ dùng `square` và `tall`.
- Không dùng tên model chưa qua probe (GPT-Image-2.6, Nano Banana 2.1) làm mặc định.
- Không lên kỷ nguyên 0.3. File dự án chỉ được thêm trường cho tới tag G (Q10).
- Không đặt ngân sách API. Một provider ảnh qua được probe là dùng được (Q12). Probe chỉ chạy bằng
  `vedee doctor --probe`, không chạy trong CI.
- Không làm `reviewSound` (Q5).

## 2. Hiện trạng: bản kiểm kê hợp đồng

| # | Hợp đồng | File, hàm | Đầu vào | Đầu ra | Ai đọc, ai ghi | Vào vân tay hay lock | Vấn đề |
|---|---|---|---|---|---|---|---|
| 1 | Lần hỏi | `ask()` trong `core/pipeline/llm.mjs` | `{call, system, user, schema, search, effort, images, role, item}`; `role` là `maker` hoặc `reviewer` (#73) | `{text, data, urls, usage}` | 15 call trong `phases.mjs`; `askRouted` khi workspace bật router | Prompt và schema vào `askFingerprint` (chủ nhà). Lock không băm prompt | Không call site nào truyền `role`, `item`, `phase`: router lấy mặc định từ `CALL_ROLES` (`providers/route-ask.mjs`) theo tên call |
| 2 | Phiếu giao việc văn xuôi | `workOrder`, `ROLE_CRITERIA`, `criteriaFor`, `LEAD` (`phases.mjs`) | thư mục dự án, khoá tiêu chí, `acceptance` của `5-direction.json` | khối chữ "WORK ORDER … Role: art" | research, script, storyboard, art, sound | Nằm trong prompt, nên vào `askFingerprint` | In khoá tiêu chí (`art`) thay cho tên vai (`illustrator`). Brief, angle, verify, direction và 3 review không có phiếu |
| 3 | Luật gửi tác nhân | `lawsFor` (văn xuôi `{id, rule, why}`), `rasterRequests` (`{id, rule}`), `next --json` (`{id, rule, check}`) | `laws.json` hai lớp | 3 hình dạng | pha, CLI | Nằm trong prompt | Một nguồn cho ra ba hình dạng |
| 4 | Schema trả lời | `core/schemas/{brief, angles, research, verification, script, review-script, storyboard-draft, direction, art, sound, review-art, review-video}` | — | `data` | `ask`, câu trả lời của chủ nhà | Gửi nguyên văn cho mô hình (chỉ bỏ `$id`), nên vào `askFingerprint` | 3 hình dạng phán quyết. `review-video` cho phép `blocker` đi kèm `fix: none` (hủ tiếu 2 lần). `review-art` không có `severity`. 18/20 schema không có `title` |
| 5 | `PHASE_INFO` | `core/pipeline/satellites.mjs` | — | maker, acceptor, schema, needs của từng pha | `next`, `doctor`, hướng dẫn vệ tinh | Không | `schema` là schema của file dự án, không phải của câu trả lời (storyboard so với storyboard-draft; music so với sound). `sound.acceptor: "director"` nhưng không ai nghiệm thu tiếng |
| 6 | Phiếu ảnh raster (`image-request` v1; từ P10 là work order có khối `asset`, `image-request.schema.json` đã xoá) | `rasterOrders`, `rasterOrder`, `rasterPrompt` (trước P10: `image-request.schema.json`, `rasterRequests`) | `6-art-brief.json` (`medium: raster`) | `{version: 1, kind: subject, aspect: square, prompt, references: [], laws}` | `next --json`, công cụ nộp ảnh từ ngoài (async-submission) | Giờ chờ tính theo `artFingerprint` | Không có `usedIn`. Chỉ `square`. `references` luôn rỗng. Không runtime nào validate theo schema này. Muse, bên dùng duy nhất, đã gỡ (S1) |
| 7 | Phiếu và câu trả lời của chủ nhà | `hostAsk`, `askFingerprint`, `askId`, `writeAnswer` (`core/pipeline/host/host.mjs`) | một lần hỏi | ticket, `answers/<id>.json` | agent chủ nhà, `vedee answer` (nhánh `host-cli`) | id = call cộng 12 ký tự hex của băm system+user+schema+search+effort+images | Không có `version`, `phase`, `item`. Đổi một chữ prompt là ra id mới |
| 8 | `vedee next --json` | `core/cli/vedee.mjs` | trạng thái dự án | `{project, channel, core, guide, finished, items[]}`; `host-cli` thêm `asks[]` | vệ tinh, chủ nhà | Không | Không có `version`. Sau `host-cli` có hai danh sách việc khác hình dạng |
| 9 | `vedee submit` | `submit` trong `vedee.mjs` | `art/<name>` raster | `manifest.provenance {provider, model, promptHash, references: []}`, `work/submit.json` | vệ tinh | Ảnh vào lock qua `dirHash` của `art/` | Không có `version`. `promptHash` tính từ prompt không có ghi chú của đạo diễn, nên lệch với phiếu đã phát. Chỉ nhận raster |
| 10 | File dự án do pha ghi | `6-art-brief.json`, `art/manifest.json`, `music.json`, `sfx.json`, `review.json`, `work/review-*.json`, `work/image-requests.json` | — | — | pha, CLI | `6-art-brief.json` và `5-direction.json` nằm trong `inputsOf` | `6-art-brief`, `manifest`, `review.json`, `image-requests` chưa có schema |
| 11 | `vedee check` | `allProblems` (`vedee.mjs`), `validateFile` (`core/cli/context.mjs`) | file dự án | lỗi chặn, cảnh báo | mọi người, trước khi render | — | Chỉ validate project, channel, script, storyboard, direction, music, laws. Trường thêm sau được miễn bằng regex `addedLater` (`vedee.mjs`) |
| 12 | Lock | `inputsOf` trong `core/cli/lock.mjs` | byte của file | `project.lock.json` | CLI | Chính nó | Băm file, không băm prompt. Sửa `5-direction.json` làm storyboard, art và sound thành cũ |
| 13 | Vân tay hình | `artStyleOf`, `artFingerprint` (`phases.mjs`) | artStyle, palette, concept và `description` | 12 ký tự hex | art, `rasterRequests`, submit | `lock.art` | Văn bản mẫu BACKDROP và TILE (trong `art()`) nằm trong `description`. Tính lại từ file khớp 64/64 mục ở 4 video đã khoá |
| 14 | `vedee.tools.json` | `tools.schema.json`, `readToolsConfig` (`providers/config.mjs`), `loadImageTools` (`imagegen.mjs`), `workspaceBackend` (`llm.mjs`) | — | `llm`, providers, routing, image | doctor, art, llm | Không | Khoá `llm` đã khai trong schema (#73). Vẫn có 3 người đọc file, 2 trong số đó bỏ qua schema |
| 15 | Router | `route`, `needsOf` (`router.mjs`), `askRouted`, `CALL_ROLES` (`route-ask.mjs`), `registry.mjs` | `{call, role, item, needs}` | provider | `ask()` khi workspace bật router (#73) | Provider không vào vân tay | Chỉ một năng lực ảnh `image-generation`. `CALL_ROLES` là bảng call thứ sáu |
| 16 | Fixture | `core/pipeline/test-fixtures/<call>.json` (12 file), `core/tests/fake-host.mjs` | tên call | `data` | e2e, test | — | Fixture khoá theo tên call, nên tên call phải đóng băng |

### Bảng gốc: call, schema trả lời, vai

Mã nguồn giữ bảng này ở sáu chỗ: `SCHEMA` (đầu `phases.mjs`), các chỗ đọc thẳng file (verification, review-script,
storyboard-draft, direction, sound), `SCHEMA_OF` (`vedee.mjs`), `PHASE_INFO.schema`, `CRITERIA_ROLE` và `CALL_ROLES`
(`route-ask.mjs`). Bảng dưới đây là bản đúng. Test X1 ghim nó; `core/roles.json` (P5) thành nguồn duy nhất.

| call | schema trả lời | vai (`agent`) | `role` |
|---|---|---|---|
| `brief` | `brief` | strategist | maker |
| `angle.notes` | không có (văn bản) | strategist | maker |
| `angle` | `angles` | strategist | maker |
| `research.notes` | không có (văn bản, có tìm kiếm) | researcher | maker |
| `research` | `research` | researcher | maker |
| `script` | `script` | scriptwriter | maker |
| `verify.notes` | không có (văn bản, có tìm kiếm) | editor | reviewer |
| `verification` | `verification` | editor | reviewer |
| `review-script` | `review-script` | editor | reviewer |
| `storyboard` | `storyboard-draft` | scene-designer | maker |
| `direction` | `direction` | director | maker |
| `art` | `art` | illustrator | maker |
| `sound` | `sound` | sound-designer | maker |
| `review-art` | `review-art` | director | reviewer |
| `review-video` | `review-video` | director | reviewer |

Hai từ, hai nghĩa, dùng nhất quán trong mọi file: **`agent`** là vai tác nhân trong `roles.json` (strategist,
illustrator…); **`role`** là thế đứng `maker` hoặc `reviewer`, đúng như `ask()` và router đang dùng.

### Số liệu từ vedee-studio

- Cả 5 dự án không có hình raster nào. Muse chưa nộp ảnh nào; cơm tấm chờ Muse 2 hình rồi vẽ vector (28/11). Muse
  được gỡ khỏi studio ở S1, đúng như ADR 0008 đã quyết.
- Hình vector bị trả lại: `flower-whisk-stick` 3 lần; `faceless-barman`, `hand-holding-short-loaf`, `bat-pho-bo` mỗi
  hình 2 lần. 4 trong 13 ghi chú trả lại nhắc tới hình anh em, 1 ghi chú bảo giữ nguyên một phần.
- `review-video` có 37 lỗi chặn ở 4 video: `fix: storyboard` 25, `art` 6, `code` 4, `none` 2.
- Bánh mì có 3 phông cảnh tên `backdrop-backdrop-…`: ví dụ trong prompt định hướng đã có tiền tố, rồi `art()` ghép
  thêm `BACKDROP_PREFIX`. Cơm tấm cũng đặt tiền tố cho cả 3 phông cảnh, nhưng pha art của nó chưa vẽ (Q3: giữ tên).
- Cả 5 dự án cùng kỷ nguyên 0.2. Studio đang ghim `#v0.2.27`.

### Nhánh (tối 28/11)

- Đã gộp hôm nay: #70, #71, #72, #73 (`ask()` qua router, `llm` trong `tools.schema.json`), #74 (`motion-strips`, P0b),
  #76 (`host-cli`, phần CLI của H1).
- Đang làm, chưa gộp: `feat/director-pack` (gói Đạo diễn, làn P),
  `claude/host-guide` (tài liệu chủ nhà, làn N), PR #75 (kế hoạch này).
- Đã nằm hết trong `main`, có thể xoá: `claude/host-llm-hook`, `docs/lane-n-data-box`. Nhánh cũ: `claude/host-provider`,
  `feat/backdrop-layout`, `docs/wsl2-render`, `spike/actors-demo`, `ci/render-windows`.

## 3. Kiến trúc đích

### 3.1. Toàn cảnh

```
        roles.json   kinds.json   laws.json   5-direction.acceptance
              \          |            |            /
               buildOrder(...)  ──►  work-order v1  ──►  renderOrder(order) ──► {system, user}
                                        │                        │
                                        │           ask() → router → provider / chủ nhà / fixture
                                        ▼                        ▼
                              người làm: Claude, chủ nhà, vệ tinh, provider ảnh
                                        │
                                        ▼
               ask trả về / vedee answer / vedee submit  ──►  submission v1  ──►  work/asks.json (sổ)
                                        │
                              máy kiểm (check*)  ──►  nghiệm thu: phán quyết chung
```

`renderOrder` dựng ra đúng prompt hiện nay, giống hệt từng byte. Phong bì chỉ thêm dữ liệu đi kèm prompt, không thay
prompt.

### 3.2. Phong bì đầu vào: `work-order` v1

| Trường | Kiểu | Ý nghĩa |
|---|---|---|
| `version` | `1` | Phiên bản phong bì |
| `id` | chuỗi | Bằng `askId` của chủ nhà (call cộng 12 ký tự hex), nên id phiếu hiện có giữ nguyên |
| `project`, `phase`, `call` | chuỗi | `call` lấy trong 15 tên đã đóng băng |
| `agent`, `lead` | chuỗi | Vai và người giao, lấy từ `core/roles.json` |
| `role` | `maker` hoặc `reviewer` | Thế đứng, như `ask()` và router (D11) |
| `item` | chuỗi | Thứ được làm hay được duyệt. Mặc định theo `CALL_ROLES` (`research`, `script`…); việc tài sản dùng `art/<name>` |
| `round`, `previous` | số; phán quyết hoặc null | Lượt thứ mấy; phán quyết lần trước nếu có |
| `deliverable` | chuỗi | Thứ phải nộp |
| `criteria[]` | chuỗi | `criteriaFor(dir, …)` |
| `laws[]` | `{id, rule, why, check}` | Một hình dạng duy nhất |
| `inputs[]` | `{path, sha256}` | File việc này dựa vào |
| `needs` | `{output, vision, search, effort}` | Router đọc từ đây |
| `reply` | `{schema, expects}` | Schema trả lời và lời dặn hình dạng |
| `asset` | khối, chỉ ở việc tài sản | Xem 3.3 |
| `instructions` | `{system, user}` | Prompt đã dựng, giống từng byte với prompt hiện nay |
| `fingerprint` | chuỗi | `askFingerprint` của `instructions`, `reply.schema`, `needs` và ảnh. Metadata không vào đây |
| `handIn` | `{via: "ask" | "answer" | "submit", ticket}` | Cách nộp |

### 3.3. Khối `asset`

| Trường | Giá trị |
|---|---|
| `kind` | Một loại trong `core/kinds.json` (3.8) |
| `medium` | `vector` hoặc `raster` |
| `operation` | `generate` hoặc `edit` |
| `images[]` | `{role: "source" | "reference", item, sha256, instruction}`. Phiếu `edit` cần đúng một `source` |
| `preserve[]` | Những gì phải giữ nguyên khi sửa |
| `composition` | Lời dặn bố cục, hoặc null |
| `output` | `{aspect: "square" | "tall", minSide}` |
| `usedIn[]` | Cảnh dùng hình này, tính lúc dựng phiếu từ `artUsage`; không ghi vào `6-art-brief.json` (I4) |

Ví dụ: một hình vector bị đạo diễn trả lại và được sửa trên bản cũ.

```json
{
  "version": 1,
  "id": "art-3f9c1e0a7b21",
  "project": "2026-12-nuoc-mam",
  "phase": "art",
  "call": "art",
  "agent": "illustrator",
  "lead": "director",
  "role": "maker",
  "item": "art/rice-bowl-front",
  "round": 2,
  "previous": { "target": "art/rice-bowl-front", "ok": false, "severity": "blocker", "fix": "art", "note": "Vành bát lệch so với rice-bowl-back; giữ nguyên dáng bát." },
  "deliverable": "minh hoạ SVG theo đơn hàng",
  "criteria": ["Recognisable at the size it is used.", "Follows the style brief and palette; looks like one set with the others.", "Nothing touches or leaves the edge of its box."],
  "laws": [{ "id": "L-002", "rule": "…", "why": "…", "check": "no-illustrated-maps, no-map-libraries" }],
  "inputs": [{ "path": "6-art-brief.json", "sha256": "9d1c…" }, { "path": "5-direction.json", "sha256": "41ab…" }],
  "needs": { "output": "svg", "vision": false, "search": 0, "effort": "high" },
  "reply": { "schema": "art", "expects": "JSON that matches `schema`" },
  "asset": {
    "kind": "container-front",
    "medium": "vector",
    "operation": "edit",
    "images": [
      { "role": "source", "item": "art/rice-bowl-front", "sha256": "c0ff…", "instruction": "Chỉ sửa vành bát." },
      { "role": "reference", "item": "art/rice-bowl-back", "sha256": "be11…", "instruction": "Khớp màu men và độ dày nét." }
    ],
    "preserve": ["dáng bát", "bảng màu"],
    "composition": null,
    "output": { "aspect": "square", "minSide": 400 },
    "usedIn": ["scene/c03-s1"]
  },
  "instructions": { "system": "…", "user": "WORK ORDER from the director of this video\nRole: art\n…" },
  "fingerprint": "3f9c1e0a7b21d4…",
  "handIn": { "via": "answer", "ticket": "art-3f9c1e0a7b21" }
}
```

Chữ "Role: art" trong `instructions.user` là prompt hiện nay, giữ nguyên cho tới khi một PR đổi prompt riêng (I5).

### 3.4. Phong bì đầu ra: `submission` v1

Mọi đường nộp ghi cùng một bản ghi: `ask` trả về, `vedee answer`, `vedee submit`, provider ảnh.

```json
{
  "version": 1,
  "order": "art-3f9c1e0a7b21",
  "project": "2026-12-nuoc-mam",
  "item": "art/rice-bowl-front",
  "agent": "illustrator",
  "role": "maker",
  "by": { "provider": "host", "access": "subscription", "model": "claude-opus-5-5", "declared": true },
  "via": "answer",
  "files": [{ "path": "art/rice-bowl-front.svg", "sha256": "77e2…" }],
  "promptHash": "a91f…",
  "images": { "sources": [{ "item": "art/rice-bowl-front", "sha256": "c0ff…" }], "references": [{ "item": "art/rice-bowl-back", "sha256": "be11…" }] },
  "usage": { "input": 0, "output": 0, "searches": 0, "images": 0 },
  "check": { "ok": true, "problems": [] },
  "at": "2026-12-22T09:14:00Z"
}
```

### 3.5. Phán quyết chung

Ba hình dạng phán quyết quy về một: `{target, ok, severity, fix, note}`. `severity` và `fix` giữ đúng các giá trị
`review-video` đang dùng. Quy tắc "`blocker` thì `fix` không được là `none`" được kiểm bằng code (`classifyReview`, hỏi
lại một lần), không bằng `if/then` trong schema, vì schema trả lời được gửi cho mô hình và nằm trong `askFingerprint`.

### 3.6. Một sổ duy nhất

Sổ là `work/asks.json`, đúng tên [host-mode.md](../plan/host-mode.md) đã hứa cho H3. Mỗi mục là một bản ghi `submission` v1.
Không tạo `orders.json` hay `submissions.json`. Suy ra từ sổ: `manifest.provenance`, `history` của router (ai đã làm
hạng mục nào, cho D11) và số lần gọi.

### 3.7. `core/roles.json`

| `id` | `lead` | khoá tiêu chí | khoá `acceptance` (tài liệu; không còn trong file) | call |
|---|---|---|---|---|
| `strategist` | `editor` | — | — | brief, angle.notes, angle |
| `researcher` | `editor` | `research` | — | research.notes, research |
| `editor` | — | — | — | verify.notes, verification, review-script |
| `scriptwriter` | `editor` | `script` | — | script |
| `director` | — | `video` (khi duyệt) | `video` | direction, review-art, review-video |
| `scene-designer` | `director` | `storyboard` | `storyboard` | storyboard |
| `illustrator` | `director` | `art` | `art` | art |
| `sound-designer` | `director` | `sound` | `music`, `sound` | sound |

Mỗi call còn có `role` (`maker`/`reviewer`), `item` mặc định và schema trả lời, như bảng gốc ở mục 2. `ROLE_CRITERIA`,
`LEAD`, `CRITERIA_ROLE`, `PHASE_INFO.maker`, `SCHEMA_OF` và `CALL_ROLES` đều đọc từ file này.

### 3.8. Danh mục loại tài sản `core/kinds.json` (ADR 0009)

| `kind` | Ai đặt | medium | Tên | Khung | Máy kiểm | Nghiệm thu | Vân tay |
|---|---|---|---|---|---|---|---|
| `subject` | dựng cảnh (`newArt`) | vector, raster | kebab tự do | 400×400; raster `square` | `checkSvg`, `checkRasterImage` | đạo diễn | `description` |
| `backdrop` | đạo diễn (`backdrops`) | vector (raster `tall` sau P10) | core thêm tiền tố `backdrop-` | 1080×1920 | `checkSvg` | đạo diễn | mẫu BACKDROP cộng `description`, giữ đúng từng byte |
| `background-tile` | đạo diễn (`background.texture`) | vector | `background-tile` | 400×400, lặp liền mạch | `checkSvg` | đạo diễn | mẫu TILE cộng `texture` |
| `morph-silhouette` | dựng cảnh, qua kiểu cảnh | vector | kebab tự do | 400×400 | `checkSilhouette` | đạo diễn | `description` |
| `container-back`, `container-front` | dựng cảnh (`cast` của `tableau`) | vector | `<tên>-back`, `<tên>-front` | 400×400 | `container-pair` (P2) | đạo diễn | `description` |
| `music` | sound-designer | `music.json` | — | — | `checkMusic`, L-012, check nhạc P11 | máy, tai chủ kênh ở cổng 3 | không |
| `sfx` | sound-designer | `sfx.json` | — | — | khoảng số trong `sound()` | máy | không |

Sau tag G chỉ thêm loại mới vào bảng, không đổi hình dạng phiếu.

Từ 30/11/2026 (ADR 0013, mục 5), `core/kinds.json` chỉ giữ những trường mã đọc: `name`, `namePrefix`, `canvas.viewBox`,
`description`, `usedIn`. Các cột "Ai đặt", "medium", "Máy kiểm", "Nghiệm thu", "Vân tay" ở bảng trên là tài liệu, không còn
trong file.

### 3.9. Version và tương thích

| Thứ | Quy tắc |
|---|---|
| Phong bì (`work-order`, `submission`, `next --json`, ticket, answer) | `version` là số nguyên. Không còn bên đọc nào ngoài Vedee: đổi version thì đổi bên ghi, bên đọc, test và `docs/guide/host-guide.md` trong cùng PR. Bên đọc coi bản không có `version` là 1. Trong v1 chỉ được thêm trường tuỳ chọn |
| File dự án | Kỷ nguyên theo `project.core` major.minor. Tới tag G chỉ thêm trường. Trường bắt buộc thêm sau ghi vào `core/schemas/since.json` (K4), thay regex `addedLater` |
| Schema trả lời | Là một phần của prompt. Không thêm `if/then`, `allOf`, `oneOf`. Muốn đổi thì cập nhật golden và có review độc lập |
| Tên `call` | Đóng băng |
| `vedee.tools.json` | Chỉ thêm. Tin nhắn tag nói rõ: workspace cài tag cũ sẽ từ chối khoá mới |
| `next --json` | v2 có `orders[]`, thay `asks[]` và `items[].requests` ngay trong PR K5 |

## 4. Nguyên tắc bất biến

| # | Nguyên tắc | Ai giữ |
|---|---|---|
| I1 | Luật đứng trên mọi phiếu. Phong bì chở luật, không quyết luật | review độc lập, guard |
| I2 | Đầu vào của `askFingerprint` cố định: system, user, schema, search, effort, ảnh. Metadata của phong bì (`version`, `agent`, `role`, `phase`, `item`, `order`, `usage`) không bao giờ vào đó | ticket id e2e không đổi; X5 |
| I3 | `artFingerprint` = `styleHash|description`. Provider, model, sha ảnh nguồn và tham chiếu không vào đó. Văn bản mẫu BACKDROP/TILE giữ đúng từng byte khi chuyển chỗ | X3 |
| I4 | Không ghi dữ liệu suy ra (`usedIn`, truy vết) vào file nằm trong `inputsOf`. Tính lúc dựng phiếu, hoặc ghi vào `work/` | review |
| I5 | Bước bọc đầu tiên cho prompt giống từng byte. PR nào làm golden đổi là PR đổi prompt của một vai: cần review độc lập, chạy `vedee check` và `vedee metrics` trên 4 video, và không gộp khi có dự án đang chạy dở bằng chủ nhà | X5, điều phối |
| I6 | Chủ kênh chỉ duyệt ba cổng. Không thêm bước chờ chủ kênh. Không vệ tinh hay provider nào chạy `vedee approve` | review |
| I7 | Người làm không tự duyệt. D11 ở lúc chạy. Với PR: người review là một phiên Claude khác, không viết brief và không làm việc đó | điều phối |
| I8 | Trước tag G, chỉ tag mốc Q được dời `picture`. Các bước chuẩn hoá không nâng `picture` | `vedee stamp`, điều phối |
| I9 | Đổi version của một phong bì thì bên ghi và bên đọc đổi cùng một PR; bên đọc coi bản không có `version` là 1 | test |
| I10 | Tên `call` đóng băng | X1 |
| I11 | Tập lỗi chặn của `vedee check` chỉ đổi qua PR có review độc lập, có chạy trên 5 dự án studio. Check mới dùng key `CHECK_SINCE` mới mang ngày gộp. Không sửa key cũ | guard, review |
| I12 | Mỗi file có một làn chủ. Tối đa 5 PR mở, mỗi làn một PR | điều phối |
| I13 | Không ghi credential ra bất cứ đâu. Không chạy probe trong CI | test adapter, review |

## 5. Làn và người làm

Mọi việc do một trong hai người làm:

- **Điều phối (ĐP)**: phiên Claude chính. Viết brief, cấp phép chạm file của làn khác, trao lượt gộp, gọi review độc
  lập, chạy Release, làm các việc tài liệu nhỏ ghi "ĐP" trong bảng.
- **Thợ**: một phiên Claude thợ cho mỗi việc (Sonnet 5.5, mức medium, theo quyết định chủ kênh trong roadmap), làm
  trong worktree riêng, trên nhánh `claude/<làn>-<chủ đề>`.

| Làn | Sở hữu thêm trong kế hoạch này | Việc |
|---|---|---|
| X · Hợp đồng (mới) | File mới: `core/tests/contracts.test.mjs`, `fingerprints.test.mjs`, `prompts.golden.test.mjs`, `core/tests/golden/`, `docs/reference/contracts.md`. Sau H1: `core/schemas/` trừ `tools.schema.json` và `image-request.schema.json` | X1, X3, X2, X5, X4, X6 |
| P · Pipeline | như roadmap | P1, P2, P3, P5–P11 |
| K · CLI | như roadmap | K1, K3, K4, K5 |
| H · Chủ nhà | như roadmap | H1a, H1b |
| M · Provider | như roadmap; giữ `tools.schema.json` | M1, M2, M3 |
| N · Tài liệu | như roadmap | Đ2, Đ3 (ĐP làm) |
| S · Studio | vedee-studio | S1 (ĐP làm) |

## 6. Lộ trình theo cửa sổ thời gian

| Cửa sổ | Bắt đầu khi | Việc | Ràng buộc |
|---|---|---|---|
| W0 · Ngay | 28/11 | Đ1, Đ2, Đ3, Đ4, S1, L1, X1, X3 | Không chạm `phases.mjs`, `satellites.mjs`, `host/`, `llm.mjs`, `core/cli/` ngoài các nhánh đường găng đang có |
| W1 · Sau H1 | `host-cli` và `director-pack` đã gộp | K1, P2 (B5p, gộp trước 12/12), X2, X5 | Năng lực review dành trước cho Q, H1, P1 |
| W2 · Sau bài kiểm tra Q | rubric Q đã chạy trên tag mốc Q | P3 (B0), K3, M3, X4, M1 | P3 đổi prompt, nên không gộp khi có dự án đang chạy dở bằng chủ nhà |
| W3 · H2, trước G3 | 28/11/2026 (chủ kênh dời lên sau khi W1, W2 xong sớm; trước là: sau 19/12) | H1a → P5 → X6 → P6 → P7 → K5 → P8 → P9; H1b, M2, P10, K4, P11; T1 ở cuối | Đúng thứ tự. Mỗi bước một PR. Song song với tách `phases.mjs` Trạng thái: xong 28/11 trừ T1 (tag, chờ chủ kênh). |
| W4 · Sau G | tag G | Chỉ thêm loại vào `kinds.json` | — |

### Giữ mốc 19/12

- **Đường găng**: `host-cli` (K, H1), `director-pack` (P), rồi B5p (P2). Trước khi các việc này gộp, không PR chuẩn
  hoá nào chạm file của chúng.
- **Trước 19/12, làn X chỉ thêm file mới** (X1, X3, X2, X5).
- **Điểm dừng 05/12**: nếu tới ngày này `host-cli` chưa gộp, làn X dừng nhận việc mới và mọi lượt review dồn cho
  đường găng.
- **Điểm dừng 12/12**: nếu B5p chưa gộp, P3 (B0) lùi sang sau 19/12.
- Studio cài Vedee theo tag. B5p phải nằm trong tag mà cơm tấm cài cho P1: tag mốc Q nếu kịp, nếu không thì studio ghim
  commit theo quy tắc của `CLAUDE.md`.

## 7. Bảng việc

Brief đầy đủ của mỗi việc ở mục 9. "Review" là review độc lập của một phiên Claude khác (8.4).

| id | Việc | Làn | Người | Cửa sổ | Phụ thuộc | Cỡ | Review | Xong khi |
|---|---|---|---|---|---|---|---|---|
| Đ1 | Hàng gộp đường găng, đóng băng file nóng | ĐP | ĐP | W0 | — | S | — | `host-cli`, `director-pack` gộp; Check xanh trên `main` |
| Đ2 | Sửa ADR 0009 theo `main`, viết ADR 0010 (hai phong bì, phán quyết, sổ, version, bất biến, năng lực ảnh), ghi cả hai "đã duyệt" | N | ĐP | W0 | #75 gộp | S | — | Xong (28/11) ADR 0009 (sửa) và ADR 0010 trên `main`; `blueprint.md` có một dòng về hai phong bì |
| Đ3 | `CLAUDE.md` mục Shipping kể đủ các làn, có X; roadmap có các gói của kế hoạch | N | ĐP | W0 | #75 gộp | S | — | Xong (28/11) Shipping và roadmap khớp mục 5 |
| Đ4 | Xoá nhánh đã nằm hết trong `main`; hỏi người mở các nhánh cũ còn lại | ĐP | ĐP | W0 | — | S | — | Chỉ còn nhánh có việc đang làm |
| S1 | Gỡ Muse khỏi vedee-studio: mục `muse` trong `vedee.tools.json`, quy trình Muse trong `CLAUDE.md` (ADR 0008) | S | ĐP | W0 | — | S | — | Xong (vedee-studio#49, 28/11): studio không còn khai báo Muse; `antigravity` là công cụ ảnh đầu tiên |
| L1 | Luật nền L-016 "hình không chứa chữ", `check: null`; tag ở mốc Q; `vedee check` 5 dự án | P | Thợ | W0 | — | S | có; chủ kênh gộp | Xong (#81, chủ kênh gộp 28/11) Luật trên `main`; check sạch |
| X1 | `core/tests/contracts.test.mjs` | X | Thợ | W0 | — | S | — | Xong (#82, 28/11) Một file; Check xanh; có lần đỏ cố ý |
| X3 | `core/tests/fingerprints.test.mjs` | X | Thợ | W0 | X1 | S | — | Xong (#84, 28/11) Đổi một ký tự mẫu BACKDROP thì đỏ |
| K1 | `version: 1` vào `next --json`, ticket, câu trả lời của chủ nhà; bên đọc nhận bản không có `version` | K | Thợ | W1 | `host-cli` gộp | S | — | Xong (#91, 28/11) Ticket id e2e không đổi |
| X2 | `docs/reference/contracts.md`: kiểm kê hợp đồng trên `main` | X | Thợ | W1 | K1, X1 | M | — | Xong (#94, 28/11) 15 call; mọi trích dẫn đúng tại SHA |
| P2 | B5p: hợp đồng vật chứa `-back`/`-front`, check `container-pair` | P | Thợ | W1 | `director-pack` gộp | S | có | Xong (#92, 28/11) Bản nháp `tableau` của cơm tấm qua `vedee check`; gộp trước 12/12 |
| X5 | Golden prompt cho 15 call | X | Thợ | W1 | K1, `director-pack` gộp | S | — | Xong (#96, 28/11) Đổi một chữ `ROLE_CRITERIA` thì đỏ |
| P3 | Gói B0: hoạ sĩ sửa trên SVG cũ; chặn tiền tố backdrop thừa; phán quyết nhất quán; prompt raster dùng chung | P (+K một dòng) | Thợ | W2 | X3, X5 | M | có | Xong (#106, 28/11) Golden lượt đầu không đổi; vân tay 4 video không đổi; check và metrics không có lỗi chặn mới |
| K3 | Đếm số lần trả lại mỗi hình cho cả video; quá 2 thì vào `open` | K | Thợ | W2 | K1 | S | — | Xong (#104, 28/11) Đạo diễn giả luôn trả: đúng 2 lần, lần 3 nằm trong `open` |
| M3 | `usedIn` tuỳ chọn trong `image-request` v1; `PHASE_INFO.sound.acceptor` = `machine` | M | Thợ | W2 | K1 | S | — | Xong (#102, 28/11) Phiếu cũ vẫn hợp schema |
| X4 | Schema mô tả cho 4 file dự án chưa có schema, chưa nối vào `vedee check` | X | Thợ | W2 | X1 | S | — | Xong (#103, 28/11) 4 schema nhận mọi file thật của 5 dự án |
| M1 | Tách năng lực ảnh: `image-generation`, `image-edit`, `image-reference` | M | Thợ | W2 | Đ2 | S | — | Xong (#105, 28/11) Có ca lùi edit → generate → svg; `image[]` cũ vẫn hợp lệ |
| H1a | `ask()` nhận `agent`, `phase`; call site truyền `role`, `item`; không vào `askFingerprint` | H | Thợ | W3 | X5 | S | — | Xong (#114, 28/11) Golden và ticket id không đổi |
| P5 | `core/roles.json`; sáu bảng call/vai đọc từ đó | P (+K, M) | Thợ | W3 | H1a | M | có | Xong (#118, 28/11) Test: mỗi call có vai; golden không đổi |
| X6 | `core/schemas/work-order.schema.json` với `$defs/asset` | X | Thợ | W3 | Đ2 | S | — | Xong (#113, 28/11) Ca `edit` có `source` qua, thiếu thì hỏng |
| P6 | `core/pipeline/orders.mjs`: `buildOrder`, `renderOrder` | P | Thợ | W3 | P5, X6 | L | có | Xong (#121, 28/11) Golden và vân tay không đổi; mọi phiếu hợp schema |
| P7 | `makeChecked` thay 5 vòng làm-kiểm-làm lại | P | Thợ | W3 | P6 | S | — | Xong (#122, 28/11) Golden không đổi; số lượt như cũ |
| K5 | `submission` v1, sổ `work/asks.json`, `next --json` v2 | K (+M) | Thợ | W3 | P6, K1 | M | có | Xong (#123, 28/11) `answer` và `submit` để lại bản ghi hợp lệ; `next --json` v2 thay v1 |
| P8 | `core/kinds.json` (B1), mẫu BACKDROP/TILE chuyển vào danh mục | P (+X) | Thợ | W3 | P6, X3 | M | có | Xong (#126, 28/11) X3 xanh mà không sửa bảng ghim |
| P9 | Phán quyết có `severity`; `review-video` trỏ `art[]`; truy vết cảnh → hình | P (+K) | Thợ | W3 | P6 | S | có | Xong (#124, 28/11) Ghi chú "bat-pho" không trả nhầm `bat-pho-bo` |
| H1b | Một nguồn cho model chữ; một người đọc `vedee.tools.json` | H (+M) | Thợ | W3 | H1a | S | — | Xong (#119, 28/11) Tên model chỉ còn trong `registry.mjs` |
| M2 | Adapter ảnh OpenAI và Google nhận khối `asset` (phần provider ảnh của H2–H3, làn M) | M | Thợ | W3 | M1, X6 | M | — | Xong (#116, 28/11) Test với fetch giả; chưa pha nào gọi |
| P10 | `art()` đi qua router; hình raster bị trả lại dùng `edit` | P (+M, K) | Thợ | W3 | K5, M2 | L | có | Xong (#130, 28/11) Một dự án thử: hình raster qua API, bị trả, sửa bằng `edit`; sổ đủ |
| K4 | `since.json` thay `addedLater`; `vedee check` kiểm thêm file | K (+X) | Thợ | W3 | X4 | M | có | Xong (#115, 28/11) Tập lỗi chặn trên 5 dự án giống hệt trước |
| P11 | Check nhạc `music-motif`, `loop-closure`, `register` | P | Thợ | W3 | — | S | có | Xong (#112, 28/11) `music.json` 5 dự án qua hoặc chỉ cảnh báo |
| T1 | Tag hợp đồng cuối W3, chỉ thêm trường | ĐP | ĐP | cuối W3 | K5, P8 | S | — | Release tag được; studio check sạch |

## 8. Điều phối

### 8.1. Vai của điều phối

- Giữ bảng theo dõi trong issue ghim của hàng đợi gộp: mỗi việc có id, nhánh, PR, trạng thái, người review.
- Mở phiên thợ bằng brief ở mục 9, sau khi kiểm lại phần "Start when" trên `main`.
- Không review chính brief mình viết. Không làm việc của làn thợ, trừ các việc ĐP.

### 8.2. Mẫu brief

Mọi brief ở mục 9 theo mẫu này. Phần chung không chép lại ở từng brief.

```text
Brief <id> · <title>
Lane <lane>. Branch claude/<lane>-<topic>.
Worktree: git worktree add ../vedee-<topic> -b claude/<lane>-<topic> origin/main
Start when: <condition on main>
Read first: CLAUDE.md, blueprint.md, docs/archive/contracts-plan.md (sections named in the brief)
Goal: <one sentence>
Context: <what is true on main, by function name; check it before starting>
Do: <numbered steps>
May change: <files>
Must not change: everything else, and always: laws (except L1), CHECK_SINCE existing keys, STRUCTURAL_CHECKS,
  .github/workflows/, core/renderer/, any role's prompt text (except P3, P9), core/VERSION (except at your merge turn)
Invariants: <I… of docs/archive/contracts-plan.md §4>
Checks: npx tsc && npx eslint core && npm test
        npm run test:e2e when core/cli, core/pipeline or core/workspace changed
        vedee check and vedee metrics on the vedee-studio projects when a prompt or a check changed
Done when: <measurable>
Hand in: open a pull request with "Brief: <id>" in the description, the output of the checks and
  `git diff --name-only origin/main...HEAD`; tell the coordinator; do not merge before your turn.
```

### 8.3. Lượt gộp

Mỗi lúc chỉ một PR có lượt. Khi tới lượt:

1. Thợ rebase lên `main`. Nếu cần thì nâng `core/VERSION` bằng `npm run bump`, rồi sửa đúng dòng của mình trong bảng
   trạng thái của roadmap.
2. Chờ Check chạy trên đúng commit đó (4 job).
3. Gộp với head SHA ghim, rồi chờ Check trên `main`.
4. Nếu `main` đỏ: hoàn tác trong 30 phút. Một job đỏ chỉ chạy lại tối đa một lần.

Thứ tự trước 19/12: #75 → `host-cli` → `director-pack` → L1 → X1 → X3 → K1 → P2 → X2 → X5. Đ2, Đ3 (tài liệu) chen vào
bất kỳ lúc nào sau #75.

### 8.4. Review độc lập

Cần review độc lập: đổi prompt của một vai (cả khi chỉ golden đổi), đổi schema trả lời, đổi tập lỗi chặn của
`vedee check`, đổi luật hay `CHECK_SINCE`, đổi renderer; cột "Review" của bảng việc ghi "có". Người review là một
phiên Claude khác, chỉ đọc diff và brief, không đọc kết luận của người làm. Lời giao:

```text
Read only the diff of PR #<n> and brief <id> in docs/archive/contracts-plan.md §9. Answer "mergeable", or list concrete
faults (file:line, why, a failing case). Check: (1) git diff --name-only is a subset of the brief's "May change";
(2) the brief's invariants hold; (3) new checks have cases that must pass and cases that must fail; (4) no test was
removed, skipped or weakened; (5) run the brief's "Done when" yourself. For a prompt or check change, also run
vedee check and vedee metrics on the vedee-studio projects and state whether any new blocking fault appeared.
```

Một PR qua 2 vòng review vẫn còn lỗi thì điều phối giao một phiên thợ mới làm lại từ brief.

### 8.5. Tag

| Tag | Nội dung | Studio làm gì |
|---|---|---|
| Mốc Q (làn R chủ trì) | dời `picture` một lần; luật L-016 (L1); P2 nếu kịp | `vedee lock` 4 video, `vedee check` mọi dự án |
| Mốc P1 hoặc H1 kế tiếp | P3, K3, M3 | `vedee check` |
| Tag hợp đồng (T1) | các việc ở W3; chỉ thêm trường | `vedee check` |

L-016 không gắn tag riêng: `CLAUDE.md` chỉ đòi tag ngay cho luật sau một sự cố nghiêm trọng, còn L-016 là luật phòng
ngừa. Một tag riêng lúc này sẽ dời `picture` thêm một lần (core đã đổi hình từ v0.2.27), nên studio phải lock 4 video
hai lần, trái mục tiêu 19/12. `vedee check` với L-016 đã chạy trên 5 dự án studio (#81): không có lỗi chặn mới.

Không tag cho X1–X6 hay cho tài liệu. Tag tạo qua Release workflow trên một commit của `main` có Check xanh.

## 9. Brief chi tiết

Các brief viết bằng tiếng Anh vì là prompt giao cho phiên thợ (quy ước của `CLAUDE.md`). Phần chung ở 8.2.

### L1 · Base law: illustrations carry no text

```text
Brief L1 · Base law L-016: an illustration contains no text
Lane P. Branch claude/p-law-no-text. Start when: now. The owner merges this pull request (guard labels it).
Goal: add base law L-016 to core/laws.json, approved by the owner on 28/11/2026 (decision Q6).
Context: base laws are L-001–L-004 and L-009–L-015; the template channel uses L-005–L-008 (laws.test.mjs checks that
  a base id is below L-100 and not a template id). Field values are Vietnamese. Vector art already cannot contain
  <text> (checkSvg); nothing checks raster pictures for text.
Do:
1. Add to core/laws.json:
   { "id": "L-016",
     "rule": "Minh hoạ không chứa chữ, số, biển hiệu hay logo. Mọi chữ trên màn hình do Vedee dàn.",
     "why": "Chữ do mô hình vẽ hay sai chính tả, sai dấu tiếng Việt, và đưa vào video những con số không có nguồn (L-010).",
     "applies": ["art"], "check": null,
     "origin": "2026-11-28, chủ kênh duyệt khi chuẩn hoá phiếu giao việc cho hình (docs/archive/contracts-plan.md, Q6). Hình vector đã bị checkSvg cấm <text>; hình raster chưa có máy kiểm." }
2. If a test pins the set of base laws, add L-016 there (additions only).
3. blueprint.md: the count of base laws goes from 11 to 12. Search README.md, glossary.md and docs/ for other counts.
4. In the pull request, say plainly that L-016 has no machine check ("check": null).
May change: core/laws.json, the test that pins base laws if any, blueprint.md, any doc that states the count.
Done when: npm test passes; `vedee law list` shows L-016. After the owner merges: the coordinator raises the version,
  runs the Release workflow, and runs `vedee check` on every vedee-studio project.
```

### X1 · Contract test for schemas and fixtures

```text
Brief X1 · Contract test for schemas and fixtures
Lane X. Branch claude/x-contracts-test. Start when: now.
Goal: add core/tests/contracts.test.mjs, which pins what is true on main about core/schemas and the model-answer
  fixtures, so that a later change to either is deliberate.
Context (verified on main 8328e3c):
- core/schemas/*.schema.json: 20 schemas; each "$id" equals its file name without ".schema.json"; only 2 have a
  "title" (do not require one). Compile with `new Ajv({ allErrors: true, strict: false })` as host.mjs does, after
  deleting "$id" from a copy, as schemaOf in phases.mjs does.
- PHASE_INFO (core/pipeline/satellites.mjs): its `schema` names a PROJECT FILE schema or is null, not the answer's.
- core/pipeline/test-fixtures/<call>.json: 12 canned answers (angle, art, brief, direction, research, review-art,
  review-script, review-video, script, sound, storyboard, verification), read by ask() when VEDEE_LLM_FIXTURES is
  set. README.md there is not a fixture.
- CALL_ANSWER_SCHEMA: the table "Bảng gốc" in docs/archive/contracts-plan.md §2 (15 calls, null for the three .notes calls).
Do (tests):
1. Every schema parses, compiles, and has $id === its basename.
2. The sorted list of schema ids equals a pinned array.
3. Object.keys(CALL_ANSWER_SCHEMA) equals the 15 frozen call names in order; every non-null value names a schema.
4. Every non-null PHASE_INFO[phase].schema names a schema.
5. Every fixture is named after a call with a non-null answer schema and validates against it; every such call has a
   fixture or an entry in FIXTURE_EXCEPTIONS with a reason.
Assert only what is true on main; a mismatch goes into an exceptions object with a comment, never into a change of a
schema or a fixture.
May change: core/tests/contracts.test.mjs (new).
Invariants: I10.
Done when: Check passes; the pull request shows one deliberate failing run (a fixture field set to a wrong type
  locally, failure pasted, reverted); one file changed.
```

### X3 · Golden test for illustration fingerprints

```text
Brief X3 · Golden test for illustration fingerprints
Lane X. Branch claude/x-fingerprints. Start when: X1 has merged.
Goal: add core/tests/fingerprints.test.mjs, which fails if the fingerprint of any kind of illustration (subject,
  backdrop, background tile) would change. Locked videos depend on these fingerprints.
Context:
- phases.mjs exports artStyleOf(dir, channel) -> { style, styleHash, paper, parts } and
  artFingerprint(styleHash, description).
- art() builds the list it asks illustrators for: the items of 6-art-brief.json, then one item per direction backdrop
  named BACKDROP_PREFIX + name whose description starts with the fixed text "BACKDROP, not an object: …", then
  "background-tile" whose description starts with "BACKGROUND PATTERN TILE, not an object. …". The fixed texts are
  inside the fingerprint.
- With VEDEE_LLM=host, ask() writes a ticket and throws HostWaiting (host.mjs); run the phase inside
  hostScope(workFolder, fn). The ticket's `user` text holds the JSON of the items to draw.
  core/tests/art-phase.test.mjs shows how to set up a temporary workspace for art().
Do:
1. Build a temporary project with a fixed 5-direction.json (two backdrops, a background texture) and a fixed
   6-art-brief.json (one vector subject), on the template channel.
2. Run art() under VEDEE_LLM=host in hostScope, catch HostWaiting, read the ticket, parse the items.
3. For each item compute artFingerprint(styleHash, description); compare with a pinned table; pin styleHash too.
4. Pin the sha256 of the two fixed texts as they appear in the descriptions, so a one-character change fails with a
   clear message.
5. Restore every environment variable you set, even on failure.
May change: core/tests/fingerprints.test.mjs (new).
Invariants: I3.
Done when: Check passes; the pull request shows a deliberate failing run (one character changed in the BACKDROP text
  locally, reverted).
```

### K1 · Versions on the host contracts

```text
Brief K1 · version 1 on next --json, host tickets and answers
Lane K. Branch claude/k-contract-versions. Start when: claude/host-cli has merged.
Goal: every contract the host reads or writes carries `version: 1`, without changing any ticket id.
Context: hostAsk/askFingerprint/askId/writeAnswer in core/pipeline/host/host.mjs; `vedee next --json` and
  `vedee answer` in core/cli/. askFingerprint hashes system, user, schema, search, effort and images only.
Do:
1. Add `version: 1` to the root of `next --json`, to each ticket written by hostAsk, and to each answer file written
   by writeAnswer.
2. Readers accept a ticket or answer without `version` (treated as 1) and refuse a version they do not know, with a
   clear message.
3. Do not put `version` into askFingerprint.
May change: core/pipeline/host/host.mjs, core/cli/ (the next and answer commands), their tests.
Invariants: I2, I9.
Done when: e2e passes with the same host ticket ids as before (show them); a test answers a ticket with an answer
  that has no version and it is accepted; an answer with version 2 is refused.
```

### P2 · B5p, the container contract of tableau

```text
Brief P2 · Container pairs for tableau (B5p)
Lane P. Branch claude/p-container-pair. Start when: feat/director-pack has merged. Must merge before 12/12.
Goal: an object of a tableau scene that is a container is drawn as two illustrations, <name>-back and <name>-front,
  and the machine refuses a storyboard that names one without the other.
Context: docs/plan/animation.md (section "Hình": containers are two files, vector only); checkStoryboard and its knownArt;
  artUsage (sizes per scene type, USED_SIZE); CHECK_SINCE for checks that warn on older projects; the draft tableau
  of 2026-11-com-tam is in vedee-studio projects/2026-11-com-tam/work/tableau-draft.json.
Do:
1. A cast entry marked `container: true` requires both <art>-back and <art>-front in knownArt (6-art-brief newArt or
   shared art); check "container-pair", with a new CHECK_SINCE key dated the merge day.
2. artUsage gives tableau objects a size, and tells the illustrator which file is the back and which the front.
3. Record the contract in docs/plan/animation.md, section "Hình".
4. Cases in core/tests/checks.test.mjs: one that must pass, one that must fail (a front without a back).
May change: core/pipeline/phases.mjs (checkStoryboard, artUsage, CHECK_SINCE: one new key), core/tests/checks.test.mjs,
  docs/plan/animation.md.
Invariants: I3, I11.
Done when: the com-tam tableau draft passes `vedee check`; the four finished videos show no new blocking fault;
  independent review "mergeable".
```

### X2 · The contract inventory

```text
Brief X2 · docs/reference/contracts.md, the agent contract inventory
Lane X. Branch claude/x-contracts-doc. Start when: K1 and X1 have merged.
Goal: write docs/reference/contracts.md in Vietnamese (the docs' style: short sentences, tables, English names in backticks),
  describing every contract between Vedee and an agent as it is on main at commit <sha> (name the sha at the top).
Do:
1. One row per call (the 15 frozen names): phase; agent; role (maker or reviewer); where the prompt is built (function,
   then file:line at <sha>); answer schema (from core/tests/contracts.test.mjs); fixture; machine check and number of
   redo rounds; files written and whether they are in inputsOf (core/cli/lock.mjs); what enters askFingerprint; who
   validates the answer; who accepts it.
2. Tables for: next --json, host ticket and answer, vedee answer, vedee submit and manifest.provenance,
   image-request v1, vedee.tools.json, the router (needsOf, route, CALL_ROLES).
3. Sections "Chỗ trùng" and "Chỗ trống": take the lists from docs/archive/contracts-plan.md §2, check every item against the
   code, drop or correct what is no longer true.
4. State that the 15 call names are frozen and why.
Describe what is, not plans (docs/archive/contracts-plan.md has those).
May change: docs/reference/contracts.md (new), docs/README.md (one line).
Done when: every citation is right at <sha> (the coordinator checks a sample of ten); 15 calls present.
```

### X5 · Golden prompts

```text
Brief X5 · Golden prompts for every call
Lane X. Branch claude/x-golden-prompts. Start when: K1 and feat/director-pack have merged.
Goal: a test that fails whenever the text sent to a model for any call changes, so later refactoring can prove it
  changes no prompt.
Context: with VEDEE_LLM=host every ask() writes a ticket { id, call, system, user, schema, search, effort, images }
  and throws HostWaiting; core/tests/fake-host.mjs answers tickets from core/pipeline/test-fixtures by call name;
  core/tests/e2e-workspace.mjs and core/tests/host-cli.test.mjs drive whole projects this way.
Do:
1. core/tests/prompts.golden.test.mjs drives a fixture project through every phase with the fake host, collects every
   ticket, and for each call writes or compares core/tests/golden/asks/<call>[.<n>].txt with system, user,
   sha256 of JSON.stringify(schema), search and effort.
2. UPDATE_GOLDEN=1 rewrites the files; without it the test compares and prints a diff.
3. Values that differ between runs (temporary paths, dates) go through one normalize() function; list each
   replacement in the pull request.
4. Cover all 15 calls; a call the fixtures cannot reach is listed with the reason.
May change: core/tests/prompts.golden.test.mjs, core/tests/golden/asks/* (new).
Invariants: I2, I5.
Done when: npm test passes twice in a row on Ubuntu and Windows; the pull request shows a failing run after changing
  one word of ROLE_CRITERIA locally and one after changing a description in a response schema (both reverted).
```

### P3 · B0, the vector return loop

```text
Brief P3 · B0: redraw on the old drawing, one backdrop prefix, one verdict rule, one raster prompt
Lane P (one line in lane K allowed). Branch claude/p-b0. Start when: X3 and X5 have merged and the Q test has run.
Do not merge while a vedee-studio project is half-way through a run by the host.
Goal: a returned illustration is corrected, not redrawn from nothing; the backdrop name bug cannot recur.
Context: art() and its drawBatch; reviewArt; classifyReview; direction() and its prompt (the example name of a
  backdrop already carries "backdrop-"); BACKDROP_PREFIX; rasterRequests, rasterPrompt and `vedee submit`
  (promptHash). Evidence: docs/archive/contracts-plan.md §2 "Số liệu từ vedee-studio".
Do:
1. B0a. When the director returned an item, the illustrator's item carries `current` (the old SVG after cleanSvg) and
   the instruction to change only what the note asks; add at most two sibling SVGs of the same scene as references.
   Items not returned keep exactly today's prompt.
2. B0b. Fix the example in the direction prompt; direction() strips a leading "backdrop-" from each backdrop name
   before writing; check "backdrop-name" with a new CHECK_SINCE key dated the merge day; one function orderedArt(dir)
   gives art() and reviewArt the same order list, backdrops and tile included.
3. Verdict. classifyReview treats a blocker with fix "none" as a fault of the answer and asks once more.
4. Raster. One function rasterOrderPrompt serves rasterRequests and submit, so promptHash matches the order that was
   issued; rasterRequests fills `usedIn` in the order data without changing the prompt text.
May change: core/pipeline/phases.mjs, core/tests/*, and the line of the submit command in core/cli/ that computes
  promptHash.
Invariants: I2, I3, I5, I11.
Done when: X5 golden is unchanged for every first-round call (only returned items differ, and their golden is
  updated on purpose); X3 is unchanged; vedee check and vedee metrics on the four finished videos show no new
  blocking fault; independent review "mergeable".
```

### K3 · Return limit per illustration

```text
Brief K3 · Count returns per illustration across the whole video
Lane K. Branch claude/k-art-returns. Start when: K1 has merged.
Goal: an illustration is returned at most twice in a video (decision Q7), counting both the art review and the video
  review; a third return goes to review.json `open` instead.
Context: the review step in core/cli/ (artReviewed and the video review loop); review.json and its `open` list.
Do:
1. Keep work/art-returns.json: { <name>: count }.
2. Before returning an item, check the count; at 2, record it in `open` with the note and do not return it.
3. Test with a fake director that always returns the same item.
May change: core/cli/ (review step), core/tests/.
Done when: the item is returned exactly twice and the third note sits in `open`.
```

### M3 · Small contract fixes in lane M

```text
Brief M3 · usedIn in image-request v1; the truth about who accepts sound
Lane M. Branch claude/m-request-fields. Start when: K1 has merged.
Do:
1. image-request.schema.json: add optional `usedIn` (array of strings); `version` stays 1.
2. PHASE_INFO.sound.acceptor becomes "machine"; its deliverable says "số đo; tai chủ kênh ở cổng 3" (decision Q5).
3. docs/guide/provider-guide.md: say the same.
May change: core/schemas/image-request.schema.json, core/pipeline/satellites.mjs (that entry only),
  docs/guide/provider-guide.md, core/tests/satellites.test.mjs.
Invariants: I9.
Done when: a request issued before the change still validates; `vedee next --json` prints acceptor "machine" for sound.
```

### X4 · Descriptive schemas for project files

```text
Brief X4 · Schemas for project files that have none
Lane X. Branch claude/x-file-schemas. Start when: X1 has merged.
Goal: JSON Schemas describing four files projects already contain; not wired into vedee check (K4 does that).
Files: 6-art-brief.json (from newArt, read by art(), rasterRequests(), reviewArt(), checkArtBrief);
  art/manifest.json (art() and vedee submit, with provenance); work/image-requests.json ({ <name>: { fingerprint,
  askedAt, note?, returns? } }); review.json (the review step in core/cli/).
Do: core/schemas/art-brief.schema.json, art-manifest.schema.json, image-requests.schema.json,
  review-file.schema.json, each with $id and title; optional in the code means optional in the schema;
  additionalProperties true unless the code forbids extra keys. Extend contracts.test.mjs: the four ids in the pinned
  list, one passing and one failing sample each.
May change: the four schemas (new), core/tests/contracts.test.mjs.
Done when: npm test passes; a one-off script (not committed) validates every such file of the five vedee-studio
  projects and none is rejected; paste its output.
```

### M1 · Three image capabilities

```text
Brief M1 · image-generation, image-edit, image-reference in registry, router and tools.schema.json
Lane M. Branch claude/m-image-capabilities. Start when: Đ2 has merged and lane M has no other open pull request.
Goal: the router can ask for "edit this picture" or "paint with references", not only "generate".
Context: registry.mjs (CAPABILITIES, providers, default models), router.mjs (needsOf, route, DEFAULT_QUALITY),
  tools.schema.json, router.test.mjs, providers.test.mjs; ADR 0010 section on image capabilities.
Do:
1. CAPABILITIES gains "image-edit" and "image-reference"; openai and google claim all three until a probe says
   otherwise; a workspace's own `image` tools claim only image-generation.
2. needsOf accepts { output: "image", operation: "generate"|"edit", references: n }. Without the capability, edit
   falls back to generate (with a reason), generate falls back to svg.
3. DEFAULT_QUALITY and tools.schema.json gain the two keys, additions only.
4. One passing and one failing case per fallback branch; a vedee.tools.json with only the `image` list still validates.
May change: registry.mjs, router.mjs, core/schemas/tools.schema.json, router.test.mjs, providers.test.mjs.
Done when: Check passes; core/VERSION unchanged.
```

### W3 · H2, before G3

Các brief dưới đây đủ để giao. Điều phối kiểm lại phần "Context" trên `main` khi cửa sổ mở, vì W3 đi sau H1, H2 và
việc tách `phases.mjs`.

```text
Brief H1a · ask() carries agent and phase; call sites pass role and item
Lane H. Branch claude/h-ask-metadata. Start when: X5 has merged.
Do: ask() accepts `agent` and `phase` besides the existing `role` and `item`; they reach the host ticket and the
  router request but never askFingerprint. Every call site in phases.mjs passes role and item explicitly (today they
  fall back to CALL_ROLES).
May change: core/pipeline/llm.mjs, core/pipeline/host/host.mjs, core/pipeline/providers/route-ask.mjs, the call sites in
  phases.mjs (arguments only), tests.
Invariants: I2. Done when: golden (X5) and e2e ticket ids unchanged.
```

```text
Brief P5 · core/roles.json, one table for calls and agents
Lane P (+K, M). Branch claude/p-roles. Start when: H1a has merged.
Do: core/roles.json holds the table of §3.7 and, per call, role, default item and answer schema (§2 "Bảng gốc").
  ROLE_CRITERIA keys, LEAD, CRITERIA_ROLE, PHASE_INFO.maker, SCHEMA_OF, SCHEMA and CALL_ROLES read from it.
May change: core/roles.json (new), phases.mjs, satellites.mjs, route-ask.mjs, core/cli/ (CRITERIA_ROLE, SCHEMA_OF),
  contracts.test.mjs.
Invariants: I2, I5, I10. Done when: a test asserts each call has an agent in roles.json; golden unchanged.
```

```text
Brief X6 · work-order.schema.json
Lane X. Branch claude/x-work-order-schema. Start when: Đ2 has merged.
Do: core/schemas/work-order.schema.json ($id "work-order", title) with the fields of §3.2 and $defs/asset of §3.3;
  `call` is an enum of the 15 names; `role` is maker|reviewer; an edit needs exactly one source
  (contains/minContains/maxContains; this schema is never sent to a model, so such keywords are allowed).
  Tests in contracts.test.mjs: the §3.3 example passes; an edit without a source fails; aspect "wide" fails.
May change: that schema (new), contracts.test.mjs. Done when: npm test passes.
```

```text
Brief P6 · buildOrder and renderOrder
Lane P. Branch claude/p-orders. Start when: P5 and X6 have merged; together with the split of phases.mjs.
Do: core/pipeline/orders.mjs: buildOrder(...) returns a work-order v1; renderOrder(order) returns { system, user }
  byte-identical to today's prompt. Every call site builds an order and asks with renderOrder's text. The host ticket
  and next --json carry the order (outside askFingerprint).
Invariants: I2, I3, I5. Done when: golden and fingerprints unchanged; every order validates against
  work-order.schema.json in tests; e2e passes; independent review "mergeable".
```

```text
Brief P7 · makeChecked
Lane P. Branch claude/p-make-checked. Start when: P6 has merged.
Do: one helper runs make → check → redo with the problems, replacing the five loops of script, direction,
  storyboard, art and sound. Rounds stay as they are: script, art, sound redo once; direction, storyboard twice.
Done when: golden unchanged; a test drives each loop with a fake answer that fails once.
```

```text
Brief K5 · submission v1 and the ledger work/asks.json
Lane K (+M). Branch claude/k-submissions. Start when: P6 and K1 have merged.
Do: core/schemas/submission.schema.json (§3.4); ask() results, `vedee answer` and `vedee submit` each append a
  submission to work/asks.json; `next --json` v2 adds orders[] and drops asks[] and items[].requests (no reader outside Vedee remains), with
  core/cli/, its tests and docs/guide/host-guide.md updated in the same pull request; next and submit validate against
  their schemas; the router reads history (who made which item) from the ledger.
Invariants: I2, I9. Done when: one e2e round leaves a valid record for an answer and for a submit; a submit that breaks
  the schema is refused.
```

```text
Brief P8 · core/kinds.json (ADR 0009 B1)
Lane P (+X). Branch claude/p-kinds. Start when: P6 and X3 have merged.
Do: core/kinds.json with the kinds of §3.8; art() and reviewArt read kind, canvas and the fixed BACKDROP/TILE texts
  from it instead of name prefixes and the MORPH_SILHOUETTE string. Move the fixed texts byte for byte.
Invariants: I3. Done when: X3 passes without editing its pinned table; golden unchanged.
```

```text
Brief P9 · One verdict shape and a trace from scene to picture
Lane P (+K). Branch claude/p-verdicts. Start when: P6 has merged.
Do: review-art gains severity; review-video gains art[] naming the pictures a scene note is about, replacing the
  note.includes match; the trace scene → picture is written to work/art-trace.json (never to 6-art-brief.json, I4).
  This changes response schemas: update golden on purpose.
Done when: a note about "bat-pho" no longer returns "bat-pho-bo"; a note about a backdrop reaches that backdrop;
  independent review "mergeable".
```

```text
Brief H1b · One source for text models and one reader of vedee.tools.json
Lane H (+M). Branch claude/h-one-source. Start when: H1a has merged.
Do: llm.mjs takes its model names from registry.mjs (modelFor); loadImageTools and workspaceBackend read through
  readToolsConfig. Check first what #73 already moved into the anthropic adapter.
Done when: no model name outside registry.mjs in core/pipeline; e2e ticket ids unchanged.
```

```text
Brief M2 · Image adapters for OpenAI and Google take the asset block
Lane M. Branch claude/m-image-adapters. Start when: M1 and X6 have merged. Part of lane M's image providers (H2–H3).
Do: paint(entry, asset, ctx) -> { bytes, format, model, usage } in core/pipeline/providers/; OpenAI generate via
  images/generations, edit and reference via images/edits; Google via generateContent with inline image parts, never
  Imagen for edit. Sources and references come from asset.images by role. A multipart helper in http.mjs keeps the
  rule that no credential appears in an error. A probe per adapter runs only with `vedee doctor --probe`.
Invariants: I13. Done when: tests with a fake fetch check request bodies and error classes (401, 429, 404); no phase
  calls paint() yet.
```

```text
Brief P10 · art() through the router, edit for returned raster pictures
Lane P (+M, K). Branch claude/p-art-routed. Start when: K5 and M2 have merged.
Do: art() asks route() who paints each raster item; the order's asset block has operation "edit" with the current
  picture as source when the director returned it; the work order with its asset block replaces image-request v1
  (schema, rasterRequests, vedee submit and their tests in the same pull request).
Invariants: I3, I9. Done when: on a test project one raster picture is painted through an API, returned, and fixed by
  an edit; the ledger records model, source sha and usage; no locked video needs migrating; independent review
  "mergeable".
```

```text
Brief K4 · since.json, and vedee check validates more files
Lane K (+X). Branch claude/k-since. Start when: X4 has merged.
Do: core/schemas/since.json lists required fields added later, per schema, with the core version; it replaces the
  addedLater regex. allProblems validates brief, angles, research, verification, sfx and 6-art-brief too; a project
  created before the merge day only gets warnings (decision Q9).
Invariants: I11. Done when: the set of blocking faults on the five vedee-studio projects is identical before and
  after (paste both); independent review "mergeable".
```

```text
Brief P11 · Machine checks for the music
Lane P. Branch claude/p-music-checks. Start when: W3 has started.
Do: checks "music-motif" (the first bar's motif returns), "loop-closure" (the last bar leads back to the first) and
  "register" (the melody stays clear of the voice's range), each with a new CHECK_SINCE key and cases that pass and
  fail. They replace a listening reviewer (decision Q5).
Invariants: I11. Done when: music.json of the five projects passes or only warns; independent review "mergeable".
```

## 10. Rủi ro và điểm dừng

| Rủi ro | Cách giữ |
|---|---|
| Việc chuẩn hoá chen vào đường găng | Đóng băng (Đ1). Điểm dừng 05/12 và 12/12 |
| Đổi chữ prompt làm đổi ticket id và hành vi bài kiểm tra Q đang đo | Golden X5; coi là đổi prompt (I5); không gộp khi có dự án chạy dở bằng chủ nhà |
| Vân tay hình đổi làm video đã khoá thành cũ | X3 có trước P3 và mọi việc chạm `art()` |
| `main` đổi nhanh làm brief sai bối cảnh | Mỗi brief có "Start when" và bắt đầu bằng kiểm lại bối cảnh; điều phối kiểm trước khi giao |
| Ba PR W3 nối tiếp (P6, K5, P10) cùng chạm `rasterRequests` | Đi đúng thứ tự W3 |
| Review quá tải | Cột "Review" chỉ "có" ở việc đổi prompt, schema trả lời, check, luật; tối đa 5 PR mở |
| `main` đỏ sau một lần gộp | Hoàn tác trong 30 phút |

## 11. Quyết định đã chốt

Chủ kênh trả lời ngày 28/11/2026 và giao các câu còn lại cho điều phối chốt theo bối cảnh.

| # | Câu hỏi | Quyết định | Ai |
|---|---|---|---|
| Q1 | Kế hoạch và làn X · Hợp đồng | Duyệt | chủ kênh |
| Q3 | Tên phông cảnh cơm tấm | Giữ `backdrop-backdrop-*`; sửa tận gốc cho dự án mới ở P3 | chủ kênh |
| Q4 | ADR 0009 và ADR 0010 | Hướng đã duyệt cùng Q1; Đ2 sửa số liệu, viết ADR 0010, ghi "đã duyệt" | điều phối |
| Q5 | Nghiệm thu tiếng | Chỉ máy kiểm và tai chủ kênh ở cổng 3; không làm `reviewSound` (M3, P11) | chủ kênh |
| Q6 | Chữ trong ảnh | Luật nền L-016, `check: null` (L1) | chủ kênh |
| Q7 | Giới hạn trả lại | Mỗi hình tối đa 2 lần trong cả video (K3) | điều phối |
| Q8 | `next --json` v1 | Thay thẳng bằng v2 ở K5, không phát song song (Muse đã gỡ) | chủ kênh |
| Q9 | `vedee check` kiểm thêm file | Dự án tạo trước ngày gộp chỉ bị cảnh báo (K4) | điều phối |
| Q10 | Lên 0.3 | Không; chỉ thêm trường tới tag G | điều phối |
| Q12 | Ngân sách API ảnh | Không đặt; provider qua probe là dùng được | chủ kênh |
| Q13 | Provider khác duyệt vai chữ (D11) | Để tới H3, khi sổ đã ghi provider cho từng hạng mục | điều phối |
| Q14 | Muse | Gỡ ngay (S1): chưa triển khai, chưa nộp ảnh nào | chủ kênh |
| Q15 | Nhánh cũ | Xoá nhánh đã nằm hết trong `main`; hỏi người mở các nhánh khác | điều phối |
| Q16 | Mức của phiên review | Thợ: Sonnet 5.5 medium; review việc có cột "Review" là "có": mức cao hơn | điều phối |
| Q17 | Phông cảnh raster 9:16 | P1 giữ vector; raster `tall` mở sau P10 | điều phối |
