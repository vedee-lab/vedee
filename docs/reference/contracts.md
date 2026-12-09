# Hợp đồng giữa Vedee và các tác nhân

Trạng thái: hiện trạng, đối chiếu với code ở core 0.2.57 (04/12/2026). Thay cho bản kiểm kê chụp ở core 0.2.36.

Tài liệu này nói cái **đang có**: mỗi lần Vedee hỏi một tác nhân, phiếu đi kèm, file được ghi, ai kiểm và ai nghiệm thu.
Lịch sử kế hoạch nằm ở [contracts-plan.md](../archive/contracts-plan.md); khi hai tài liệu khác nhau, tài liệu này đúng.
Tài liệu dẫn **tên hàm và module**, không dẫn số dòng (số dòng lệch ngay sau vài commit); tìm bằng `grep`.

Các module: `core/pipeline/phases/` (`words`, `storyboard`, `direction`, `art`, `sound`, `review` làm từng pha; `work`
dựng phiếu và vòng làm-kiểm; `shared` giữ `callOf`, `schemaOf`, `ROLES`), `core/pipeline/llm.mjs`, `orders.mjs`,
`host/host.mjs`, `providers/` (router, sổ, adapter), `core/cli/` (`vedee.mjs` chỉ chạy lệnh; lệnh ở `commands/`, phần dùng chung ở `shared.mjs`; `lock.mjs`, `context.mjs`, `since.mjs`,
`returns.mjs`, `answer.mjs`).

## 1. Cách đọc

- **`call`**: tên một lần hỏi mô hình, truyền cho `ask()` (`llm.mjs`). Có 15 tên, đóng băng (mục 7).
- **`agent`** là vai tác nhân (strategist, illustrator…); **`role`** là thế đứng `maker` hoặc `reviewer`; **`phase`** là
  pha chứa call; **`item`** là thứ được làm hay được duyệt. Cả bốn nằm ở `core/roles.json` (`calls`, mục 5.1) và đi theo
  mỗi lần hỏi bằng `callOf`; không đi vào vân tay.
- **Phiếu giao việc** (`work-order` v1, mục 5.2): phong bì dựng cho mỗi lần hỏi; đi cùng phiếu của chủ nhà, không đổi
  một byte của prompt.
- **Vân tay lần hỏi** (`askFingerprint`, `host.mjs`) băm sáu thứ: `system`, `user`, `schema`, `search`, `effort`, ảnh
  (theo nội dung). Không có gì khác vào đó, kể cả `agent`, `role`, `phase`, `item` và phiếu. Chủ nhà dùng nó để đặt id
  phiếu, và sổ ghi nó làm `promptHash` cho lần hỏi qua router.
- **Sổ** (`work/asks.json`, mục 5.5): mỗi bài nộp là một `submission` v1.
- **`inputsOf`** (`lock.mjs`) là danh sách thứ mỗi pha đọc, băm vào `project.lock.json`. Sửa một file nằm trong
  `inputsOf` thì các pha sau cũ đi.

## 2. Mười lăm call

Ba bảng dưới cùng thứ tự và cùng khoá `call`; ghép lại là một dòng cho mỗi call.

### 2.1. Ai, hỏi gì, nhận gì

Các cột `pha`, `agent`, `role`, `item`, schema trả lời, khoá tiêu chí đọc thẳng từ `core/roles.json`; `effort`, `search`
và ảnh là của lời gọi trong `phases/*.mjs`.

| call | pha | agent | `role` | `item` | schema trả lời | fixture | khoá tiêu chí | `effort` | `search` | ảnh |
|---|---|---|---|---|---|---|---|---|---|---|
| `brief` | `brief` | strategist | maker | `brief` | `brief` | `brief.json` | không | low | 0 | không |
| `angle.notes` | `angle` | strategist | maker | `angle.notes` | không (văn bản) | không | không | medium | 6 | không |
| `angle` | `angle` | strategist | maker | `angle` | `angles` | `angle.json` | không | high | 0 | không |
| `research.notes` | `research` | researcher | maker | `research` | không (văn bản, có tìm kiếm) | không | `research` | high | 15 | không |
| `research` | `research` | researcher | maker | `research` | `research` | `research.json` | `research` | medium | 0 | không |
| `script` | `script` | scriptwriter | maker | `script` | `script` | `script.json` | `script` | high | 0 | không |
| `verify.notes` | `verify` | editor | reviewer | `research` | không (văn bản, có tìm kiếm) | không | không | high | 6 | không |
| `verification` | `verify` | editor | reviewer | `research` | `verification` | `verification.json` | không | medium | 0 | không |
| `review-script` | `script` (lần đọc của biên tập) | editor | reviewer | `script` | `review-script` | `review-script.json` | `script` | high | 0 | không |
| `storyboard` | `storyboard` | scene-designer | maker | `video` | `storyboard-draft` | `storyboard.json` | `storyboard` | high | 0 | không |
| `direction` | `direction` | director | maker | `direction` | `direction` | `direction.json` | không | high | 0 | không |
| `art` | `art` | illustrator | maker | `art` | `art` | `art.json` | `art` | high | 0 | không |
| `sound` | `sound` | sound-designer | maker | `sound` | `sound` | `sound.json` | `sound` | medium | 0 | không |
| `review-art` | `art` (lần xem của đạo diễn) | director | reviewer | `art` | `review-art` | `review-art.json` | `art` | medium | 0 | tờ minh hoạ (`sheet`) |
| `review-video` | `review` | director | reviewer | `video` | `review-video` | `review-video.json` | `video` | high | 0 | tờ cảnh và ảnh chuyển động |

Ghi chú:

- Test ghim tên call, schema và `roles.json` theo cùng một bảng: `core/tests/contracts.test.mjs`. Fixture có cho đúng 12
  call có schema; 3 call văn bản (`*.notes`) không có fixture vì `ask()` trả `"(fixture notes)"` khi có
  `VEDEE_LLM_FIXTURES`.
- Chỉ `review-art` và `review-video` được xem ảnh.
- Schema của câu trả lời khác schema của file dự án ở hai chỗ: `storyboard` trả `storyboard-draft` rồi `convert` đổi
  thành file `6-storyboard.json` theo schema `storyboard`; `sound` trả `sound` rồi tách thành `music.json` (schema
  `music`) và `sfx.json` (schema `sfx`). `schemaOf(call)` lấy schema theo `roles.json`.
- Hai call cùng `item` thì D11 (người duyệt khác nhà với người làm) nối chúng: `verify.notes`, `verification` với
  `research`; `review-script` với `script`; `review-art` với `art`; `review-video` với `video` (là `item` của
  `storyboard`). `angle.notes` và `angle` có `item` khác nhau nên không nối; không gây hại vì cả hai là maker.

### 2.2. Prompt dựng ở đâu, máy kiểm gì, mấy vòng làm lại

Mọi call đi qua `askOrder` (`phases/work.mjs`): dựng phiếu giao việc từ lời yêu cầu, hỏi bằng đúng prompt phiếu mang theo
(`renderOrder`), gửi kèm phiếu. Mọi call dùng chung `system(channel)`. Các làn "làm rồi kiểm rồi làm lại" dùng
`makeChecked`: `redo` là số lần làm lại tối đa sau lần đầu.

| call | prompt dựng ở | máy kiểm câu trả lời | vòng làm lại |
|---|---|---|---|
| `brief` | `brief()` (`words`) | khoảng `targetSeconds` của kênh | 0: có lỗi thì pha thất bại |
| `angle.notes` | `angle()` (`words`) | không | 0 |
| `angle` | `angle()` | 3 đến 5 góc, `recommended` có thật | 0 |
| `research.notes` | `research()` (`words`), có phiếu `workOrder` | không | 0 |
| `research` | `research()` | `checkResearch`: URL hợp lệ và có trong kết quả tìm, claim có nguồn, ít nhất 6 claim dùng được | 0 trong pha; biên tập trả lại một lần (xem `verification`) |
| `script` | `script()` (`words`), có phiếu `workOrder` | `checkScript` | `makeChecked` `redo: 1`; thêm tối đa 2 lần biên tập trả (`scriptReviewed`, `commands/phases.mjs`) |
| `verify.notes` | `verify()` (`words`) | không | 0 trong pha |
| `verification` | `verify()` | thiếu phán quyết, hoặc dưới 6 claim sống sót | 0 trong pha; `verifyChecked` (`commands/phases.mjs`) trả `research` một lần rồi hỏi lại |
| `review-script` | `reviewScript()` (`words`) | không (chỉ schema) | tối đa 2 lần xem; mỗi lần có blocker thì chạy lại `script` |
| `storyboard` | `storyboard()` (`storyboard`), có phiếu `workOrder` | `checkStoryboard`, `checkArtBrief`, tên minh hoạ kebab-case, tối đa 12 minh hoạ mới; sau lần đạo diễn trả, chỉ các cảnh bị trả được đổi (`scopeToReturned`) | `makeChecked` `redo: 2`; đạo diễn có thể trả thêm một lượt |
| `direction` | `direction()` (`direction`) | `checkDirection`; tên phông cảnh bị bỏ tiền tố `backdrop-` (`stripBackdropPrefix`) | `makeChecked` `redo: 2` |
| `art` | `art()`, `drawBatch` (`art`), có phiếu `workOrder` | `checkSvg` cho từng hình, thêm `checkSilhouette` khi hình dùng trong cảnh morph | `makeChecked` `redo: 1` cho mỗi lô 4 hình (`ART_BATCH`); đạo diễn trả tối đa 2 lần (`reviewArtRounds`, `returns.mjs`) |
| `sound` | `sound()` (`sound`), có phiếu `workOrder` | `checkMusic` (gồm `checkMusicCraft`: `music-motif`, `loop-closure`, `register`) cộng khoảng `pitch`, `brightness`, `decay` | `makeChecked` `redo: 1` |
| `review-art` | `reviewArt()` (`review`), mở đầu `directorIntro` | không (chỉ schema) | tối đa 2 lần xem; mỗi hình tối đa 2 lần trả trong cả video (`takeReturns`) |
| `review-video` | `reviewVideo()` (`review`) | `classifyReview`: blocker mà `fix: none` thì tự mâu thuẫn, `reviewVideo` hỏi lại một lần có kèm câu trả lời | 2 lần xem: trước và sau một lượt sửa (`review`, `commands/phases.mjs`) |

"Vòng làm lại" đếm số lần Vedee hỏi lại **cùng call**; vòng của người trả việc (đạo diễn, biên tập) chạy lại một pha
chứa call khác, nên có chữ "trả".

### 2.3. File ghi ra, vào vân tay, ai kiểm, ai nghiệm thu

"Trong `inputsOf`" nghĩa là một pha khác đọc file này **theo tên** và băm nó. "Ai kiểm" là ai kiểm câu trả lời trước khi
nó thành file dự án (mục 3). "Ai nghiệm thu" là ai quyết định kết quả đạt, đúng như code chạy (không phải
`PHASE_INFO.acceptor`).

| call | file ghi | trong `inputsOf`? | ai kiểm | ai nghiệm thu |
|---|---|---|---|---|
| `brief` | `1-brief.json` | có: pha `angle`, `research`, `script` | schema `brief` và máy | máy; không có cổng |
| `angle.notes` | không (văn bản đi tiếp vào call `angle`) | không | không | không |
| `angle` | `2-angles.json` | có: `research`, `script` | schema `angles` và máy | chủ kênh, cổng `angle` |
| `research.notes` | không (văn bản đi tiếp vào call `research`) | không | không | không |
| `research` | `3-research.json` | có: `verify`, `script` | schema `research` và `checkResearch` | biên tập, bằng pha `verify` |
| `script` | `4-script.json` | có: `direction`, `storyboard`, `voice`, `render` | schema `script` và `checkScript` | biên tập (`review-script`, tối đa 2 lần), rồi chủ kênh ở cổng `script` |
| `verify.notes` | không (văn bản đi tiếp vào call `verification`) | không | không | không |
| `verification` | `3-verification.json`, bản ghi `work/verify.json` | file chính có: `script`. `work/verify.json` không | schema `verification` và máy | máy: không ai xem lại phán quyết của biên tập |
| `review-script` | `work/review-script.json` | không | chỉ schema (backend hoặc chủ nhà) | không áp dụng: đây là chính lần nghiệm thu |
| `storyboard` | `6-storyboard.json` và `6-art-brief.json`; lần sửa sau đạo diễn mà vẫn lỗi thì ghi `work/storyboard-rejected.json` thay cho hai file trên | có cả hai: `6-storyboard.json` ở `render`; `6-art-brief.json` ở `art` | schema `storyboard` trên file đã đổi, `checkStoryboard` | đạo diễn, bằng `review-video` (không có lần xem riêng cho storyboard); cuối cùng chủ kênh ở cổng `video` |
| `direction` | `5-direction.json` | có: `storyboard`, `art`, `sound`, `render` | schema `direction` và `checkDirection` | máy; không ai xem bằng mắt |
| `art` | `art/<tên>.svg` hoặc `.png`/`.jpg`, `art/manifest.json`, `work/rejected-art/<tên>.svg`, `work/image-requests.json`, và các sổ đếm của `returns.mjs` (mục 5.12) | các hình `.svg`, `.png`, `.jpg` có, vì `render` băm cả thư mục `art/`. `manifest.json` không, và `work/` không | `checkSvg` cho từng hình, `checkRasterImage` cho ảnh raster; không có schema chạy trên file | đạo diễn, bằng `review-art` |
| `sound` | `music.json` và `sfx.json` | không theo tên. `render` băm các file `.wav` trong `media/kit/` mà `soundkit.py` tổng hợp ra | `checkMusic`; `vedee check` thêm schema `music` và `sfx` | máy: `PHASE_INFO.sound.acceptor` là `machine` (`satellites.mjs`); không ai nghe, chủ kênh nghe ở cổng `video` |
| `review-art` | `work/review-art.json` | không | chỉ schema | không áp dụng |
| `review-video` | `work/review-video.json`; `review.json` do pha `review` ghi (`commands/phases.mjs`), gồm cả các ghi chú về hình đã bị trả đủ hai lần (`refusedOpen`) | `review.json` là đầu ra của pha `review`, không là đầu vào của pha nào. Đầu vào của `review` là `out/<id>.mp4` | chỉ schema | chủ kênh, cổng `video`, và cổng này chỉ mở khi đạo diễn không còn blocker (`videoGateProblems`, `lock.mjs`) |

Hai file khác đi vào `inputsOf` mà không do call nào ghi: `owner-notes.json` (do `vedee research --note`, đọc ở
`research`) và `project.json` (quyết định `decision.angle`).

## 3. Các cách kiểm một câu trả lời

`ask()` nhận thêm `agent`, `role`, `phase`, `item`, `order` và có bốn đường, theo thứ tự thử:

1. `VEDEE_LLM_FIXTURES`: đọc `<call>.json`, không kiểm gì.
2. Router, khi workspace bật nó (`wantsRouter`, `route-ask.mjs`): `askRouted` chọn một nhà.
3. Chủ nhà (`backend() === "host"`): `askHost` → `hostAsk` (`host.mjs`).
4. `claude -p` (`askAnthropicCli`) hoặc API (`askAnthropicApi`), cả hai ở `providers/anthropic.mjs`.

| Đường | Ai kiểm câu trả lời với schema |
|---|---|
| `cli` | Claude CLI ràng buộc đầu ra theo `--json-schema`. Vedee không chạy lại Ajv trên `data` |
| `api` | `output_config.format` kiểu `json_schema`. Cùng điều trên |
| `host` | `writeAnswer` kiểm bằng Ajv trên schema đã nằm trong phiếu; đáp án sai thì không ghi gì |
| fixture | không ai |

Sau đó, với 7 pha có schema cho file (`brief`, `angle`, `research`, `verify`, `script`, `direction`, `storyboard`),
`runPhase` (`shared.mjs`) kiểm lại **file đã ghi** bằng `validateFile` (`context.mjs`) rồi cộng lỗi của máy kiểm. Bảng
pha → schema của file là `SCHEMA_OF` (`context.mjs`), đọc từ `roles.json` (`phases.<pha>.fileSchema`); pha `sound` có
`validateOnRun: false`, nên `music.json` chỉ được kiểm bởi `vedee check`. Pha `art` không có schema cho file; nó kiểm từng
SVG và từng ảnh.

`vedee check` (`allProblems`, `shared.mjs`) chạy lại phần lớn các kiểm máy trên file đã ghi, để file sửa tay hoặc nộp từ
ngoài cũng bị giữ cùng chuẩn. Về schema:

- project, channel, script, storyboard, music và laws được validate đầy đủ.
- `direction` đi qua `schemaProblems` (`since.mjs`): trường mà schema bắt đầu đòi sau ngày một video được làm
  (`core/schemas/since.json`) không bị báo thiếu ở dự án tạo trước ngày đó.
- `fileSchemaProblems` (`since.mjs`) validate thêm `1-brief.json`, `2-angles.json`, `3-research.json`,
  `3-verification.json`, `sfx.json` và `6-art-brief.json`; lỗi mang nhãn `[check file-schema]`, và `CHECK_SINCE`
  (`core/pipeline/phases.mjs`) hạ nó thành cảnh báo cho dự án tạo trước 2026-11-29.
- `art/manifest.json`, `work/image-requests.json` và `review.json` đã có schema (mục 5.8) nhưng `vedee check` chưa
  validate chúng.

## 4. Những thứ chung của mọi call

- **Luật.** `lawsFor` (`phases/laws.mjs`) ghi luật thành văn xuôi `- [L-xxx] rule (why)` vào prompt của `script`,
  `review-script`, `storyboard`, `direction`, `art`, `sound`, và qua `directorIntro` cho các lần xem của đạo diễn.
  `brief`, `angle`, `research` và `verify` không gọi `lawsFor`. Riêng phiếu giao việc (`askOrder`) mang luật của pha dưới
  dạng `{id, rule, why, check}` cho **mọi** call, tách khỏi chữ trong prompt.
- **Phiếu văn xuôi.** `workOrder` (`phases/work.mjs`) mở đầu prompt của năm call: `research.notes`, `script`,
  `storyboard`, `art`, `sound`. Tiêu chí lấy từ `ROLE_CRITERIA` cộng `acceptance` của `5-direction.json` qua
  `criteriaFor`. Người giao việc (`LEAD`) đọc từ `lead` của agent trong `roles.json`. Phiếu in khoá tiêu chí
  (`Role: art`), không in tên vai (`illustrator`); chữ này được golden giữ.
- **Tiêu chí lúc nghiệm thu.** Ba call review gọi lại `criteriaFor`: `review-script` với khoá `script`, `review-art` với
  `art`, `review-video` với `video`. `CRITERIA_ROLE` (dùng cho `next --json`) đọc từ `roles.json`.
- **Nhật ký.** `logWork` thêm một mục vào `work/<tên>.json` cho `verify`, `review-script`, `review-art`, `review-video` và
  `submit`. Không nhầm với sổ `work/asks.json` (mục 5.5).
- **Golden.** `core/tests/prompts.golden.test.mjs` ghim chữ của 15 prompt, schema (băm), `search` và `effort` trong
  `core/tests/golden/asks/`; đổi một prompt là đổi các file này.

## 5. Các hợp đồng ngoài call

### 5.1. `core/roles.json`

Một file là nguồn duy nhất cho "ai làm, ai nhận". Ba khoá:

| Khoá | Nội dung |
|---|---|
| `agents` | 8 agent, mỗi agent chỉ có `lead` (người giao việc, hoặc `null`). Tiêu chí nghiệm thu lấy từ `criteria` của `calls` và `acceptance` của `5-direction.json` |
| `calls` | 15 call: `agent`, `role`, `item`, `phase`, `schema` (của câu trả lời, hoặc `null`), `criteria` (khoá tiêu chí, hoặc `null`) |
| `phases` | 12 pha: `fileSchema` (schema của file dự án, hoặc `null`) và `validateOnRun` (chỉ `sound` đặt `false`) |

Người đọc: `ROLES` (`phases/shared.mjs`: `callOf`, `schemaOf`, `LEAD`, `CRITERIA_ROLE`, `askOrder`), `buildOrder`
(`orders.mjs`), `PHASE_INFO` qua `makerOf` (`satellites.mjs`), `SCHEMA_OF` (`context.mjs`) và `CALL_ROLES`
(`route-ask.mjs`). Test cấm các phase tự ghi `agent`, `role`, `phase`, `item` (`contracts.test.mjs`).

### 5.2. Phiếu giao việc `work-order` v1

Schema: `core/schemas/work-order.schema.json` (có `title`). Phong bì đóng (`additionalProperties: false`), `version` là
`1`.

| Trường | Ý |
|---|---|
| `version`, `id` | 1; `askId` của chủ nhà (call cộng 12 hex), nên id phiếu không đổi |
| `project`, `phase`, `call`, `agent`, `lead`, `role`, `item` | từ `roles.json`; `call` là enum 15 tên |
| `round`, `previous` | lượt thứ mấy; phán quyết lần trước (`$defs/verdict`: `target`, `ok`, `severity`, `fix`, `note`) hoặc `null` |
| `deliverable`, `criteria[]`, `laws[]`, `inputs[]` | thứ phải nộp (`WHAT_IS_MADE`); `criteriaFor`; `{id, rule, why, check}`; `{path, sha256}` của các file `ORDER_INPUTS` đang có |
| `needs` | `{output, vision, search, effort}`; `output` là `text`, `json`, `svg` hoặc `image` (`outputOf`, `orders.mjs`) |
| `reply` | `{schema, expects}`: id schema trả lời hoặc `null`, và lời dặn hình dạng (`expectsOf`, `host.mjs`) |
| `asset` | chỉ ở việc vẽ ảnh raster (5.7; schema còn cho `vector`, nhưng mã chưa dựng phiếu vector): `kind`, `medium`, `operation` (`generate` hoặc `edit`), `images[]`, `preserve[]`, `composition`, `output {aspect: square\|tall, minSide}`, `usedIn[]`. Phiếu `edit` có đúng một ảnh `role: source` (`contains`, `minContains`, `maxContains`: cần Ajv 2019-09) |
| `instructions` | `{system, user}`: prompt đã dựng, giống từng byte với cái gửi đi |
| `fingerprint`, `handIn` | `askFingerprint` của prompt; `{via: ask\|answer\|submit, ticket}` |

Cách phiếu đi:

- `buildOrder` dựng phiếu; `renderOrder` (`orders.mjs`) trả lại đúng prompt nó mang. `askOrder` dựng phiếu cho **mọi** lần
  hỏi trong pha, rồi gọi `ask({...request, system, user, order})`.
- Chỉ chủ nhà nhận phiếu: `hostAsk` đặt nó vào phiếu của chủ nhà (mục 5.3). Router bỏ phiếu khỏi mọi adapter khác và chỉ
  lấy `order.id` ghi vào sổ. `claude -p` và API chỉ nhận prompt.
- Phiếu không vào vân tay: một lần hỏi có hay không có phiếu đều ra cùng id.
- Không đoạn code chạy nào validate phiếu theo schema; chỉ test (`orders.test.mjs`, `contracts.test.mjs`).
- Phiếu vẽ ảnh raster (`rasterOrder`, `phases/art.mjs`) là phiếu duy nhất có `asset` và `handIn.via` là `submit`; xem 5.7.

### 5.3. Phiếu và câu trả lời của chủ nhà

Phiếu là `<dự án>/work/asks/<id>.json`, do `hostAsk` ghi. Id là tên call (chữ thường, ký tự lạ thành `-`) cộng 12 ký tự
hex đầu của vân tay (`askId`), khớp `^[a-z0-9.-]+-[0-9a-f]{12}$`.

| Trường | Ý | Vào vân tay? |
|---|---|---|
| `version` | 1 (`HOST_CONTRACT_VERSION`); thiếu thì coi là 1; khác 1 thì từ chối (`checkVersion`) | không |
| `id`, `call`, `fingerprint` | tên, và băm của sáu thứ dưới | không |
| `agent`, `role`, `phase`, `item` | từ `callOf`; chỉ có khi người hỏi cho | không |
| `system`, `user`, `schema`, `search`, `effort`, `images` | chính xác như `ask()` nhận | có (sáu thứ này là vân tay) |
| `expects` | mô tả chữ cho hình dạng câu trả lời | không |
| `order` | phiếu giao việc (5.2), khi người hỏi dựng một | không |

Đổi một chữ của `system` hoặc `user` ra id mới: phiếu cũ thành mồ côi, và `clearStaleTickets` xoá phiếu chưa ai trả lời
khi một lần chạy bắt đầu.

Câu trả lời là `<dự án>/work/answers/<id>.json`, do `writeAnswer` ghi một lần (file tạm rồi đổi tên):

| Trường | Ý |
|---|---|
| `version` | 1 |
| `id`, `fingerprint` | khớp phiếu; câu trả lời chỉ được dùng khi `fingerprint` khớp (`hostAsk`) |
| `text`, `data`, `urls` | `data` có khi phiếu có schema; `urls` bắt buộc là mảng khi phiếu có `search` |
| `provider`, `model` | do chủ nhà tự khai, nên `declared` luôn `true` |
| `answeredAt` | thời điểm |

### 5.4. `vedee answer`

`vedee answer <dự án> <phiếu> <file> --provider <tên> --model <tên>` (`answer.mjs`):

- Phiếu có schema: file là chính JSON cần trả (`readAnswerFile`), nên không có chỗ ghi `version` (thiếu thì coi là 1).
  Phiếu không schema: văn bản thường, hoặc JSON `{text, urls?, version?}`.
- Từ chối, không ghi gì: phiếu không đang chờ; file không phải JSON; không khớp schema; thiếu `urls` khi phiếu có
  `search`; `text` rỗng; `version` khác 1.
- Sau khi nhận, ghi một `submission` vào sổ: `via: "answer"`, `by` là provider và model người trả tự khai
  (`declared: true`, `access: null`), `promptHash` là vân tay của phiếu, `order` là `id` của phiếu giao việc nếu phiếu có
  mang, `item` và `role` lấy từ phiếu hoặc từ `CALL_ROLES`.
- Không lấy khoá dự án, để nhiều tác nhân phụ trả song song (sổ có khoá file riêng, mục 5.5).

### 5.5. `submission` v1 và sổ `work/asks.json`

Sổ là một file cho mỗi dự án: `{version: 1, asks: [<submission>...]}` (`readAsks`, `providers/ledger.mjs`). Schema:
`core/schemas/submission.schema.json` (có `title`), đóng.

| Trường | Ý |
|---|---|
| `version` | 1 (`SUBMISSION_VERSION`) |
| `order` | `id` phiếu giao việc, hoặc `null` khi không dựng phiếu |
| `project`, `item`, `agent`, `role` | như phiếu; `agent` có thể `null` |
| `by` | `{provider, access, model, declared}` |
| `via` | `ask`, `answer` hoặc `submit` |
| `files[]` | `{path, sha256}` của file ghi ra (chỉ ảnh có; câu trả lời chữ để trống) |
| `promptHash` | tuỳ đường (xem dưới) |
| `images` | `{sources[], references[]}` của ảnh đã dùng, khi vẽ ảnh |
| `usage` | `{input, output, searches, images?}` |
| `check?` | `{ok, problems[]}`, chỉ khi đã có máy kiểm thật; không có thì bỏ trường |
| `at`, `call?`, `phase?`, `route?` | thời điểm; tên call; pha; cách router chọn (`interface`, `d11`, `reason`) |

**`check` vắng nghĩa là "chưa kiểm", không phải "đạt".** Chỉ `check.ok: true` mới nói máy đã kiểm và qua. `check` không
còn bắt buộc trong schema.

Bốn nơi ghi:

| Nơi ghi | `via` | `promptHash` | `check` |
|---|---|---|---|
| `askRouted` (`route-ask.mjs`) | `ask` | `askFingerprint` của lần hỏi | bỏ trường: máy kiểm của pha chạy sau, không vào sổ |
| `vedee answer` (`answer.mjs`) | `answer` | `fingerprint` của phiếu | bỏ trường |
| `vedee submit` (`commands/work-orders.mjs`) | `submit` | `sha(prompt)` (sha1, 12 hex) | kết quả `checkRasterImage` (qua thì mới ghi); `order` là id phiếu `art-<vân tay>` |
| `paintRaster` (`paint-raster.mjs`) | `ask` | sha256 của `[prompt, operation, preserve, composition, output]` | kết quả `checkRasterImage` thật |

Quy tắc ghi (`ledger.mjs`): `appendSubmission` từ chối bản ghi phạm schema (`submissionProblems`); nhiều người ghi cùng
lúc qua khoá `asks.json.lock` (khoá chết sau `LOCK_DEAD_MS` = 10 giây); `recordSubmission` chỉ in cảnh báo khi không ghi
được sổ, để một bài đã nhận không bị mất. Bản ghi cũ không có `version` vẫn được đọc. Router đọc sổ qua `historyOf`:
provider làm gần nhất của mỗi `item` (cho D11), số token API và số ảnh API đã dùng.

### 5.6. `vedee next --json` v2

`next` (`commands/work-orders.mjs`) chỉ đọc. Kết quả được kiểm bằng `core/schemas/next.schema.json` ngay trước khi in, nên người đọc
không gặp hình dạng schema không mô tả. Version là `NEXT_VERSION` = 2.

| Trường gốc | Ý |
|---|---|
| `version` | 2 |
| `project`, `channel`, `core` | id dự án, id kênh, `core/VERSION` |
| `guide` | đường dẫn `docs/guide/provider-guide.md` |
| `finished` | không còn việc nào |
| `items[]` | việc của pha chưa xong, hoặc một việc cho mỗi dòng song song (`PARALLEL`, `context.mjs`) |
| `orders[]` | mọi việc đang chờ một lần nộp |

Mỗi `items[]`: `phase`, `state` (`pending`, `failed`, `out-of-date`, `awaiting-approval`, `waiting-for-host`,
`waiting-for-satellite`, `approved-but-out-of-date`, `edited-after-approval`), `changed?`, `note?`, `maker`, `acceptor`,
`deliverable`, `output`, `schema` (của **file dự án**), `inputs`, `laws` (`{id, rule, check}`), `criteria`, `who`
(`owner`, `satellite`, `host` hoặc `vedee`), `command`, `missing`, `satellite`.

Mỗi `orders[]`:

| `handIn.via` | Từ đâu | Trường |
|---|---|---|
| `answer` | phiếu của chủ nhà (`pendingTickets`) | `id`, `call`, `handIn {via, ticket}` (đường dẫn phiếu), `needs {schema, search, vision, effort}`, `expects?`, `order?` (phiếu giao việc trên phiếu), `images`, `command` (lệnh `vedee answer`) |
| `submit` | một ảnh raster cần vẽ (`rasterOrders`, `phases/art.mjs`) | `id`, `call: "art"`, `handIn {via, item}`, `needs`, `images: []`, `order` (phiếu có `asset`, luôn có), `command` (lệnh `vedee submit`) |

### 5.7. Ảnh raster: phiếu `asset` và `vedee submit`

Việc vẽ một ảnh raster là một phiếu giao việc có khối `asset` (không còn `image-request` riêng):

- `rasterOrder` dựng phiếu của một ảnh: `id` là `art-` cộng 12 ký tự vân tay hình (`artFingerprint`); `item` là
  `art/<tên>`; `needs.output` là `image`; `reply.schema` là `null`; `handIn` là `{via: "submit", ticket: null}`; `asset`
  có `kind: "subject"`, `medium: "raster"`, `output: {aspect: "square", minSide: 1024}`, `usedIn` tính lúc dựng từ
  `artUsage` (không ghi vào `6-art-brief.json`).
- `operation` là `edit` khi đạo diễn đã trả hình và hình còn nằm trong `art/` (ảnh đó là `source` duy nhất, ghi chú đạo
  diễn là `instruction`; `previous` mang phán quyết); ngược lại là `generate` với `images: []`. `references` chưa bao
  giờ có, và `composition` luôn `null`.
- Prompt của phiếu là `rasterOrderPrompt` = `rasterPrompt` kèm ghi chú đạo diễn đang đứng; `RASTER_FORBIDDEN` liệt kê
  điều ảnh không được có, và `rasterPrompt` dựng câu cấm từ chính danh sách đó. `rasterItems` là danh sách ảnh
  `medium: raster` của `6-art-brief.json`.
- Sổ đặt chỗ `work/image-requests.json` (`IMAGE_REQUESTS`; schema ở 5.8): lần đầu hỏi, ghi chú và số lần trả của từng
  ảnh, và số lần sửa hỏng (`rejected`).

`vedee submit <dự án> art/<tên> <file> --provider <tên> --model <tên> [--snapshot <id>] [--prompt-file <file>]`:

| Bước | Điều Vedee làm |
|---|---|
| Nhận | chỉ `art/<tên>` mà `6-art-brief.json` khai `medium: raster`; từ chối nếu ảnh đã nộp đúng cho mô tả và phong cách này |
| Kiểm ảnh | `checkRasterImage(tên, file, {aspect: "square", paper})` (`raster.mjs`); lỗi thì không ghi gì |
| Prompt | `--prompt-file`, hoặc `rasterOrderPrompt` kèm ghi chú đạo diễn: khớp với phiếu đã phát |
| Ghi | `art/<tên>.<png\|jpg\|webp>`, xoá bản `.svg` cũ; `lock.art[tên]` = vân tay hình; `art/manifest.json` mục `art[tên]` và `provenance[tên]`; một `submission` vào sổ; nhật ký `work/submit.json` |
| Mở lại | nếu pha `art` đã `done`, xoá bản ghi lock của nó và đặt `pending`, để đạo diễn xem lại |

`manifest.provenance[tên]` = `{provider, model, snapshotId?, promptHash, references: [], at}` (schema ở 5.8). Ba nơi ghi,
cùng một hình dạng và không có schema chạy lúc ghi:

| Nơi ghi | `promptHash` băm cái gì | `model` |
|---|---|---|
| `submit` (`commands/work-orders.mjs`) | sha1 12 hex của prompt như trên | chuỗi người nộp khai |
| công cụ ảnh Vedee tự chạy (`phases/art.mjs`) | prompt `rasterPrompt` kèm ghi chú | `null` |
| ảnh vẽ qua router (`phases/art.mjs`) | prompt của phiếu | model của nhà |

Không có `version` trong `manifest.json` hay `provenance`. `references` luôn là mảng rỗng.

Vẽ qua router (`paintRaster`, `providers/paint-raster.mjs`; gọi từ `phases/art.mjs` khi workspace bật router): hỏi
`route` với `needsOf({output: "image", operation, references})`; từ chối phiếu cũ khi sha256 của ảnh nguồn không khớp;
kiểm ảnh trước khi ghi, ảnh hỏng thì không ghi và rơi về vector; một lần sửa hỏng được đếm (`rejected`) và sau
`MAX_REJECTED_EDITS` = 2 lần thì hình để lại cho một người. Chỉ hai cách vẽ có adapter ảnh: `openai:http` và
`google:http` (`PAINTERS`; adapter ở `providers/images.mjs`).

### 5.8. Loại hình và schema của file dự án

`core/kinds.json` là danh mục loại hình, một nguồn cho tên, khung và chữ mẫu. File chỉ giữ trường mã đọc (`name`,
`namePrefix`, `canvas.viewBox`, `description`, `usedIn`); `phases/shared.mjs` đọc nó qua `KINDS` và `fillKind`;
`BACKDROP_PREFIX` và tên `background-tile` lấy từ đây; `orderedArt` dựng danh sách hình mà `art()` vẽ và `reviewArt` xét.
Các cột "Ai đặt", "medium", "Máy kiểm" dưới đây là tài liệu, không nằm trong file:

| `kind` | Ai đặt | medium | Tên | Khung | Máy kiểm |
|---|---|---|---|---|---|
| `subject` | dựng cảnh (`newArt`) | vector, raster | kebab tự do | 400×400, `square` | `checkSvg`, `checkRasterImage` |
| `backdrop` | đạo diễn (`backdrops`) | vector | tiền tố `backdrop-` | 1080×1920, `tall` | `checkSvg` |
| `background-tile` | đạo diễn (`background.texture`) | vector | `background-tile` | 400×400, `square` | `checkSvg` |
| `morph-silhouette` | dựng cảnh, qua kiểu cảnh | vector | kebab tự do | 400×400 | `checkSilhouette` |
| `container-back`, `container-front` | dựng cảnh (`cast` của `tableau`) | vector | `<tên>-back`, `<tên>-front` | 400×400 | `container-pair` |
| `music` | sound-designer | `music.json` | không | không | `checkMusic`, L-007, `music-motif`, `loop-closure`, `register` |
| `sfx` | sound-designer | `sfx.json` | không | không | các khoảng số trong `sound()` |

Schema `work-order` chỉ kiểm `asset.kind` có dạng kebab-case, không ép nó nằm trong `kinds.json`; `rasterOrder` chỉ phát
`kind: "subject"`.

Bốn schema file dự án ngoài `SCHEMA_OF`:

| Schema | File | Nối vào `vedee check`? |
|---|---|---|
| `art-brief` | `6-art-brief.json`: `{art: [{name, description, medium?, parts?, viewBox?}]}` | có (`fileSchemaProblems`) |
| `art-manifest` | `art/manifest.json`: `style`, `art` (tên → vân tay hoặc `null`), `provenance?` | chưa |
| `image-requests` | `work/image-requests.json`: tên → `{fingerprint, askedAt, note?, returns?, rejected?}` | chưa |
| `review-file` | `review.json`: `rounds[]`, `open[]`, `cover?` | chưa |

`contracts.test.mjs` ghim cả bốn với một mẫu qua và một mẫu hỏng; `art-brief` còn được thử trên các file mẫu giả trong
`core/tests/fixtures/synthetic`.

### 5.9. Hình dạng phán quyết

| Schema | Phần tử | Trường |
|---|---|---|
| `verification` | một claim | `id`, `verdict` (`supported`, `partly`, `unsupported`, `unverified`), `note` |
| `review-script` | một beat | `id`, `ok`, `severity`, `note` |
| `review-art` | một hình | `name`, `ok`, `severity`, `note` |
| `review-video` | một cảnh | `id`, `ok`, `severity`, `fix`, `note`; tuỳ chọn `codeKind`, `art` (tên các hình ghi chú nói tới, khi `fix` là `art`) |

`severity` là `blocker`, `minor` hoặc `none`; `fix` là `storyboard`, `art`, `code` hoặc `none`. Phiếu giao việc có hình
thứ năm cho `previous`: `{target, ok, severity, fix, note}`. Quy tắc "blocker thì `fix` không được là `none`" không
nằm trong schema (schema trả lời đi vào prompt): `classifyReview` tìm ra, và `reviewVideo` hỏi lại một lần. Lần trả
lời thứ hai vẫn có thể còn blocker như vậy; nó nằm trong `inCode` và vẫn chặn cổng. Hình nào đạo diễn trả bằng
`fix: art` được tìm bằng `picturesNamed` theo trường `art`, không đoán từ chữ của ghi chú.

### 5.10. `vedee.tools.json`

Schema: `core/schemas/tools.schema.json` (có `title`). Khoá: `llm`, `providers[]`, `routing {quality, budget,
asyncSubmission}`, `image[]` (dạng cũ). Năng lực khai được: `text`, `structured-output`, `vision`, `image-generation`,
`image-edit`, `image-reference`, `svg-generation`, `web-search` (`CAPABILITIES`, `providers/registry.mjs`).

Một người mở file: `readToolsConfig` (`providers/config.mjs`) đọc và validate, đưa cả `llm` lẫn `image` ra.
`readToolsConfigStrict` dừng khi file không phải JSON; `workspaceBackend` (`llm.mjs`) và `loadImageTools`
(`imagegen.mjs`) đọc qua nó. Lỗi schema vào `problems`. Dạng cũ vẫn đọc: `image[]` có `detect` và `run` là công cụ dòng
lệnh; có `satellite: true` là nhà vẽ ngoài, `waitMinutes` đọc thành `timeout`.

### 5.11. Router

Đường vào: `askRouted` (`route-ask.mjs`), chỉ khi workspace liệt kê provider, chính sách chất lượng, ngân sách hoặc
`asyncSubmission.art` và không ép backend (`wantsRouter`).

| Bước | Hàm | Ghi chú |
|---|---|---|
| Năng lực cần | `needsOf` (`router.mjs`) | `structured-output` nếu có schema; `web-search` nếu có `search` hoặc tên call khớp `^(research\|verify)(\.\|$)\|^verification$`; `vision` nếu có ảnh; với ảnh: `image-edit` khi `operation` là `edit`, `image-reference` khi có ảnh tham chiếu, ngược lại `image-generation` |
| Chọn | `route` | khả năng đã dò, ngân sách API (token và ảnh), D11, thứ tự chất lượng (`DEFAULT_QUALITY`) |
| Hạ cấp | `degrade` | sửa ảnh hay vẽ theo tham chiếu mà không nhà nào làm được thì thành `image-generation`, và nói lý do; ảnh không ai vẽ được thì rơi về `svg-generation` |
| Vai và món | `roleOf` (`route-ask.mjs`) | `request.role`, `request.item` nếu có, không thì từ `CALL_ROLES` |
| Ghi | `recordSubmission` | sổ `work/asks.json` (5.5) |

Nhà (`ADAPTERS`): `anthropic` cli và http, `openai` http và cli, `google` http và cli, `antigravity` cli, `host`. Nhà không
vào vân tay nào. `CALL_ROLES` có đủ 15 call, đọc từ `roles.json`; call vắng mặt thì rơi về maker với `item` là tên call.

### 5.12. Các file đếm lần trả (`work/`)

Do `core/cli/returns.mjs` giữ để một việc không lặp mãi:

| File | Ý |
|---|---|
| `work/art-returns.json` | số lần mỗi hình đã bị trả; tối đa `MAX_RETURNS` = 2 trong cả video (`takeReturns`) |
| `work/art-open.json` | ghi chú về hình đã bị trả đủ hai lần; vào `review.json` mục `open` (`refusedOpen`) và vẫn chặn cổng nếu là blocker |
| `work/art-accepted.json` | hình đạo diễn đã nhận, kèm băm file; hình đó không bị trả lại vì lỗi `minor` nếu chưa vẽ lại |
| `work/storyboard-notes.json` | ghi chú của đạo diễn về các cảnh, giữ tới khi storyboard áp xong (`returnStoryboardScenes`) |
| `work/storyboard-notes.sha` | băm của `6-storyboard.json` lúc lưu ghi chú; nếu người sửa tay storyboard sau đó (`storyboardHandMended`), ghi chú không áp đè lên và được để riêng ở `work/storyboard-notes-stale.json` (`setAsideStoryboardNotes`) |
| `work/storyboard-rejected.json` | lần sửa storyboard vẫn lỗi, không thay storyboard đã duyệt |

`vedee redo` xoá các file này khi làm lại pha tương ứng (`resetFrom`, `lock.mjs`); phạm vi của một lần `redo` là
`phasesToReset`: một dòng song song (storyboard và art; sound; voice) không kéo dòng khác. `vedee resolve <dự án>
storyboard` xác nhận một lần sửa tay (kiểm máy, bỏ ghi chú đã lưu, đánh dấu xong); `vedee resolve <dự án> direction`
giữ direction khi kịch bản chỉ đổi chữ (kiểm `checkDirection` rồi ghi lock).

## 6. Chỗ trùng và chỗ trống

Một sự thật nằm ở nhiều chỗ thì mỗi chỗ có thể lệch. Bảng "call → agent → role → item → schema" đã về một nguồn
(`roles.json`); còn lại:

| Chỗ trùng hoặc trống | Hiện trạng |
|---|---|
| Tên file của từng pha | Bốn danh sách: `FILES` (`phases/shared.mjs`, chỉ 5 pha đầu), `outputOf` (`lock.mjs`), `PHASE_INFO.output` (`satellites.mjs`), `ORDER_INPUTS` (`phases/work.mjs`); không cái nào đọc từ `roles.json` |
| Hai nghĩa của "schema" | `calls.<call>.schema` (câu trả lời) và `phases.<pha>.fileSchema` (file dự án); `next --json` nói schema của file. `storyboard` (`storyboard-draft` so với `storyboard`) và `sound` (`sound` so với `music`) là hai pha mà hai thứ khác tên |
| Phiếu văn xuôi và phiếu giao việc | `workOrder` (chữ, 5 call) và `buildOrder` (dữ liệu, mọi call): cùng tên "work order", hai hình dạng |
| Luật gửi tác nhân | Một nguồn (`laws.json`), ba hình dạng: `lawsFor` (văn xuôi), `askOrder` và `rasterOrder` (`{id, rule, why, check}`), `next --json` `items[].laws` (`{id, rule, check}`) |
| Hình dạng phán quyết | Năm hình dạng cho một việc "đạt hay chưa" (5.9) |
| Phiếu vẽ vector và raster | `art()` đưa vào prompt các mục JSON có `usedIn`, `directorNote`, `current`, `references`; `rasterOrder` dựng phiếu có `asset`; phiếu `asset` chỉ có cho raster |
| Hàm băm | `askFingerprint` (sha256), `artFingerprint` (sha1), `promptHash` của `provenance` và của sổ (mỗi đường một kiểu, 5.5); chỉ `askFingerprint` quyết định id phiếu |
| Nơi ghi nhận một bài nộp | `provenance` (trong manifest), sổ `work/asks.json`, nhật ký `work/submit.json`, `work/image-requests.json`; sổ là nguồn chính thức, ba nơi kia còn. `answer` ghi cả `work/answers/<id>.json` (câu trả lời đầy đủ) và một mục sổ (bản ghi hành chính) |
| Phiếu giao việc không được validate khi chạy | Chỉ test validate; `buildOrder` không gọi Ajv. Chỉ chủ nhà và `next` nhận phiếu; mọi đường khác chỉ nhận prompt |
| Lock không băm prompt | Lock băm byte của file (`lock.mjs`), nên sửa `5-direction.json` làm `storyboard`, `art`, `sound` cũ |
| Ba schema chưa nối vào `vedee check` | `art-manifest`, `image-requests`, `review-file` (5.8) |
| Phần lớn schema không có `title` | 8 trong 26 schema có `title`; 18 chưa có |
| Sổ không ghi kết quả máy kiểm của pha | `ask` và `answer` bỏ trường `check`; chỉ `paintRaster` và `submit` ghi kết quả kiểm thật. Câu trả lời chữ không có `files` trong sổ |
| Không ai nghe tiếng | `PHASE_INFO.sound.acceptor` là `machine`; `review-video` chỉ nhận ảnh |
| Pha `direction` chỉ có máy nghiệm thu | `checkDirection` là người duy nhất; không có call review cho `direction` |
| Phiếu raster chưa dùng hết khối `asset` | `references` luôn rỗng, `composition` luôn `null`, `kind` luôn `subject`; `image-reference` có ở router nhưng không phiếu nào đòi |
| `manifest.json` và `provenance` không có `version` | Chỉ phiếu giao việc, `submission`, phiếu của chủ nhà và `next` có |

## 7. Mười lăm tên call đóng băng

`brief`, `angle.notes`, `angle`, `research.notes`, `research`, `script`, `verify.notes`, `verification`,
`review-script`, `storyboard`, `direction`, `art`, `sound`, `review-art`, `review-video`.

Đóng băng vì nhiều thứ khoá theo chính chữ đó:

- **id phiếu của chủ nhà** là tên call cộng vân tay (`askId`); `vedee answer` và mọi phiên đang chạy dở tìm phiếu theo
  id; id của phiếu giao việc cũng là `askId`.
- **`roles.json`**: khoá của `calls` là tên call, và `CALL_ROLES`, `SCHEMA_OF`, `PHASE_INFO` đọc từ đó.
- **Fixture** là file `<call>.json` (`llm.mjs`, `core/tests/fake-host.mjs`); đổi tên call thì e2e mất fixture.
- **Golden prompt** là file `core/tests/golden/asks/<call>.txt`.
- **Router** nhận ra call đọc web bằng regex trên tên (`needsOf`); sổ `work/asks.json` ghi tên call.
- **`contracts.test.mjs`** ghim đúng 15 tên theo thứ tự và enum `call` của `work-order`. Đổi hay thêm một tên là đổi các
  test này, và cần lý do ghi trong pull request.
