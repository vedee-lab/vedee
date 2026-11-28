# Kế hoạch chuẩn hoá hợp đồng của các tác nhân

Trạng thái: đã duyệt (28/11/2026, chủ kênh: Q1, Q2, Q3, Q5, Q6, Q12; các câu còn lại chốt theo đề xuất, mục 10).
Kế hoạch này xếp việc chuẩn hoá vào [roadmap.md](roadmap.md) mà không dời mục tiêu 19/12 (cổng Q, cổng P1, H1). Nó thực
hiện hướng của [ADR 0009](adr/0009-asset-kinds-and-one-work-order.md) và của ADR 0010 sẽ viết (Đ2).

Chi tiết chỉ viết cho việc gần (W0–W2). Việc ở W3 trở đi chỉ ghi tên và điều kiện; brief của chúng viết khi cửa sổ mở,
trên code lúc đó. Số dòng trong tài liệu lấy theo `origin/main` 0f3d1ab và sẽ lệch dần; tìm theo tên hàm trước.

## 1. Mục tiêu và phạm vi

### Mục tiêu

1. Mọi vai nhận việc qua một phong bì đầu vào là `work-order` v1. Mọi người làm (Claude qua `ask`, chủ nhà, vệ tinh,
   ChatGPT) nộp qua một phong bì đầu ra là `submission` v1. Mọi bước nghiệm thu trả về cùng một hình dạng phán quyết.
   Có một sổ ghi ai đã làm hạng mục nào.
2. Hình và tiếng của video đi qua một danh mục loại tài sản (`core/kinds.json`, ADR 0009). Phiếu tài sản là
   `work-order` cộng thêm khối `asset`, không phải một hợp đồng thứ ba.
3. Mọi hợp đồng có `version` và có máy kiểm: schema trong `core/schemas/`, test trong `core/tests/`.
4. Có đường giao việc an toàn. Phiên Claude điều phối giao việc cho các phiên Claude thợ. Việc thuần (tài liệu, test,
   schema mô tả, logic router, adapter chưa nối vào pha) giao ChatGPT.
5. Giữ nguyên ba điều: mục tiêu 19/12; chỉ một tag dời `picture` (mốc Q); 4 video đã khoá không phải vẽ lại, không
   phải migrate.

### Không làm

- Không thêm, sửa hay bỏ luật trong kế hoạch này. Đề xuất luật đi thành PR riêng, chủ kênh gộp.
- Không thêm vai, không thêm cổng duyệt.
- Không đổi tên `call` (`brief`, `angle.notes`, …, `review-video`). Đó là khoá của fixture và của chủ nhà giả.
- Không đổi chữ prompt trước khi có test golden (X5). Bước bọc đầu tiên phải cho ra prompt giống hệt từng byte.
- Từ tài liệu đề xuất của chủ kênh, không lấy: `asset_type` marketing/logo/infographic, chữ trong ảnh, nền trong suốt,
  5 tỷ lệ khung. Chỉ dùng `square` và `tall`.
- Không dùng tên model chưa qua probe (GPT-Image-2.6, Nano Banana 2.1) làm mặc định.
- Không lên kỷ nguyên 0.3. File dự án chỉ được thêm trường cho tới tag G, trừ khi chủ kênh quyết khác (Q10).
- Không gỡ `image-request` v1 và Muse trước tag G.
- Không đặt ngân sách API. Một provider ảnh chỉ cần qua probe là dùng được (chủ kênh, Q12). Probe chỉ chạy bằng
  `vedee doctor --probe`, không chạy trong CI.
- Không giao ra ngoài những việc sau: luật, `CHECK_SINCE`, `STRUCTURAL_CHECKS`, renderer, prompt của các vai, những gì
  `vedee check` chặn, việc gộp, tag hay Release, và cổng duyệt.

## 2. Hiện trạng: bản kiểm kê hợp đồng

| # | Hợp đồng | File, hàm | Đầu vào | Đầu ra | Ai đọc, ai ghi | Vào vân tay hay lock | Vấn đề |
|---|---|---|---|---|---|---|---|
| 1 | Lần hỏi | `ask()` trong `core/pipeline/llm.mjs` | `{call, system, user, schema, search, effort, images}` | `{text, data, urls, usage}` | 15 call trong `phases.mjs` | Prompt và schema vào `askFingerprint` (chủ nhà). Lock không băm prompt | Không mang `phase`, `role`, `item`, nên router không áp được D11 |
| 2 | Phiếu giao việc văn xuôi | `workOrder`, `ROLE_CRITERIA`, `criteriaFor`, `LEAD` (`phases.mjs:120-145`) | thư mục dự án, khoá tiêu chí, `acceptance` của `5-direction.json` | khối chữ "WORK ORDER … Role: art" | research, script, storyboard, art, sound | Nằm trong prompt, nên vào `askFingerprint` | In khoá tiêu chí (`art`) thay cho tên vai (`illustrator`). Brief, angle, verify, direction và 3 review không có phiếu |
| 3 | Luật gửi tác nhân | `lawsFor` (văn xuôi `{id, rule, why}`), `rasterRequests` (`{id, rule}`), `next --json` (`{id, rule, check}`) | `laws.json` hai lớp | 3 hình dạng | pha, CLI | Nằm trong prompt | Một nguồn cho ra ba hình dạng |
| 4 | Schema trả lời | `core/schemas/{brief, angles, research, verification, script, review-script, storyboard-draft, direction, art, sound, review-art, review-video}` | — | `data` | `ask`, câu trả lời của chủ nhà | Gửi nguyên văn cho mô hình (chỉ bỏ `$id`), nên vào `askFingerprint` | Có 3 hình dạng phán quyết. `review-video` cho phép `blocker` đi kèm `fix: none` (hủ tiếu có 2 lần). `review-art` không có `severity` |
| 5 | `PHASE_INFO` | `core/pipeline/satellites.mjs:24-37` | — | maker, acceptor, schema, needs của từng pha | `next`, `doctor`, hướng dẫn vệ tinh | Không | `schema` là schema của file dự án, không phải của câu trả lời (storyboard so với storyboard-draft; music so với sound). `sound.acceptor: "director"` nhưng không ai nghiệm thu tiếng |
| 6 | Phiếu ảnh raster `image-request` v1 | `image-request.schema.json`, `rasterRequests`, `rasterPrompt` | `6-art-brief.json` (`medium: raster`) | `{version: 1, kind: subject, aspect: square, prompt, references: [], laws}` | `next --json`, vệ tinh (Muse) | Giờ chờ tính theo `artFingerprint` | Không có `usedIn`. Chỉ có `square`. `references` luôn rỗng. Không runtime nào validate theo schema này. Cơm tấm đang có 2 phiếu mở |
| 7 | Phiếu và câu trả lời của chủ nhà | `hostAsk`, `askFingerprint`, `askId`, `writeAnswer` (`core/pipeline/host/host.mjs`) | một lần hỏi | ticket, `answers/<id>.json` | agent chủ nhà, `vedee answer` (nhánh `host-cli`) | id = call cộng 12 ký tự hex của băm system+user+schema+search+effort+images | Không có `version`, `role`, `phase`, `item`. Đổi một chữ prompt là ra id mới |
| 8 | `vedee next --json` | `core/cli/vedee.mjs` | trạng thái dự án | `{project, channel, core, guide, finished, items[]}`; `host-cli` thêm `asks[]` | vệ tinh, chủ nhà | Không | Không có `version`. Sau `host-cli` có hai danh sách việc khác hình dạng |
| 9 | `vedee submit` | `submit` trong `vedee.mjs` | `art/<name>` raster | `manifest.provenance {provider, model, promptHash, references: []}`, `work/submit.json` | vệ tinh | Ảnh vào lock qua `dirHash` của `art/` | Không có `version`. `promptHash` tính từ prompt không có ghi chú của đạo diễn, nên lệch với phiếu đã phát. Chỉ nhận raster |
| 10 | File dự án do pha ghi | `6-art-brief.json`, `art/manifest.json`, `music.json`, `sfx.json`, `review.json`, `work/review-*.json`, `work/image-requests.json` | — | — | pha, CLI | `6-art-brief.json` và `5-direction.json` nằm trong `inputsOf` | Bốn file `6-art-brief`, `manifest`, `review.json`, `image-requests` chưa có schema |
| 11 | `vedee check` | `allProblems` (`vedee.mjs`), `validateFile` (`core/cli/context.mjs`) | file dự án | lỗi chặn, cảnh báo | mọi người, trước khi render | — | Chỉ validate project, channel, script, storyboard, direction, music, laws. Trường thêm sau được miễn bằng regex `addedLater` (`vedee.mjs:220`) |
| 12 | Lock | `inputsOf` trong `core/cli/lock.mjs` | byte của file | `project.lock.json` | CLI | Chính nó | Băm file, không băm prompt. Sửa `5-direction.json` làm storyboard, art và sound thành cũ |
| 13 | Vân tay hình | `artStyleOf`, `artFingerprint` (`phases.mjs:1673-1687`) | artStyle, palette, concept và `description` | 12 ký tự hex | art, `rasterRequests`, submit | `lock.art` | Văn bản mẫu BACKDROP và TILE (trong `art()`) nằm trong `description`. Tính lại từ file khớp 64/64 mục ở 4 video đã khoá |
| 14 | `vedee.tools.json` | `tools.schema.json`, `readToolsConfig` (`providers/config.mjs`), `loadImageTools` (`imagegen.mjs`), `workspaceBackend` (`llm.mjs`) | — | providers, routing, image, llm | doctor, art, llm | Không | Gốc schema đặt `additionalProperties: false` nhưng không khai `llm`. #71 (đã gộp) đọc `llm`, nên `vedee doctor` báo lỗi ở đúng workspace chọn chủ nhà. Có 3 người đọc file, 2 trong số đó bỏ qua schema |
| 15 | Router | `route`, `needsOf` (`providers/router.mjs`), `registry.mjs` | `{call, phase, role, item, needs}` | provider | ngoài test chưa ai gọi | — | Chỉ có một năng lực ảnh `image-generation`. Không call site nào truyền `phase`, `role`, `item`. `history.apiImages` và `spentUsd` không ai ghi |
| 16 | Fixture | `core/pipeline/test-fixtures/<call>.json`, `core/tests/fake-host.mjs` | tên call | `data` | e2e, test | — | Fixture khoá theo tên call, nên tên call phải đóng băng |

### Bảng gốc: call và schema trả lời

Mã nguồn hiện giữ bảng này ở năm chỗ: `SCHEMA` (đầu `phases.mjs`), các chỗ đọc thẳng file (verification,
review-script, storyboard-draft, direction, sound), `SCHEMA_OF` (`vedee.mjs`), `PHASE_INFO.schema` và `CRITERIA_ROLE`.
Bảng dưới đây là bản đúng. Test X1 ghim nó.

| call | schema trả lời | vai | thế đứng |
|---|---|---|---|
| `brief` | `brief` | strategist | làm |
| `angle.notes` | không có (văn bản) | strategist | làm |
| `angle` | `angles` | strategist | làm |
| `research.notes` | không có (văn bản, có tìm kiếm) | researcher | làm |
| `research` | `research` | researcher | làm |
| `script` | `script` | scriptwriter | làm |
| `verify.notes` | không có (văn bản, có tìm kiếm) | editor | duyệt |
| `verification` | `verification` | editor | duyệt |
| `review-script` | `review-script` | editor | duyệt |
| `storyboard` | `storyboard-draft` | scene-designer | làm |
| `direction` | `direction` | director | làm |
| `art` | `art` | illustrator | làm |
| `sound` | `sound` | sound-designer | làm |
| `review-art` | `review-art` | director | duyệt |
| `review-video` | `review-video` | director | duyệt |

### Bốn cách gọi một vai

`PHASE_INFO.maker` (illustrator, scene-designer…), khoá của `ROLE_CRITERIA` (art, storyboard, video), `CRITERIA_ROLE`
trong `vedee.mjs`, và khoá `acceptance` trong `5-direction.json` (storyboard, art, music, sound, video). Bảng
`core/roles.json` (mục 3.7) gom bốn cách này về một.

### Số liệu từ vedee-studio

- Cả 5 dự án không có hình raster nào. Cơm tấm có 2 phiếu raster v1 đang chờ Muse, phát lúc 28/11 07:47.
- Hình vector bị trả lại: `flower-whisk-stick` 3 lần; `faceless-barman`, `hand-holding-short-loaf`, `bat-pho-bo` mỗi
  hình 2 lần. Có 4 trong 13 ghi chú trả lại nhắc tới hình anh em, và 1 ghi chú bảo giữ nguyên một phần.
- `review-video` có 37 lỗi chặn ở 4 video: `fix: storyboard` 25, `art` 6, `code` 4, `none` 2.
- Bánh mì có 3 phông cảnh tên `backdrop-backdrop-…`. Nguyên nhân là ví dụ trong prompt định hướng đã có tiền tố
  (`phases.mjs:1580`), rồi `art()` ghép thêm `BACKDROP_PREFIX` một lần nữa. Cơm tấm cũng đặt tiền tố cho cả 3 phông cảnh
  (`5-direction.json`), nhưng pha art của nó chưa vẽ.
- Ngày tạo dự án: phở và hủ tiếu 26/11, bánh mì và cà phê trứng 27/11, cơm tấm 28/11. Cả 5 dự án cùng kỷ nguyên 0.2.
  Studio đang ghim `#v0.2.27`.

### Nhánh và pull request (chiều 28/11)

- `main` ở 0f3d1ab, core 0.2.34, `picture` 0.2.33. Tag mới nhất là v0.2.27.
- #70, #71 và #72 (làn M, adapter chữ OpenAI và Google, probe chữ) đã gộp.
- Chưa có PR: `claude/host-cli` (trước main 4 commit, sau 39; phần CLI của H1), `claude/motion-strips` (P0b; 1 và
  42), `feat/director-pack` (2 và 111), `claude/kind-franklin-gv63z8` (ADR 0009 nháp; 2 và 24).
- Đã nằm hết trong main: `claude/host-llm-hook`, `docs/lane-n-data-box`. Nhánh cũ: `claude/host-provider` (bản chủ
  nhà thứ hai, không tương thích), `feat/backdrop-layout`, `docs/wsl2-render`, `spike/actors-demo`.
- Repo chưa có `AGENTS.md`. Mục Shipping của `CLAUDE.md` kể 4 làn, còn roadmap kể 8.

## 3. Kiến trúc đích

### 3.1. Toàn cảnh

```
              roles.json   kinds.json   laws.json   5-direction.acceptance
                    \          |            |            /
                     buildOrder(...)  ──►  work-order v1  ──►  renderOrder(order) ──► {system, user}
                                              │                       │
                                              │                 ask() / ticket / next --json
                                              ▼                       ▼
                                   người làm: Claude, chủ nhà, vệ tinh, ChatGPT, provider ảnh
                                              │
                                              ▼
                     vedee answer / vedee submit / ask trả về  ──►  submission v1  ──►  work/asks.json (sổ)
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
| `role`, `lead` | chuỗi | Lấy từ `core/roles.json` |
| `stance` | `make` hoặc `review` | Làm hay duyệt (cho D11) |
| `item` | chuỗi | `art/<name>`, `scene/<id>`, `beat/<id>`, `claim/<id>`, `file/<name>` |
| `round`, `previous` | số; phán quyết hoặc null | Lượt thứ mấy; phán quyết lần trước nếu có |
| `deliverable` | chuỗi | Thứ phải nộp |
| `criteria[]` | chuỗi | `criteriaFor(dir, role)` |
| `laws[]` | `{id, rule, why, check}` | Một hình dạng duy nhất |
| `inputs[]` | `{path, sha256}` | File mà việc này dựa vào |
| `needs` | `{output, vision, search, effort}` | Router đọc từ đây |
| `reply` | `{schema, expects}` | Schema trả lời và lời dặn hình dạng |
| `asset` | khối, chỉ có ở việc tài sản | Xem 3.3 |
| `instructions` | `{system, user}` | Prompt đã dựng, giống từng byte với prompt hiện nay |
| `fingerprint` | chuỗi | `askFingerprint` của `instructions`, `reply.schema`, `needs` và ảnh. Metadata không vào đây |
| `handIn` | `{via: "answer" | "submit" | "ask", ticket}` | Cách nộp |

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
| `usedIn[]` | Cảnh hay beat dùng hình này, tính lúc dựng phiếu từ `artUsage`; không ghi vào `6-art-brief.json` |

Ví dụ: một hình vector bị đạo diễn trả lại và được sửa trên bản cũ (B0a).

```json
{
  "version": 1,
  "id": "art-3f9c1e0a7b21",
  "project": "2026-12-nuoc-mam",
  "phase": "art",
  "call": "art",
  "role": "illustrator",
  "lead": "director",
  "stance": "make",
  "item": "art/rice-bowl-front",
  "round": 2,
  "previous": { "target": "art/rice-bowl-front", "ok": false, "severity": "blocker", "fix": "art", "note": "Vành bát lệch so với rice-bowl-back; giữ nguyên dáng bát." },
  "deliverable": "minh hoạ SVG theo đơn hàng",
  "criteria": ["Recognisable at the size it is used.", "Follows the style brief and palette; looks like one set with the others.", "Nothing touches or leaves the edge of its box."],
  "laws": [{ "id": "L-002", "rule": "…", "why": "…", "check": "no-illustrated-maps" }],
  "inputs": [{ "path": "6-art-brief.json", "sha256": "9d1c…" }, { "path": "5-direction.json", "sha256": "41ab…" }],
  "needs": { "output": "svg", "vision": false, "search": 0, "effort": "high" },
  "reply": { "schema": "art", "expects": "JSON that matches `schema`: { data }" },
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
    "usedIn": ["scene/s7"]
  },
  "instructions": { "system": "…", "user": "WORK ORDER from the director of this video\nRole: art\n…" },
  "fingerprint": "3f9c1e0a7b21d4…",
  "handIn": { "via": "answer", "ticket": "art-3f9c1e0a7b21" }
}
```

### 3.4. Phong bì đầu ra: `submission` v1

Mọi đường nộp ghi cùng một bản ghi: `ask` trả về, `vedee answer`, `vedee submit`, provider ảnh.

```json
{
  "version": 1,
  "order": "art-3f9c1e0a7b21",
  "project": "2026-12-nuoc-mam",
  "item": "art/rice-bowl-front",
  "role": "illustrator",
  "stance": "make",
  "by": { "provider": "host", "access": "subscription", "model": "claude-opus-5-5", "declared": true },
  "via": "answer",
  "files": [{ "path": "art/rice-bowl-front.svg", "sha256": "77e2…" }],
  "promptHash": "a91f…",
  "images": { "sources": [{ "item": "art/rice-bowl-front", "sha256": "c0ff…" }], "references": [{ "item": "art/rice-bowl-back", "sha256": "be11…" }] },
  "usage": { "input": 0, "output": 0, "searches": 0, "images": 0, "usd": null },
  "check": { "ok": true, "problems": [] },
  "at": "2026-12-22T09:14:00Z"
}
```

### 3.5. Phán quyết chung

Ba hình dạng phán quyết hiện có quy về một: `{target, ok, severity, fix, note}`. `severity` và `fix` giữ đúng các giá
trị `review-video` đang dùng. Quy tắc "`blocker` thì `fix` không được là `none`" được kiểm bằng code (`classifyReview`,
hỏi lại một lần), không kiểm bằng `if/then` trong schema. Lý do: schema được gửi cho mô hình và nằm trong
`askFingerprint`. Schema trả lời chỉ đổi theo đường đổi prompt (mục 4, I5).

### 3.6. Một sổ duy nhất

Sổ là `work/asks.json`, đúng tên [host-mode.md](host-mode.md) đã hứa cho H3. Mỗi mục trong sổ là một bản ghi
`submission` v1. Kế hoạch không tạo thêm `orders.json` hay `submissions.json`. Các nguồn sau đều suy ra từ sổ:
`manifest.provenance`, `history` của router (người đã làm, `apiImages`, `spentUsd`), và báo cáo chi phí.

### 3.7. `core/roles.json`

| `id` | `lead` | khoá tiêu chí | khoá `acceptance` | call |
|---|---|---|---|---|
| `strategist` | `editor` | — | — | brief, angle.notes, angle |
| `researcher` | `editor` | `research` | — | research.notes, research |
| `editor` | — | — | — | verify.notes, verification, review-script |
| `scriptwriter` | `editor` | `script` | — | script |
| `director` | — | `video` (khi duyệt) | `video` | direction, review-art, review-video |
| `scene-designer` | `director` | `storyboard` | `storyboard` | storyboard |
| `illustrator` | `director` | `art` | `art` | art |
| `sound-designer` | `director` | `sound` | `music`, `sound` | sound |

`ROLE_CRITERIA`, `LEAD`, `CRITERIA_ROLE` và `PHASE_INFO.maker` đều đọc từ bảng này. Chữ "Role: art" trong prompt giữ
nguyên cho tới khi có một PR đổi prompt riêng.

### 3.8. Danh mục loại tài sản `core/kinds.json` (ADR 0009)

| `kind` | Ai đặt | medium | Tên | Khung | Máy kiểm | Nghiệm thu | Vân tay |
|---|---|---|---|---|---|---|---|
| `subject` | dựng cảnh (`newArt`) | vector, raster | kebab tự do | 400×400; raster `square` | `checkSvg`, `checkRasterImage` | đạo diễn | `description` |
| `backdrop` | đạo diễn (`backdrops`) | vector (raster `tall`: Q17) | core thêm tiền tố `backdrop-` | 1080×1920 | `checkSvg` | đạo diễn | mẫu BACKDROP cộng `description`, giữ đúng từng byte |
| `background-tile` | đạo diễn (`background.texture`) | vector | `background-tile` | 400×400, lặp liền mạch | `checkSvg` | đạo diễn | mẫu TILE cộng `texture` |
| `morph-silhouette` | dựng cảnh, qua kiểu cảnh | vector | kebab tự do | 400×400 | `checkSilhouette` | đạo diễn | `description` |
| `container-back`, `container-front` | dựng cảnh (`cast` của `tableau`) | vector | `<tên>-back`, `<tên>-front` | 400×400 | `container-pair` (P2) | đạo diễn | `description` |
| `music` | sound-designer | `music.json` | — | — | `checkMusic`, L-012, các check ở P11 | máy, tai chủ kênh ở cổng 3 | không |
| `sfx` | sound-designer | `sfx.json` | — | — | `checkMusic` | máy | không |

Sau tag G chỉ thêm loại mới vào bảng, không đổi hình dạng phiếu.

### 3.9. Version và tương thích

| Thứ | Quy tắc |
|---|---|
| Phong bì (`work-order`, `submission`, `next --json`, ticket, answer, `image-request`) | `version` là số nguyên. Bên ghi ghi bản N. Bên đọc nhận cả N và N-1 cho tới tag G. Trong v1 chỉ được thêm trường tuỳ chọn |
| File dự án | Kỷ nguyên theo `project.core` major.minor. Cho tới tag G chỉ thêm trường. Trường bắt buộc thêm sau ghi vào `core/schemas/since.json` (K4), thay cho regex `addedLater` |
| Schema trả lời | Là một phần của prompt. Không thêm `x-since`, `if/then`, `allOf` hay `oneOf`. Muốn đổi thì cập nhật golden và có review độc lập |
| Tên `call` | Đóng băng |
| `vedee.tools.json` | Chỉ thêm. Tin nhắn tag nói rõ: workspace cài tag cũ sẽ từ chối khoá mới |
| `next --json` | v2 có `orders[]`. `asks[]` và `items[].requests` (v1) vẫn phát song song cho tới tag G |

## 4. Nguyên tắc bất biến

| # | Nguyên tắc | Ai giữ |
|---|---|---|
| I1 | Luật đứng trên mọi phiếu. Phong bì chở luật, không quyết luật. Kế hoạch này không đổi luật | review độc lập, guard |
| I2 | Đầu vào của `askFingerprint` cố định: system, user, schema, search, effort, ảnh. Metadata của phong bì (`version`, `role`, `phase`, `item`, `order`, `usage`) không bao giờ vào đó | test ticket id e2e không đổi; X5 |
| I3 | `artFingerprint` = `styleHash|description`. Provider, model, sha ảnh nguồn và ảnh tham chiếu không vào đó. Văn bản mẫu BACKDROP/TILE giữ đúng từng byte khi chuyển chỗ | X3 |
| I4 | Không ghi dữ liệu suy ra (`usedIn`, `trace`) vào file nằm trong `inputsOf`. Tính lúc dựng phiếu, hoặc ghi vào `work/` | review |
| I5 | Bước bọc đầu tiên cho prompt giống từng byte. PR nào làm golden đổi thì là PR đổi prompt của một vai: cần review độc lập, chạy `vedee check` và `vedee metrics` trên 4 video, và không gộp khi có dự án đang chạy dở bằng chủ nhà | X5, điều phối |
| I6 | Chủ kênh chỉ duyệt ba cổng. Không thêm bước chờ chủ kênh. Vệ tinh và ChatGPT không bao giờ chạy `vedee approve` | `AGENTS.md`, guard |
| I7 | Người làm không tự duyệt: D11 (người duyệt khác người làm khi có từ hai provider). PR ngoài do một phiên Claude không viết brief review. Người viết brief không review | điều phối |
| I8 | Trước tag G, chỉ tag mốc Q được dời `picture`. Các bước chuẩn hoá không nâng `picture` | `vedee stamp`, điều phối |
| I9 | Bên đọc cũ (Muse, `image-request` v1) còn chạy được cho tới tag G | test N-1 |
| I10 | Tên `call` đóng băng | X1 |
| I11 | Tập lỗi chặn của `vedee check` chỉ đổi qua phiên Claude thợ, có review độc lập, có chạy trên 5 dự án studio. Check mới đi bằng key `CHECK_SINCE` mới mang ngày gộp (sau 28/11). Không sửa key cũ | guard |
| I12 | Mỗi file có một làn chủ. Tối đa 5 PR mở, mỗi làn một PR. Mỗi lúc chỉ một PR ngoài | điều phối |
| I13 | Không ghi credential ra bất cứ đâu. Không chạy probe trong CI | test adapter, brief |

## 5. Lộ trình theo cửa sổ thời gian

| Cửa sổ | Bắt đầu khi | Việc | Ràng buộc |
|---|---|---|---|
| W0 · Ngay | 28/11 | Đ1, Đ2, Đ3, M0, K1, K2, P1, N1, S2, L1, X1, X3 | Không chạm `phases.mjs`, `satellites.mjs`, `host/`, `llm.mjs`, `core/cli/` ngoài các nhánh đường găng đang có |
| W1 · Sau H1 | `host-cli` và `director-pack` đã gộp | P2 (B5p, gộp trước 12/12), P4 (guard), X2, X5 | Năng lực review dành trước cho Q, H1, P1 |
| W2 · Sau bài kiểm tra Q | rubric Q đã chạy trên tag mốc Q | P3 (B0), K3, M3, X4, M1 | B0 đổi prompt, nên không gộp khi có dự án đang chạy dở bằng chủ nhà |
| W3 · H2, trước G3 | sau 19/12 | Phong bì và sổ, `kinds.json`, router nối vào pha, adapter ảnh, tag hợp đồng (mục 6, "Sau W2") | Brief viết khi cửa sổ mở |
| W4 · Sau G | tag G | Gỡ v1; sau đó chỉ thêm loại vào `kinds.json` | — |

### Giữ mốc 19/12

- **Đường găng**: `motion-strips` (K, P0b), `host-cli` (K, H1), `director-pack` (P), rồi B5p (P). Trước khi các việc
  này gộp, không PR chuẩn hoá nào được chạm file của chúng.
- **Trước 19/12, Codex chỉ nhận việc thêm file mới** (X1, X3, X2, X5), chỉ trong làn X, mỗi lúc một PR.
- **Điểm dừng 05/12**: nếu tới ngày này `host-cli` hoặc `motion-strips` chưa gộp, làn X dừng nhận việc mới và mọi
  lượt review dồn cho đường găng.
- **Điểm dừng 12/12**: nếu B5p chưa gộp, B0 (P3) lùi sang sau 19/12.
- Studio cài Vedee theo tag. B5p phải nằm trong tag mà cơm tấm cài cho P1: tag mốc Q nếu kịp, nếu không thì studio ghim
  commit theo quy tắc của `CLAUDE.md`.

## 6. Bảng việc

Người thực thi: **ĐP** = Claude điều phối, **Thợ** = Claude thợ, **GPT** = ChatGPT/Codex, **Chủ** = chủ kênh.
Cột "Gốc" ghi mã đề xuất của hội đồng mà việc này kế thừa.

| id | Việc | Làn | Người | Cửa sổ | Phụ thuộc | Cỡ | Xong khi | Gốc |
|---|---|---|---|---|---|---|---|---|
| Đ1 | Xếp hàng gộp đường găng và đóng băng file nóng (mục 5) | ĐP | ĐP | W0 | — | M | `motion-strips`, `host-cli`, `director-pack` gộp, 4 job Check xanh trên `main` | ops C1 |
| Đ2 | Rebase ADR 0009 lên `main`, sửa các số liệu sai. Viết ADR 0010 (hai phong bì, phán quyết, sổ `work/asks.json`, quy tắc version, bất biến, mục "Năng lực ảnh"). Ghi cả hai "đã duyệt" (Q4) | N | ĐP | W0 | — | S | Hai ADR gộp. ADR 0009 không còn dẫn `satellites.md` như tài liệu hiện hành. `blueprint.md` có một dòng về hai phong bì | contracts C1, ops C2, PRV-3 |
| Đ3 | Sửa `roadmap.md` như mục 5. Thêm phần Hệ quả vào ADR 0007 (PR ngoài, năng lực review, kế hoạch tag) | N | ĐP | W0 | — | S | Roadmap có làn X và các gói | ops C10 |
| Đ4 | Dọn nhánh: xoá `host-llm-hook` và `docs/lane-n-data-box` (đã nằm trong main). Nhánh khác hỏi người mở trước (Q15) | ĐP | ĐP | W0 | — | S | Trên origin chỉ còn một nhánh chủ nhà | PRV-1 |
| M0 | `tools.schema.json` khai `"llm": {"enum": ["cli", "api", "host"]}`; `readToolsConfig` trả về `llm`. Thêm test: `{llm: "host"}` không có problem, `{llm: "gemini"}` có đúng một problem | M | Thợ | W0 | — (#72 đã gộp mà chưa sửa) | S | `vedee doctor` trên workspace có `{"llm": "host"}` không báo problem. Có trong tag mốc Q | PRV-1, ops C1 |
| K1 | Rebase `host-cli` lên `main` (bỏ các commit #71 đã có). Thêm `version: 1` vào gốc `next --json`, vào ticket và vào `answers/<id>.json`, không đưa vào `askFingerprint`. Bên đọc nhận câu trả lời không có `version`. Mở PR | K | Thợ | W0 | K2 gộp | M | Ticket id e2e của chủ nhà giống trước. Có ca test cho câu trả lời không có version | contracts C3 |
| K2 | Mở PR cho `motion-strips` (P0b) | K | Thợ | W0 | — | S | Gộp | ops C1 |
| P1 | Rebase `director-pack` và mở PR | P | Thợ | W0 | — | M | Gộp | ops C1 |
| N1 | `AGENTS.md` (8.2), `docs/external-brief.md`, `.github/pull_request_template.md`. Mục Shipping trong `CLAUDE.md` kể đủ làn R, P, K, H, M, N, C, S, X và quy tắc "chỉ nhận PR ngoài từ nhánh `codex/*` trên chính repo" | N | Thợ | W0 | — | S | Chủ kênh gộp (vì đổi quy tắc vận hành). Một phiên khác review và trả lời "mergeable" | ops C3, PRV-2 |
| S2 | `AGENTS.md` cho vedee-studio, trỏ về `CLAUDE.md` của studio | S | Thợ | W0 | N1 | S | Gộp vào main của studio | ops C3 |
| X1 | `core/tests/contracts.test.mjs` (brief 8.4) | X | GPT | W0 | N1 | S | Một file. CI xanh trên Ubuntu và Windows. Review "mergeable" | PRV-4, contracts C4, ops C6 |
| X3 | `core/tests/fingerprints.test.mjs` (brief 8.5) | X | GPT | W0 | X1 | S | Đổi một ký tự trong mẫu BACKDROP thì test đỏ | contracts C5a, ops C7a |
| P2 | B5p: `container: true` đòi đủ cặp `-back`/`-front` khi duyệt `knownArt`; `artUsage` có cỡ cho `tableau`; check `container-pair` với key `CHECK_SINCE` mới mang ngày gộp, có ca qua và ca hỏng; ghi vào `docs/animation.md` | P | Thợ | W1 | P1 | S | Bản nháp `tableau` của cơm tấm qua `vedee check`. Gộp trước 12/12. Nằm trong tag cơm tấm cài | pipeline B5p |
| P4 | Guard: nhánh `codex/*` gắn nhãn "ngoài"; báo đỏ nếu chạm danh sách cấm (8.2); PR từ fork ghi Summary "coi như cần chủ kênh"; thêm `AGENTS.md` và `CLAUDE.md` vào danh sách sensitive (Q11). Có ca test trong `guard.test.mjs` | P | Thợ | W1 | P2, N1 | S | Chủ kênh gộp. Thử bằng hai nhánh: `codex/` chạm `phases.mjs` thì đỏ, `codex/` chỉ chạm `docs/` thì xanh và có nhãn | ops C4 |
| X2 | `docs/contracts.md` (brief 8.6) | X | GPT | W1 | K1 gộp, X1 | M | Đủ 15 call. Mọi trích dẫn ghi tên hàm kèm SHA commit. Review dò hết | contracts C2, pipeline C1, ops C5 |
| X5 | Golden prompt cho 15 call (brief 8.7) | X | GPT | W1 | K1, P1 gộp | S | Đổi một chữ trong `ROLE_CRITERIA` thì đỏ. Đổi mô tả trong một schema trả lời thì đỏ | contracts C5b, ops C7, pipeline C2 |
| P3 | Gói B0 (làn P, cho phép chạm một dòng làn K). **B0a**: hình bị trả lại thì gửi kèm `current` (SVG cũ đã làm sạch), lời dặn chỉ sửa đúng chỗ ghi chú nói, và tối đa 2 SVG hình anh em làm tham chiếu. **B0b**: sửa ví dụ ở `phases.mjs:1580`; `direction()` cắt tiền tố `backdrop-` trước khi ghi; check `backdrop-name` với key `CHECK_SINCE` mới mang ngày gộp; hàm `orderedArt(dir)` dùng chung cho `art()` và `reviewArt` (đơn hàng có cả phông cảnh và hoạ tiết nền). **Phán quyết**: `classifyReview` coi `blocker` đi kèm `fix: none` là lỗi và hỏi lại một lần. **Raster**: `rasterOrderPrompt` dùng chung cho `rasterRequests` và `submit`, để `promptHash` khớp; `rasterRequests` điền `usedIn` vào dữ liệu phiếu, không đổi chữ prompt | P (+K một dòng) | Thợ | W2 | P1, K1, X3, X5 | M | Prompt lượt đầu của item không bị trả không đổi (X5). Vân tay 4 video không đổi (X3). `vedee check` và `vedee metrics` trên 4 video không có lỗi chặn mới. Review độc lập "mergeable" | B0a, B0b, contracts C6, ops C9 |
| K3 | B0c: `work/art-returns.json` đếm số lần trả lại theo từng hình cho cả video (lượt duyệt hình và lượt duyệt video). Quá 2 lần thì ghi vào `review.json` `open` | K | Thợ | W2 | K1 | S | Đạo diễn giả luôn trả lại: hình bị trả đúng 2 lần, lần thứ 3 nằm trong `open` | B0c |
| M3 | `image-request.schema.json` thêm `usedIn` (string[], tuỳ chọn), vẫn `version: 1`. `PHASE_INFO.sound.acceptor` thành `"machine"`, deliverable ghi "số đo; tai chủ kênh ở cổng 3". Sửa `satellite-guide.md` | M | Thợ | W2 | K1 gộp | S | Phiếu cũ vẫn hợp schema. `vedee next --json` in đúng người nghiệm thu tiếng | B0d, B0x, PRV-10 |
| X4 | Schema mô tả: `art-brief`, `art-manifest`, `image-requests`, `review-file`. Chưa nối vào `vedee check` (brief 8.8) | X | GPT | W2 | X1 | S | Phiên review chạy 4 schema trên 5 dự án studio bằng script tạm, không file thật nào bị từ chối | contracts C4, pipeline C3, ops C6b |
| M1 | Tách năng lực ảnh: `image-generation`, `image-edit`, `image-reference` (brief 8.9) | M | GPT | W2 | Đ2 | S | Có ca lùi edit → generate → svg. `vedee.tools.json` dạng `image[]` cũ vẫn hợp lệ. `core/VERSION` không đổi | PRV-5 |
| L1 | Luật nền mới (Q6): "Hình không chứa chữ; chữ trên màn do ứng dụng dàn", `applies: ["art"]`, `check: null` (nói rõ không có máy kiểm cho raster; vector đã có `checkSvg` cấm `<text>`). Id dưới L-100 mà kênh mẫu chưa dùng. Tag ngay, rồi `vedee check` mọi dự án studio | coordinator | Thợ | W0 | — | S | `npm test` (laws.test.mjs) xanh; chủ kênh gộp; tag; check 5 dự án | Q6 |

### Sau W2 (chỉ ghi tên; brief viết khi tới cửa sổ)

Theo thứ tự, mỗi bước một PR, song song với việc tách `phases.mjs`:

1. **H1a, P5**: `ask()` mang `phase`, `role`, `stance`, `item` (không vào `askFingerprint`); `core/roles.json`.
2. **X6, P6, P7**: `work-order.schema.json`; `buildOrder`/`renderOrder` cho prompt giống từng byte; `makeChecked`.
3. **K5**: `submission` v1, sổ `work/asks.json`, `next --json` v2.
4. **P8, P9**: `core/kinds.json`; phán quyết có `severity`, truy vết cảnh → hình.
5. **H1b, M2a, M2b, P10**: một nguồn cho model; adapter ảnh OpenAI và Google; `art()` đi qua `route()` với `edit`.
6. **K4, P11**: `since.json` thay `addedLater`; check nhạc.
7. **T1**: tag hợp đồng.

## 7. Phiên Claude điều phối giao việc thế nào

### 7.1. Vai của điều phối

- Viết brief, cấp phép chạm file của làn khác, trao lượt gộp, gọi review độc lập, chạy Release.
- Không review chính brief mình viết. Không làm việc của làn thợ, trừ các việc ĐP trong bảng.
- Giữ một bảng theo dõi trong issue #43: mỗi việc có id, nhánh, PR, trạng thái và người review.

### 7.2. Mẫu brief cho phiên Claude thợ

```markdown
# Brief <id> · <tên việc>
Làn: <làn>. Nhánh: claude/<làn>-<chủ đề>. Worktree: git worktree add ../vedee-<chủ đề> -b <nhánh> origin/main
Mục tiêu: <một câu>
Đọc trước: CLAUDE.md, blueprint.md, docs/contracts-plan.md mục <n>, <ADR>
Được sửa: <danh sách file>
Được chạm thêm (điều phối cho phép): <file của làn khác, phạm vi>
Cấm: mọi file khác; luật; CHECK_SINCE (chỉ được thêm key mới mang ngày gộp); STRUCTURAL_CHECKS; .github/workflows/
Bất biến phải giữ: <I2, I3, I5…> (docs/contracts-plan.md mục 4)
Các bước: <1, 2, 3…>
Kiểm: npx tsc && npx eslint core && npm test
      npm run test:e2e (nếu chạm core/cli, core/pipeline, core/workspace)
      npm run test:render (nếu chạm core/renderer)
      vedee check và vedee metrics trên 4 video studio (nếu đổi prompt hoặc check)
Xong khi: <điều kiện đo được>
Nộp: mở PR với "Brief: <id>" trong mô tả, kết quả lệnh kiểm, git diff --name-only. Báo điều phối. Không tự gộp trước lượt.
```

### 7.3. Lượt gộp

Mỗi lúc chỉ một PR có lượt. Khi tới lượt:

1. Thợ rebase lên `main`. Nếu cần thì nâng `core/VERSION` bằng `npm run bump`, rồi sửa đúng dòng của mình trong bảng
   trạng thái của roadmap.
2. Chờ Check chạy trên đúng commit đó.
3. Gộp với head SHA ghim, rồi chờ Check chạy trên `main`.
4. Nếu `main` đỏ: hoàn tác trong vòng 30 phút. Một job đỏ chỉ chạy lại tối đa một lần.

PR ngoài (`codex/*`) không tự rebase được. Điều phối gọi `PUT /repos/vedee-lab/vedee/pulls/{n}/update-branch`, chờ đủ
4 job rồi mới gộp. ChatGPT không bao giờ có lượt nâng VERSION.

Thứ tự đề xuất trước 19/12: M0 → L1 → K2 → K1 → P1 → X1 → X3 → P2 → P4 → X2 → X5. Các PR tài liệu của làn N
(Đ2, Đ3, N1) chen vào giữa bất kỳ lúc nào, vì không đụng file của ai.

### 7.4. Review độc lập

Những PR cần review độc lập: đổi prompt của một vai (cả khi chỉ golden đổi), đổi schema trả lời, đổi tập lỗi chặn của
`vedee check`, đổi renderer, đổi luật hay `CHECK_SINCE`, và mọi PR ngoài.

Người review là một phiên Claude khác, chỉ đọc diff và brief, không đọc kết luận của người làm. Lời giao cho người
review:

```text
Read only the diff of PR #<n> and brief <id> below. Answer "mergeable", or list concrete faults
(file:line, why, a failing case). Check: (1) git diff --name-only is a subset of the brief's files;
(2) invariants <I…> of docs/contracts-plan.md §4 hold; (3) new checks have cases that must pass and
cases that must fail; (4) no test was removed, skipped or weakened; (5) run the brief's "Done when"
yourself. For a prompt or check change, also run vedee check and vedee metrics on the four
vedee-studio videos and state whether any new blocking fault appeared.
```

Một PR qua 2 vòng review vẫn còn lỗi thì giao lại cho Claude thợ làm.

### 7.5. Tag

| Tag | Nội dung | Studio làm gì |
|---|---|---|
| Mốc Q (làn R chủ trì) | dời `picture` một lần; M0, K1 nếu kịp, P1, P2 nếu kịp | `vedee lock` 4 video, `vedee check` mọi dự án |
| Luật L1 | luật nền mới, tag ngay theo `CLAUDE.md` | `vedee check` mọi dự án |
| Mốc P1 hoặc H1 kế tiếp | P3 (B0), K3, M3 | `vedee check` |
| Sau đó | tag hợp đồng cuối W3, tag G | quyết khi tới |

Không tag cho X1–X5 hay cho tài liệu. Tag tạo qua Release workflow trên một commit của `main` có Check xanh.

## 8. Phần giao ChatGPT

### 8.1. Điều kiện

- **Codex nối GitHub** (chủ kênh, Q2). Codex đẩy nhánh `codex/<làn>-<chủ đề>` lên chính `vedee-lab/vedee` và mở PR.
  Token là fine-grained, không có quyền `actions:write` hay `workflows`, để Codex không chạy được Release. Chủ kênh
  tạo token này.
- Chỉ giao việc trong làn X, hoặc làn M khi làn M không có PR mở. Mỗi lúc một PR ngoài. Trước 19/12 chỉ giao việc
  thêm file mới.
- Không giao việc làm đổi một trong bốn thứ: chữ prompt, tập lỗi chặn của `vedee check`, file dự án hay vân tay,
  credential hay chi phí API thật.
- Không giao việc cần nâng `core/VERSION`.
- Mọi PR ngoài phải có review độc lập (7.4) và có đủ 4 job Check xanh. Chỉ điều phối gộp.
- Lỗi review được chuyển về bằng một comment trên PR; Codex đọc được.

### 8.2. `AGENTS.md` (đề xuất nguyên văn)

```markdown
# Agents working on Vedee

This file is for coding agents other than Claude Code (Codex, ChatGPT). Claude Code reads CLAUDE.md.

1. Read CLAUDE.md, blueprint.md, docs/roadmap.md and docs/contracts-plan.md before anything else.
   CLAUDE.md wins whenever this file and it disagree.
2. You work from one brief (docs/external-brief.md is the template). One brief, one branch, one pull request.
3. Branch: `codex/<lane>-<topic>`, pushed to vedee-lab/vedee itself. Never open a pull request from a fork.
4. Change only the files your brief lists. If the work needs another file, stop and say so in the pull request.
5. Never touch, even to fix a typo:
   - core/laws.json, channels/*/laws.json, core/workspace/template/channels/*/laws.json
   - core/channel-defaults.json
   - CHECK_SINCE and STRUCTURAL_CHECKS in core/pipeline/phases.mjs, and any prompt text in that file
   - core/renderer/, remotion.config.ts, core/renderer.stamp.json
   - core/VERSION, package.json, package-lock.json
   - .github/, eslint.config.mjs, core/workspace/restrictions.mjs
   - CLAUDE.md, AGENTS.md
6. Never remove, skip, weaken or mark as todo a test. A test that fails is a finding: report it.
7. Never merge, push to main, create a tag, run the Release workflow, or run `vedee approve`.
8. Before opening the pull request run `npx tsc && npx eslint core && npm test` and paste the result.
   Paste `git diff --name-only origin/main...HEAD` too.
9. Names are English kebab-case; code, comments and prompts are English; user-facing text is Vietnamese.
10. Never write a credential, a key or a token to any file, log or message. Never run a probe that costs money.
11. A Claude session that did not write your brief reviews your pull request against the brief.
    It answers "mergeable" or lists faults; fix only those, on the same branch.
```

### 8.3. Quy trình nhận PR ngoài

1. Điều phối viết brief theo `docs/external-brief.md` (một khối trong 8.4–8.11) và ghi id vào bảng theo dõi.
2. Codex đẩy nhánh và mở PR theo mẫu.
3. Trước khi P4 gộp, người review đối chiếu `git diff --name-only` với brief bằng tay. Sau khi P4 gộp, guard làm việc này.
4. Review độc lập (7.4). Có lỗi thì comment trên PR. Tối đa 2 vòng.
5. Tới lượt: `update-branch`, chờ 4 job, gộp với head SHA ghim, chờ Check trên `main`, sửa dòng trạng thái làn X.

### 8.4. Brief X1 · Test hợp đồng cho schema và fixture

```text
Brief X1 · Contract test for schemas and fixtures
Lane X (contracts). Branch codex/x-contracts-test. One pull request. Do not merge.

Goal: add core/tests/contracts.test.mjs, which pins what is true on main today about core/schemas and the
model-answer fixtures, so a later change to either is deliberate.

Context:
- Tests run with `node --test "core/tests/**/*.test.mjs"` (node:test, node:assert/strict, ES modules).
- core/schemas/*.schema.json holds 20 JSON Schemas. Each has "$id" equal to its file name without
  ".schema.json"; only 2 of them have a "title". Validate with Ajv as core/pipeline/host/host.mjs does:
  `new Ajv({ allErrors: true, strict: false })`; delete "$id" before compiling, as schemaOf in
  core/pipeline/phases.mjs does.
- core/pipeline/satellites.mjs exports PHASE_INFO: per phase { maker, acceptor, deliverable, output, schema,
  needs, satellite }. Its `schema` names a PROJECT FILE schema or is null. It is NOT the schema of the answer.
- core/pipeline/test-fixtures/<call>.json are canned model answers (the `data` itself), looked up by call name
  in ask() (core/pipeline/llm.mjs, VEDEE_LLM_FIXTURES). README.md there is not a fixture.
- The 15 call names are frozen: brief, angle.notes, angle, research.notes, research, script, verify.notes,
  verification, review-script, storyboard, direction, art, sound, review-art, review-video.
- Pin this table in the test as CALL_ANSWER_SCHEMA:
  brief→brief, angle.notes→null, angle→angles, research.notes→null, research→research, script→script,
  verify.notes→null, verification→verification, review-script→review-script, storyboard→storyboard-draft,
  direction→direction, art→art, sound→sound, review-art→review-art, review-video→review-video.

Write these tests:
1. Every core/schemas/*.schema.json parses, compiles, and has $id === its basename. Do not require "title".
2. The sorted list of schema ids equals a pinned array in the test.
3. Object.keys(CALL_ANSWER_SCHEMA) equals the pinned 15 call names; every non-null value names an existing schema.
4. Every non-null PHASE_INFO[phase].schema names an existing schema.
5. Every fixture file is named after a call whose answer schema is non-null and validates against that schema.
   Every such call has a fixture, or is listed in FIXTURE_EXCEPTIONS with a reason string.
Only assert what is true on main. If main differs from this brief, do not change a schema or a fixture: put the
case in an exceptions object with a comment, and say so in the pull request.

Files you may change: core/tests/contracts.test.mjs (new). Nothing else.
Forbidden: everything else (AGENTS.md, rule 5).
Done when: `npx tsc && npx eslint core && npm test` passes; the pull request shows one deliberate failing run
(change a fixture field to a wrong type locally, paste the failure, revert) and `git diff --name-only` lists
one file.
Hand in: push codex/x-contracts-test and open a pull request to main using the template.
```

### 8.5. Brief X3 · Test vàng cho vân tay hình

```text
Brief X3 · Golden test for illustration fingerprints
Lane X. Branch codex/x-fingerprints. One pull request. Do not merge.

Goal: add core/tests/fingerprints.test.mjs, which fails if the fingerprint of any kind of illustration
(subject, backdrop, background tile) would change. Locked videos depend on these fingerprints.

Context:
- core/pipeline/phases.mjs exports artStyleOf(dir, channel) -> { style, styleHash, paper, parts } (styleHash is
  built from the direction's artStyle, palette and concept) and artFingerprint(styleHash, description).
- art({ workspace, dir, channel, artHashes, notes }) builds the list it asks illustrators for: the items of
  6-art-brief.json, then one item per direction backdrop named BACKDROP_PREFIX + name, whose description starts
  with the fixed text "BACKDROP, not an object: …", then "background-tile", whose description starts with
  "BACKGROUND PATTERN TILE, not an object. …". These fixed texts are inside the fingerprint.
- With VEDEE_LLM=host, ask() does not call a model: hostAsk (core/pipeline/host/host.mjs) writes a ticket
  { id, call, fingerprint, system, user, schema, … } into the work folder and throws HostWaiting. Run the phase
  inside hostScope(workFolder, fn). The ticket's `user` text contains the JSON of the items to draw, with their
  descriptions. core/tests/art-phase.test.mjs shows how a test sets up a temporary workspace for art().

Write the test:
1. Build a temporary project with a fixed 5-direction.json (two backdrops, a background texture) and a fixed
   6-art-brief.json (one vector subject). Use the template channel
   (core/workspace/template/channels/example/channel.json via resolveChannel).
2. Run art() under VEDEE_LLM=host in hostScope, catch HostWaiting, read the ticket, parse the items.
3. For each item compute artFingerprint(styleHash, description); compare with a pinned table
   { name: fingerprint }. Also pin styleHash.
4. Pin sha256 of the two fixed texts as they appear in the descriptions (the part before the direction's
   own words), so a one-character change fails with a clear message.
5. Restore every environment variable you set, even on failure.
If something in this brief does not match main, follow main and explain in the pull request.

Files you may change: core/tests/fingerprints.test.mjs (new). Nothing else.
Done when: npm test passes; the pull request shows a deliberate failing run (one character changed in the
BACKDROP text locally, failure pasted, reverted).
Hand in: as in X1.
```

### 8.6. Brief X2 · Bản kiểm kê `docs/contracts.md`

```text
Brief X2 · The agent contract inventory
Lane X. Branch codex/x-contracts-doc. One pull request. Do not merge. Start only after the coordinator says
claude/host-cli has merged.

Goal: write docs/contracts.md, in Vietnamese (the docs' style: short sentences, tables, English names in
backticks), describing every contract between Vedee and an agent as it is on main at commit <sha>.

Content:
1. One row per ask call (the 15 frozen names): phase; role (PHASE_INFO.maker); stance (make or review); where
   the prompt is built (function name, then file:line at <sha>); answer schema (use the table in
   core/tests/contracts.test.mjs, not PHASE_INFO.schema); fixture; machine check and how many redo rounds;
   files written and whether they are in inputsOf (core/cli/lock.mjs); what enters askFingerprint; who
   validates the answer (vedee answer, vedee check, nobody); who accepts it.
2. Tables for the other contracts: vedee next --json, host ticket and answer, vedee answer, vedee submit and
   manifest.provenance, image-request v1, vedee.tools.json, router needsOf/route.
3. Sections "Năm bản đồ tới schema", "Chỗ trùng", "Chỗ trống". Take the list from docs/contracts-plan.md §2
   and check every item against the code; drop or correct what is no longer true.
4. State that the 15 call names are frozen and why (fixtures, fake host).
Cite every place as `functionName` (file:line at <sha>). Do not describe plans; docs/contracts-plan.md does.

Files you may change: docs/contracts.md (new); docs/README.md (one line linking it).
Done when: the reviewer finds no wrong citation at <sha>; 15 calls present; no other file changed.
Hand in: as in X1.
```

### 8.7. Brief X5 · Golden prompt cho mọi call

```text
Brief X5 · Golden prompts
Lane X. Branch codex/x-golden-prompts. One pull request. Do not merge. Start only after claude/host-cli and
feat/director-pack have merged.

Goal: a test that fails whenever the text sent to a model for any call changes, so that refactoring
(work orders, splitting phases.mjs) can prove it changes no prompt.

Context:
- With VEDEE_LLM=host every ask() writes a ticket { id, call, system, user, schema, search, effort, images }
  and throws HostWaiting. core/tests/fake-host.mjs answers tickets from core/pipeline/test-fixtures by call
  name; core/tests/e2e-workspace.mjs and core/tests/host-cli.test.mjs drive whole projects this way.
- The ticket id is a hash of system+user+schema+search+effort+images: a prompt change changes it.

Write:
1. core/tests/prompts.golden.test.mjs: drive a fixture project through every phase with the fake host,
   collect every ticket, and for each call write or compare core/tests/golden/asks/<call>[.<n>].txt containing
   system, user, sha256 of JSON.stringify(schema), search and effort.
2. UPDATE_GOLDEN=1 rewrites the files; without it the test compares and prints a diff on failure.
3. Replace values that differ between runs (temporary paths, dates) with fixed placeholders through one
   normalize() function; list every replacement in the pull request.
4. Cover all 15 calls. If a call cannot be reached with the fixtures, list it with the reason.

Files you may change: core/tests/prompts.golden.test.mjs, core/tests/golden/asks/* (new). Nothing else.
Done when: npm test passes twice in a row; the pull request shows a failing run after changing one word of
ROLE_CRITERIA locally (reverted) and one after changing a description in a response schema (reverted).
Hand in: as in X1.
```

### 8.8. Brief X4 · Schema mô tả cho file dự án

```text
Brief X4 · Descriptive schemas for project files that have none
Lane X. Branch codex/x-file-schemas. One pull request. Do not merge.

Goal: JSON Schemas describing four files projects already contain. They are not wired into vedee check.

Files to describe (read the code that writes and reads each):
- 6-art-brief.json: written by the storyboard phase from newArt (core/schemas/storyboard-draft.schema.json),
  read by art(), rasterRequests(), reviewArt() and checkArtBrief in core/pipeline/phases.mjs.
- art/manifest.json: written by art() and by `vedee submit` (core/cli/vedee.mjs), with provenance.
- work/image-requests.json: { <name>: { fingerprint, askedAt } } written by rasterRequests().
- review.json: written by the review step in core/cli/vedee.mjs.
Each schema gets "$id" (= file name without .schema.json) and "title"; describe what is written today; fields
that are optional in the code are optional in the schema; additionalProperties true unless the code forbids
extra keys.

Write: core/schemas/art-brief.schema.json, art-manifest.schema.json, image-requests.schema.json,
review-file.schema.json; extend core/tests/contracts.test.mjs: add the four ids to the pinned list and validate
sample files built from core/pipeline/test-fixtures and the template workspace (one passing and one failing
case each).
Forbidden: every existing schema, core/cli/, core/pipeline/ and everything in AGENTS.md rule 5.
Done when: npm test passes; the reviewer runs the four schemas on the five vedee-studio projects (outside
the repo) and no real file is rejected.
Hand in: as in X1.
```

### 8.9. Brief M1 · Tách năng lực ảnh

```text
Brief M1 · Three image capabilities in the registry, the router and tools.schema.json
Lane M. Branch codex/m-image-capabilities. One pull request. Do not merge. Start only when the coordinator
says lane M has no open pull request.

Goal: the router can ask for "edit this picture" or "paint with references", not only "generate".

Context: core/pipeline/providers/registry.mjs (CAPABILITIES, providers and default models),
router.mjs (needsOf, route, DEFAULT_QUALITY), core/schemas/tools.schema.json (models propertyNames,
routing.quality), core/tests/router.test.mjs, core/tests/providers.test.mjs. Decision (ADR 0010, "Năng lực
ảnh"): image-generation (text to picture), image-edit (one source picture plus instructions and preserve[]),
image-reference (one or more reference pictures with instructions). Google's Imagen model cannot edit; its
edit/reference model stays null until a probe chooses one.

Do:
1. CAPABILITIES gains "image-edit" and "image-reference". openai and google declare all three; a workspace's
   own image tools (the older `image` list) declare only image-generation.
2. needsOf accepts { output: "image", operation: "generate"|"edit", references: n }. When no provider has
   the capability: edit falls back to generate with { fallback, reason }, generate falls back to svg.
3. DEFAULT_QUALITY and tools.schema.json gain the two keys; additions only.
4. Tests: one passing and one failing case per fallback branch; the vedee.tools.json of a workspace that uses
   only the `image` list still validates.

Files you may change: registry.mjs, router.mjs, core/schemas/tools.schema.json, core/tests/router.test.mjs,
core/tests/providers.test.mjs. Forbidden: core/pipeline/phases.mjs, imagegen.mjs, llm.mjs, core/VERSION and
AGENTS.md rule 5.
Done when: CI's four jobs pass; core/VERSION unchanged; review "mergeable".
Hand in: as in X1.
```

Brief cho X6 (schema `work-order`) và M2b (adapter ảnh) viết khi W3 mở.

## 9. Rủi ro và điểm dừng

| Rủi ro | Cách giữ |
|---|---|
| Việc chuẩn hoá chen vào đường găng | Đóng băng (Đ1). Điểm dừng 05/12 và 12/12 |
| Đổi chữ prompt làm đổi ticket id và hành vi bài kiểm tra Q đang đo | Golden X5; coi là đổi prompt (I5); không gộp khi có dự án chạy dở bằng chủ nhà |
| Vân tay hình đổi làm video đã khoá thành cũ | X3 có trước P3 và mọi việc chạm `art()` |
| Khoá `llm` (#71) làm `vedee doctor` báo lỗi | M0 trước tag mốc Q |
| PR ngoài lọt danh sách cấm | Chỉ nhận nhánh `codex/*` trên chính repo; đối chiếu `git diff --name-only` tay cho tới khi P4 gộp |
| Muse gãy giữa P1 | `next --json` v1 và `image-request` v1 phát song song tới tag G (I9) |
| Review quá tải | Mỗi lúc một PR ngoài; trước 19/12 chỉ làn X |
| `main` đỏ sau một lần gộp | Hoàn tác trong 30 phút |

## 10. Quyết định đã chốt

Chủ kênh trả lời Q1, Q2, Q3, Q5, Q6, Q12 ngày 28/11/2026 và giao các câu còn lại cho điều phối chốt theo bối cảnh.

| # | Câu hỏi | Quyết định | Ai |
|---|---|---|---|
| Q1 | Kế hoạch và làn X · Hợp đồng | Duyệt. X lúc đầu chỉ sở hữu file mới; sau H1 nhận `core/schemas/` trừ `tools.schema.json` và `image-request.schema.json` (ở lại M) | chủ kênh |
| Q2 | ChatGPT làm theo cách nào | Codex nối GitHub, nhánh `codex/*` trên chính repo, token fine-grained không có `actions:write`, `workflows` | chủ kênh |
| Q3 | Tên phông cảnh cơm tấm | Giữ `backdrop-backdrop-*`; sửa tận gốc cho dự án mới ở P3 | chủ kênh |
| Q4 | ADR 0009 và ADR 0010 | Hướng đã duyệt cùng Q1; Đ2 sửa số liệu và viết ADR 0010, rồi ghi "đã duyệt" | điều phối |
| Q5 | Nghiệm thu tiếng | Chỉ máy kiểm và tai chủ kênh ở cổng 3; không làm `reviewSound` (M3, P11) | chủ kênh |
| Q6 | Chữ trong ảnh | Thêm luật nền, `check: null` (L1) | chủ kênh |
| Q7 | Giới hạn trả lại | Mỗi hình tối đa 2 lần trong cả video (K3) | điều phối |
| Q8 | `next --json` v1 | Phát song song tới tag G | điều phối |
| Q9 | `vedee check` kiểm thêm file | Dự án tạo trước ngày gộp chỉ bị cảnh báo | điều phối |
| Q10 | Lên 0.3 | Không; chỉ thêm trường tới tag G | điều phối |
| Q11 | `AGENTS.md`, `CLAUDE.md` vào danh sách guard | Có, trong P4 | điều phối |
| Q12 | Ngân sách API ảnh | Không đặt ngân sách; provider qua probe là dùng được | chủ kênh |
| Q15 | Nhánh cũ | Xoá nhánh đã nằm hết trong `main`; nhánh khác hỏi người mở nó trước khi xoá | điều phối |
| Q16 | Mức của phiên review | Thợ: Sonnet 5.5 medium; review PR đổi prompt, schema hay `vedee check`: mức cao hơn | điều phối |
| Q17 | Phông cảnh raster 9:16 | P1 giữ vector | điều phối |

Q13 (ChatGPT duyệt vai chữ) và Q14 (Muse sau khi có provider ảnh API) để tới H3 và tag G; không quyết bây giờ.
Bất đồng của hội đồng và cách xử lý nằm trong lịch sử git của file này (commit đầu tiên).
