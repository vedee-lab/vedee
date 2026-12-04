# Hợp đồng giữa Vedee và các tác nhân: bản kiểm kê

Trạng thái: hiện trạng, đúng với `origin/main` commit **`cb402a9`** (28/11/2026, core 0.2.36, sau W3: P5 `roles.json`,
P6 phiếu giao việc, P7 `makeChecked`, K5 sổ và `next --json` v2, P8 `kinds.json`, P9 phán quyết có `severity`, P10 vẽ ảnh
qua router). Mọi chỗ dẫn `file:dòng` trong tài liệu này đúng ở commit đó; sang commit khác, số dòng sẽ lệch, tìm theo tên
hàm.

Tài liệu này mô tả cái **đang có**. Cái sẽ làm nằm ở [contracts-plan.md](../archive/contracts-plan.md); nếu hai tài liệu khác nhau
về hiện trạng thì tài liệu này đúng. Mục 9 ghi chỗ bản kiểm kê cũ (`520b471`) và kế hoạch §2 đã đổi.

## 1. Cách đọc

- **`call`**: tên một lần hỏi mô hình, truyền cho `ask()` (`core/pipeline/llm.mjs:64`). Có 15 tên, đóng băng (mục 8).
- **`agent`** là vai tác nhân (strategist, illustrator…); **`role`** là thế đứng `maker` hoặc `reviewer`; **`phase`** là
  pha chứa call; **`item`** là thứ được làm hay được duyệt. Cả bốn nằm ở `core/roles.json` (`calls`, mục 5.1) và đi theo
  mỗi lần hỏi bằng `callOf` (`core/pipeline/phases.mjs:32`); không đi vào vân tay.
- **Phiếu giao việc** (`work-order` v1, mục 5.2): phong bì dựng cho mỗi lần hỏi; đi cùng phiếu của chủ nhà, không đổi
  một byte của prompt.
- **Vân tay lần hỏi** (`askFingerprint`, `core/pipeline/host/host.mjs:66`) băm sáu thứ: `system`, `user`, `schema`,
  `search`, `effort`, ảnh (theo nội dung). Không có gì khác vào đó, kể cả `agent`, `role`, `phase`, `item` và phiếu. Chỉ
  chủ nhà (provider `host`) dùng nó để đặt id phiếu, và sổ ghi nó làm `promptHash` cho lần hỏi qua router.
- **Sổ** (`work/asks.json`, mục 5.5): mỗi bài nộp là một `submission` v1.
- **`inputsOf`** (`core/cli/lock.mjs:49`) là danh sách thứ mỗi pha đọc, băm vào `project.lock.json`. Một
  file nằm trong `inputsOf` thì sửa nó làm các pha sau cũ đi.

## 2. Mười lăm call

Ba bảng dưới cùng một thứ tự và cùng khoá `call`; ghép lại là một dòng cho mỗi call.

### 2.1. Ai, hỏi gì, nhận gì

Các cột `pha`, `agent`, `role`, `item`, schema trả lời và khoá tiêu chí đọc thẳng từ `core/roles.json`
(`calls`); `effort`, `search` và ảnh là của chính lời gọi (số dòng ở bảng 2.2).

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
| `review-video` | `review` | director | reviewer | `video` | `review-video` | `review-video.json` | `video` | high | 0 | ảnh từng cảnh, dải, chuyển động |

Ghi chú:

- Tên call và schema: bảng `CALL_ANSWER_SCHEMA` ghim ở `core/tests/contracts.test.mjs:22` (test X1), và các test
  `roles.json` ở `:166` và `:175` ghim `roles.json` theo cùng bảng. Fixture có mặt cho đúng 12 call có
  schema, `FIXTURE_EXCEPTIONS` rỗng (`contracts.test.mjs:47`); 3 call văn bản (`*.notes`) không có fixture vì
  `ask()` trả `"(fixture notes)"` khi có `VEDEE_LLM_FIXTURES` (`llm.mjs:69`).
- Chỉ `review-art` và `review-video` được xem ảnh (`images:` ở `phases.mjs:2455` và trong `request` của
  `review-video`, `phases.mjs:2586`).
- Schema của câu trả lời khác schema của file dự án ở hai chỗ: `storyboard` trả `storyboard-draft` rồi `convert` đổi
  thành file `6-storyboard.json` theo schema `storyboard`; `sound` trả `sound` rồi tách thành `music.json` (schema
  `music`) và `sfx.json` (schema `sfx`). `schemaOf(call)` (`phases.mjs:39`) lấy schema theo `roles.json`.
- Hai call cùng `item` thì D11 (người duyệt khác nhà với người làm) nối chúng: `verify.notes`, `verification` với
  `research`; `review-script` với `script`; `review-art` với `art`; `review-video` với `video` (là `item` của
  `storyboard`). `angle.notes` và `angle` có `item` khác nhau nên không nối.

### 2.2. Prompt dựng ở đâu, máy kiểm gì, mấy vòng làm lại

Mọi call đi qua `askOrder` (`core/pipeline/phases.mjs:173`): dựng phiếu giao việc từ lời yêu cầu, hỏi bằng đúng
prompt phiếu mang theo (`renderOrder`), gửi kèm phiếu. Cột "prompt dựng ở" là hàm rồi dòng của `callOf("<call>")` trong
lời gọi `askOrder`; chuỗi `user` nằm ngay dưới đó (riêng `script`, `storyboard`, `direction`, `sound` nằm ở biến `base`).
Toàn bộ nằm trong `core/pipeline/phases.mjs`. Mọi call dùng chung `system(channel)` (`phases.mjs:219`). Các làn
"làm rồi kiểm rồi làm lại" dùng `makeChecked` (`phases.mjs:197`): `redo` là số lần làm lại tối đa sau lần
đầu.

| call | prompt dựng ở | máy kiểm câu trả lời | vòng làm lại |
|---|---|---|---|
| `brief` | `brief()` `:233`, `callOf` `:236` | khoảng `targetSeconds` của kênh (`:255`) | 0: có lỗi thì pha thất bại |
| `angle.notes` | `angle()` `:261`, `callOf` `:264` | không | 0 |
| `angle` | `angle()` `:261`, `callOf` `:276` | 3 đến 5 góc, `recommended` có thật (`:298`) | 0 |
| `research.notes` | `research()` `:313`, `callOf` `:322`, phiếu `workOrder` `:326` | không | 0 |
| `research` | `research()` `:313`, `callOf` `:344` | `checkResearch` `:374`: URL hợp lệ và có trong kết quả tìm, claim có nguồn, ít nhất 6 claim dùng được | 0 trong pha; biên tập trả lại một lần (xem `verification`) |
| `script` | `script()` `:535`, `base` có phiếu `:545`, `callOf` `:602` | `checkScript` `:478` | `makeChecked` `redo: 1` (`:599`); thêm tối đa 2 lần biên tập trả (`vedee.mjs:1190`) |
| `verify.notes` | `verify()` `:621`, `callOf` `:626` | không | 0 trong pha |
| `verification` | `verify()` `:621`, `callOf` `:645` | thiếu phán quyết, hoặc dưới 6 claim sống sót (`:658`, `:659`) | 0 trong pha; `verifyChecked` (`vedee.mjs:1156`) trả `research` một lần rồi hỏi lại (`:1174`) |
| `review-script` | `reviewScript()` `:665`, `callOf` `:669`, luật `:681`, tiêu chí `:680` | không (chỉ schema) | tối đa 2 lần xem (`vedee.mjs:1190`); mỗi lần có blocker thì chạy lại `script` |
| `storyboard` | `storyboard()` `:1417`, `base` có phiếu `:1431`, `callOf` `:1552` | `checkStoryboard` `:1151`, `checkArtBrief` `:1290`, tên minh hoạ kebab-case `:1537`, tối đa 12 minh hoạ mới `:1538`; sau lần đạo diễn trả, chỉ các cảnh bị trả được đổi (`scopeToReturned`) | `makeChecked` `redo: 2` (`:1549`); đạo diễn có thể trả thêm một lượt (`vedee.mjs:1262`) |
| `direction` | `direction()` `:1716`, `callOf` `:1791` | `checkDirection` `:1638`; tên phông cảnh bị bỏ tiền tố `backdrop-` (`stripBackdropPrefix` `:1811`) | `makeChecked` `redo: 2` (`:1788`) |
| `art` | `art()` `:2030`, `drawBatch` `:2206`, phiếu `:2219`, `callOf` `:2215` | `checkSvg` `:1322` cho từng hình, thêm `checkSilhouette` `:1301` khi hình dùng trong cảnh morph | `makeChecked` `redo: 1` cho mỗi lô 4 hình (`:2209`, `ART_BATCH` `:1815`); đạo diễn trả tối đa 2 lần (`returns.mjs:75`) |
| `sound` | `sound()` `:2374`, `base` có phiếu `:2378`, `callOf` `:2418` | `checkMusic` `:2357` (gồm `checkMusicCraft` `:2329`: `music-motif`, `loop-closure`, `register`) cộng khoảng `pitch`, `brightness`, `decay` (`:2409`) | `makeChecked` `redo: 1` (`:2415`) |
| `review-art` | `reviewArt()` `:2447`, `callOf` `:2451`, mở đầu `directorIntro` `:2439`, tiêu chí `:2463` | không (chỉ schema) | tối đa 2 lần xem (`reviewArtRounds`, `returns.mjs:75`); mỗi hình tối đa 2 lần trả trong cả video (`takeReturns`, `returns.mjs:30`) |
| `review-video` | `reviewVideo()` `:2554`, `callOf` `:2586`, tiêu chí `:2570` | `classifyReview` `:2506`: blocker mà `fix: none` thì tự mâu thuẫn, `reviewVideo` hỏi lại một lần có kèm câu trả lời (`:2589`) | 2 lần xem: trước và sau một lượt sửa (`vedee.mjs:1249`, `:1262`, `:1282`) |

Ghi chú: "vòng làm lại" đếm số lần Vedee hỏi lại **cùng call**; vòng của người trả việc (đạo diễn, biên tập) chạy lại một
pha chứa call khác, nên có chữ "trả".

### 2.3. File ghi ra, vào vân tay, ai kiểm, ai nghiệm thu

"Trong `inputsOf`" nghĩa là một pha khác đọc file này **theo tên** và băm nó (`core/cli/lock.mjs:59`).
"Ai kiểm" là ai kiểm câu trả lời trước khi nó thành file dự án; xem mục 3 cho các cách kiểm theo từng backend. "Ai
nghiệm thu" là ai quyết định kết quả đạt, đúng như code chạy (không phải `PHASE_INFO.acceptor`).

| call | file ghi (ở đâu) | trong `inputsOf`? | ai kiểm | ai nghiệm thu |
|---|---|---|---|---|
| `brief` | `1-brief.json` (`:253`) | có: pha `angle`, `research`, `script` | schema `brief` (`runPhase`, `vedee.mjs:348`) và máy | máy; không có cổng |
| `angle.notes` | không (văn bản đi tiếp vào call `angle`) | không | không | không |
| `angle` | `2-angles.json` (`:295`) | có: `research`, `script` | schema `angles` và máy | chủ kênh, cổng `angle` (`context.mjs:22`) |
| `research.notes` | không (văn bản đi tiếp vào call `research`) | không | không | không |
| `research` | `3-research.json` (`:364`) | có: `verify`, `script` | schema `research` và `checkResearch` | biên tập, bằng pha `verify` |
| `script` | `4-script.json` (`:610`) | có: `direction`, `storyboard`, `voice`, `render` | schema `script` và `checkScript` | biên tập (`review-script`, tối đa 2 lần), rồi chủ kênh ở cổng `script` |
| `verify.notes` | không (văn bản đi tiếp vào call `verification`) | không | không | không |
| `verification` | `3-verification.json` (`:654`), bản ghi `work/verify.json` (`:660`) | file chính có: `script`. `work/verify.json` không | schema `verification` và máy | máy: không ai xem lại phán quyết của biên tập |
| `review-script` | `work/review-script.json` (`:687`) | không | chỉ schema (backend hoặc chủ nhà) | không áp dụng: đây là chính lần nghiệm thu |
| `storyboard` | `6-storyboard.json` (`:1574`) và `6-art-brief.json` (`:1575`); lần sửa sau đạo diễn mà vẫn lỗi thì ghi `work/storyboard-rejected.json` (`:1571`) thay cho hai file trên | có cả hai: `6-storyboard.json` ở `render`; `6-art-brief.json` ở `art` | schema `storyboard` trên file đã đổi, `checkStoryboard` | đạo diễn, bằng `review-video` (không có lần xem riêng cho storyboard); cuối cùng chủ kênh ở cổng `video` |
| `direction` | `5-direction.json` (`:1802`) | có: `storyboard`, `art`, `sound`, `render` | schema `direction` và `checkDirection` | máy; không ai xem bằng mắt |
| `art` | `art/<tên>.svg` hoặc `.png`/`.jpg`, `art/manifest.json` (`:2279`), `work/rejected-art/<tên>.svg`, `work/image-requests.json`, và các sổ đếm của `returns.mjs` (`art-returns`, `art-open`, `art-accepted`) | các hình `.svg`, `.png`, `.jpg` có, vì `render` băm cả thư mục `art/`. `manifest.json` không, và `work/` không | `checkSvg` cho từng hình, `checkRasterImage` cho ảnh raster; không có schema chạy trên file | đạo diễn, bằng `review-art` |
| `sound` | `music.json` (`:2427`) và `sfx.json` (`:2428`) | không theo tên. `render` băm các file `.wav` trong `media/kit/` mà `soundkit.py` tổng hợp ra | `checkMusic`; `vedee check` thêm schema `music` và `sfx` | máy: `PHASE_INFO.sound.acceptor` là `machine` (`satellites.mjs:42`); không ai nghe, chủ kênh nghe ở cổng `video` |
| `review-art` | `work/review-art.json` (`:2467`) | không | chỉ schema | không áp dụng |
| `review-video` | `work/review-video.json` (`:2595`); `review.json` do `vedee.mjs:1285` ghi, gồm cả các ghi chú về hình đã bị trả đủ hai lần (`refusedOpen`, `returns.mjs:52`) | `review.json` là đầu ra của pha `review`, không là đầu vào của pha nào. Đầu vào của `review` là `out/<id>.mp4` | chỉ schema | chủ kênh, cổng `video`, và cổng này chỉ mở khi đạo diễn không còn blocker (`videoGateProblems`, `lock.mjs:161`) |

Hai file khác đi vào `inputsOf` mà không do call nào ghi: `owner-notes.json` (do `vedee research --note`, đọc ở
`research`, `lock.mjs:69`) và `project.json` (quyết định `decision.angle`).

## 3. Các cách kiểm một câu trả lời

`ask()` (`llm.mjs:64`) nhận thêm `agent`, `role`, `phase`, `item`, `order` và có bốn đường, theo thứ tự thử:

1. `VEDEE_LLM_FIXTURES`: đọc `<call>.json`, không kiểm gì (`llm.mjs:66`).
2. Router, khi workspace bật nó (`wantsRouter`, `route-ask.mjs:46`; `ask` rẽ ở `llm.mjs:76`):
   `askRouted` (`route-ask.mjs:64`) chọn một nhà.
3. Chủ nhà (`backend() === "host"`, `llm.mjs:80`): `askHost` → `hostAsk` (`host.mjs:86`).
4. `claude -p` (`askAnthropicCli`) hoặc API (`askAnthropicApi`).

| Đường | Ai kiểm câu trả lời với schema |
|---|---|
| `cli` | Claude CLI ràng buộc đầu ra theo `--json-schema` (`providers/anthropic.mjs:36`). Vedee không chạy lại Ajv trên `data` |
| `api` | `output_config.format` kiểu `json_schema` (`providers/anthropic.mjs:134`). Cùng điều trên |
| `host` | `writeAnswer` kiểm bằng Ajv trên schema đã nằm trong phiếu (`host.mjs:153`); đáp án sai thì không ghi gì |
| fixture | không ai |

Sau đó, với 7 pha có schema cho file (`brief`, `angle`, `research`, `verify`, `script`, `direction`, `storyboard`),
`runPhase` (`vedee.mjs:332`) kiểm lại **file đã ghi** bằng `validateFile` (`vedee.mjs:348`,
`context.mjs:101`) rồi cộng lỗi của máy kiểm. Bảng pha → schema của file là `SCHEMA_OF`
(`context.mjs:26`), nay đọc từ `core/roles.json` (`phases.<pha>.fileSchema`); pha `sound` có
`validateOnRun: false`, nên `music.json` chỉ được kiểm bởi `vedee check`. Pha `art` không có schema cho file ở bước này;
`art` kiểm từng SVG và từng ảnh.

`vedee check` chạy lại phần lớn các kiểm máy trên file đã ghi, để file sửa tay hoặc nộp từ ngoài cũng bị giữ cùng chuẩn
(`allProblems`, `vedee.mjs:201`). Về schema:

- project, channel, script, storyboard, music và laws được validate như trước.
- `direction` đi qua `schemaProblems` (`vedee.mjs:245`, `core/cli/since.mjs:13`): trường mà
  schema bắt đầu đòi sau ngày một video được làm (`core/schemas/since.json`) không bị báo thiếu ở dự án tạo trước ngày
  đó. Thay cho regex `addedLater` cũ.
- `fileSchemaProblems` (`vedee.mjs:232`, `since.mjs:33`) validate thêm `1-brief.json`,
  `2-angles.json`, `3-research.json`, `3-verification.json`, `sfx.json` và `6-art-brief.json`; lỗi mang nhãn
  `[check file-schema]`, và `CHECK_SINCE` (`phases.mjs:921`) hạ nó thành cảnh báo cho dự án tạo trước
  2026-11-29.
- `art/manifest.json`, `work/image-requests.json` và `review.json` đã có schema (mục 5.9) nhưng `vedee check` chưa
  validate chúng.

## 4. Những thứ chung của mọi call

- **Luật.** `lawsFor` (`phases.mjs:115`) ghi luật thành văn xuôi `- [L-xxx] rule (why)` vào prompt của sáu chỗ:
  `script` (`:555`), `review-script` (`:681`), `storyboard` (`:1451`),
  `direction` (`:1730`), `art` (`:2223`), `sound` (`:2384`), và qua `directorIntro` cho hai lần
  xem của đạo diễn (`:2443`, pha `art` và `storyboard`). `brief`, `angle`, `research` và `verify` không có chỗ
  gọi `lawsFor`, và hiện không có luật nào khai `applies` cho bốn pha đó. Riêng phiếu giao việc (`askOrder`) mang luật
  của pha dưới dạng `{id, rule, why, check}` cho **mọi** call, tách khỏi chữ trong prompt.
- **Phiếu văn xuôi.** `workOrder` (`phases.mjs:154`) mở đầu prompt của năm call: `research.notes`
  (`:326`), `script` (`:545`), `storyboard` (`:1431`), `art` (`:2219`), `sound`
  (`:2378`). Tiêu chí lấy từ `ROLE_CRITERIA` (`:134`) cộng `acceptance` của `5-direction.json` qua
  `criteriaFor` (`:144`). Người giao việc (`LEAD`, `:151`) nay đọc từ `lead` của agent trong
  `roles.json`. Phiếu in khoá tiêu chí (`Role: art`), không in tên vai (`illustrator`); chữ này được golden giữ.
- **Tiêu chí lúc nghiệm thu.** Ba call review gọi lại `criteriaFor`: `review-script` với khoá `script`, `review-art` với
  `art`, `review-video` với `video`. `CRITERIA_ROLE` (`:153`, dùng cho `next --json`) đọc từ `roles.json`.
- **Nhật ký.** `logWork` (`phases.mjs:210`) thêm một mục vào `work/<tên>.json` cho `verify`, `review-script`,
  `review-art`, `review-video` và `submit`. Không nhầm với sổ `work/asks.json` (mục 5.5).
- **Golden.** `core/tests/prompts.golden.test.mjs` ghim chữ của 15 prompt, schema (băm), `search` và `effort` trong
  `core/tests/golden/asks/`; đổi một prompt là đổi các file này (bất biến I2, I5).

## 5. Các hợp đồng ngoài call

### 5.1. `core/roles.json`

Một file là nguồn duy nhất cho "ai làm, ai nhận" (`docs/archive/contracts-plan.md` §3.7). Ba khoá:

| Khoá | Nội dung |
|---|---|
| `agents` | 8 agent: chỉ `lead` (người giao việc, hoặc `null`). Khoá `acceptance` đã bỏ (30/11/2026, ADR 0013 mục 5): chỉ test đọc nó; tiêu chí nghiệm thu lấy từ `criteria` của `calls` và `acceptance` của `5-direction.json` |
| `calls` | 15 call: `agent`, `role`, `item`, `phase`, `schema` (của câu trả lời, hoặc `null`), `criteria` (khoá tiêu chí, hoặc `null`) |
| `phases` | 12 pha: `fileSchema` (schema của file dự án, hoặc `null`) và `validateOnRun` (chỉ `sound` đặt `false`) |

Người đọc: `ROLES` (`phases.mjs:26`: `callOf`, `schemaOf`, `LEAD`, `CRITERIA_ROLE`, `askOrder`), `buildOrder`
(`orders.mjs:26`), `PHASE_INFO` qua `makerOf` (`satellites.mjs:27`), `SCHEMA_OF`
(`context.mjs:26`) và `CALL_ROLES` (`route-ask.mjs:37`). Test X6/P5 ghim nội dung và cấm
`phases.mjs` tự ghi `agent`, `role`, `phase`, `item` (`contracts.test.mjs:166`, `:287`).

### 5.2. Phiếu giao việc `work-order` v1

Schema: `core/schemas/work-order.schema.json` (có `title`). Phong bì đóng (`additionalProperties: false`), `version` là
`1`.

| Trường | Ý |
|---|---|
| `version`, `id` | 1; `askId` của chủ nhà (call cộng 12 hex), nên id phiếu không đổi |
| `project`, `phase`, `call`, `agent`, `lead`, `role`, `item` | từ `roles.json`; `call` là enum 15 tên |
| `round`, `previous` | lượt thứ mấy; phán quyết lần trước (`$defs/verdict`: `target`, `ok`, `severity`, `fix`, `note`) hoặc `null` |
| `deliverable`, `criteria[]`, `laws[]`, `inputs[]` | thứ phải nộp (`WHAT_IS_MADE`); `criteriaFor`; `{id, rule, why, check}`; `{path, sha256}` của các file `ORDER_INPUTS` (`phases.mjs:164`) đang có |
| `needs` | `{output, vision, search, effort}`; `output` là `text`, `json`, `svg` hoặc `image` (`outputOf`, `orders.mjs:9`) |
| `reply` | `{schema, expects}`: id schema trả lời hoặc `null`, và lời dặn hình dạng (`expectsOf`, `host.mjs:79`) |
| `asset` | chỉ ở việc vẽ ảnh raster (5.7; schema còn cho `vector`, nhưng mã chưa dựng phiếu vector): `kind`, `medium`, `operation` (`generate` hoặc `edit`), `images[]`, `preserve[]`, `composition`, `output {aspect: square\|tall, minSide}`, `usedIn[]`. Phiếu `edit` có đúng một ảnh `role: source` (`contains`, `minContains`, `maxContains`: cần Ajv 2019-09) |
| `instructions` | `{system, user}`: prompt đã dựng, giống từng byte với cái gửi đi |
| `fingerprint`, `handIn` | `askFingerprint` của prompt; `{via: ask\|answer\|submit, ticket}` |

Cách phiếu đi:

- `buildOrder` (`orders.mjs:26`) dựng phiếu; `renderOrder` (`orders.mjs:58`) trả lại đúng prompt
  nó mang. `askOrder` (`phases.mjs:173`) dựng phiếu cho **mọi** lần hỏi trong pha, rồi gọi `ask({...request,
  system, user, order})`.
- Chỉ chủ nhà nhận phiếu: `hostAsk` đặt nó vào phiếu của chủ nhà (mục 5.3). Router bỏ phiếu khỏi mọi adapter khác
  (`route-ask.mjs:92`) và chỉ lấy `order.id` ghi vào sổ. `claude -p` và API chỉ nhận prompt.
- Phiếu không vào vân tay: một lần hỏi có hay không có phiếu đều ra cùng id.
- Không đoạn code chạy nào validate phiếu theo schema; chỉ test (`core/tests/orders.test.mjs`,
  `contracts.test.mjs:254`).
- Phiếu vẽ ảnh raster (`rasterOrder`, `phases.mjs:1955`) là phiếu duy nhất có `asset` và `handIn.via` là
  `submit`; xem 5.7.

### 5.3. Phiếu và câu trả lời của chủ nhà

Phiếu là `<dự án>/work/asks/<id>.json`, do `hostAsk` ghi (`host.mjs:86`). Id là tên call (chữ thường, ký tự
lạ thành `-`) cộng 12 ký tự hex đầu của vân tay (`askId`, `host.mjs:76`), khớp `^[a-z0-9.-]+-[0-9a-f]{12}$`
(`host.mjs:31`).

| Trường | Ý | Vào vân tay? |
|---|---|---|
| `version` | 1 (`host.mjs:39`); thiếu thì coi là 1; khác 1 thì từ chối (`checkVersion`, `host.mjs:41`) | không |
| `id`, `call`, `fingerprint` | tên, và băm của sáu thứ dưới | không |
| `agent`, `role`, `phase`, `item` | từ `callOf`; chỉ có khi người hỏi cho (`host.mjs:98`) | không |
| `system`, `user`, `schema`, `search`, `effort`, `images` | chính xác như `ask()` nhận | có (sáu thứ này là vân tay) |
| `expects` | mô tả chữ cho hình dạng câu trả lời | không |
| `order` | phiếu giao việc (5.2), khi người hỏi dựng một | không |

(`host.mjs:100`). Đổi một chữ của `system` hoặc `user` ra id mới: phiếu cũ thành mồ côi, và
`clearStaleTickets` (`host.mjs:141`) xoá phiếu chưa ai trả lời khi một lần chạy bắt đầu.

Câu trả lời là `<dự án>/work/answers/<id>.json`, do `writeAnswer` ghi một lần (file tạm rồi đổi tên,
`host.mjs:58`):

| Trường | Ý |
|---|---|
| `version` | 1 |
| `id`, `fingerprint` | khớp phiếu; câu trả lời chỉ được dùng khi `fingerprint` khớp (`hostAsk`, `host.mjs:91`) |
| `text`, `data`, `urls` | `data` có khi phiếu có schema; `urls` bắt buộc là mảng khi phiếu có `search` |
| `provider`, `model` | do chủ nhà tự khai, nên `declared` luôn `true` |
| `answeredAt` | thời điểm |

### 5.4. `vedee answer`

`vedee answer <dự án> <phiếu> <file> --provider <tên> --model <tên>` (`core/cli/answer.mjs:45`):

- Phiếu có schema: file là chính JSON cần trả (`readAnswerFile`, `answer.mjs:18`), nên không có chỗ ghi
  `version` (thiếu thì coi là 1). Phiếu không schema: văn bản thường, hoặc JSON `{text, urls?, version?}`.
- Từ chối, không ghi gì: phiếu không đang chờ; file không phải JSON; không khớp schema; thiếu `urls` khi phiếu có
  `search`; `text` rỗng; `version` khác 1.
- Sau khi nhận, ghi một `submission` vào sổ (`answer.mjs:71`): `via: "answer"`, `by` là provider và model
  người trả tự khai (`declared: true`, `access: null`), `promptHash` là vân tay của phiếu, `order` là `id` của phiếu
  giao việc nếu phiếu có mang, `item` và `role` lấy từ phiếu hoặc từ `CALL_ROLES`.
- Không lấy khoá dự án, để nhiều tác nhân phụ trả song song (sổ có khoá file riêng, mục 5.5).

### 5.5. `submission` v1 và sổ `work/asks.json`

Sổ là một file cho mỗi dự án: `{version: 1, asks: [<submission>...]}` (`readAsks`, `providers/ledger.mjs:25`).
Không có `orders.json` hay `submissions.json` riêng. Schema: `core/schemas/submission.schema.json` (có `title`), đóng.

| Trường | Ý |
|---|---|
| `version` | 1 (`SUBMISSION_VERSION`, `ledger.mjs:12`) |
| `order` | `id` phiếu giao việc, hoặc `null` khi không dựng phiếu |
| `project`, `item`, `agent`, `role` | như phiếu; `agent` có thể `null` |
| `by` | `{provider, access, model, declared}` |
| `via` | `ask`, `answer` hoặc `submit` |
| `files[]` | `{path, sha256}` của file ghi ra (chỉ ảnh có; câu trả lời chữ để trống) |
| `promptHash` | tuỳ đường (xem dưới) |
| `images` | `{sources[], references[]}` của ảnh đã dùng, khi vẽ ảnh |
| `usage` | `{input, output, searches, images?}` |
| `check?` | `{ok, problems[]}`, chỉ khi đã có máy kiểm thật; không có thì bỏ trường (sổ cũ có `ok: true` giả vẫn đọc được) |
| `at`, `call?`, `phase?`, `route?` | thời điểm; tên call; pha; cách router chọn (`interface`, `d11`, `reason`) |

**`check` vắng nghĩa là "chưa kiểm", không phải "đạt".** Chỉ `check.ok: true` mới nói máy đã kiểm và qua.

Bốn nơi ghi:

| Nơi ghi | `via` | `promptHash` | `check` |
|---|---|---|---|
| `askRouted` (`route-ask.mjs:96`) | `ask` | `askFingerprint` của lần hỏi | bỏ trường: máy kiểm của pha chạy sau, không vào sổ |
| `vedee answer` (`answer.mjs:71`) | `answer` | `fingerprint` của phiếu | bỏ trường |
| `vedee submit` (`vedee.mjs:955`) | `submit` | `sha(prompt)` (sha1, 12 hex) | kết quả `checkRasterImage` (qua thì mới ghi); `order` là id phiếu `art-<vân tay>` |
| `paintRaster` (`paint-raster.mjs:84`) | `ask` | sha256 của `[prompt, operation, preserve, composition, output]` | kết quả `checkRasterImage` thật |

Quy tắc ghi (`ledger.mjs`): `appendSubmission` (`:42`) từ chối bản ghi phạm schema (`submissionProblems`,
`:17`); nhiều người ghi cùng lúc qua khoá `asks.json.lock` (khoá chết sau 10 giây);
`recordSubmission` (`:104`) chỉ in cảnh báo khi không ghi được sổ, để một bài đã nhận không bị mất. Bản ghi cũ
không có `version` vẫn được đọc. Router đọc sổ qua `historyOf` (`:83`): provider làm gần nhất của mỗi
`item` (cho D11), số token API và số ảnh API đã dùng.

### 5.6. `vedee next --json` v2

`next` ở `core/cli/vedee.mjs:742`; chỉ đọc. Kết quả dựng ở `:858` và được kiểm bằng
`core/schemas/next.schema.json` ngay trước khi in (`:860`), nên người đọc không gặp hình dạng schema không
mô tả. Version là `NEXT_VERSION` = 2 (`:137`); v1 có `asks` và `items[].requests`, hai thứ đó không còn.

| Trường gốc | Ý |
|---|---|
| `version` | 2 |
| `project`, `channel`, `core` | id dự án, id kênh, `core/VERSION` |
| `guide` | đường dẫn `docs/guide/provider-guide.md` |
| `finished` | không còn việc nào |
| `items[]` | việc của pha chưa xong, hoặc một việc cho mỗi dòng song song (`PARALLEL`, `context.mjs:19`) |
| `orders[]` | mọi việc đang chờ một lần nộp |

Mỗi `items[]` (dựng ở `order`, `vedee.mjs:777`): `phase`, `state` (`pending`, `failed`, `out-of-date`,
`awaiting-approval`, `waiting-for-host`, `waiting-for-satellite`, `approved-but-out-of-date`, `edited-after-approval`),
`changed?`, `note?`, `maker`, `acceptor`, `deliverable`, `output`, `schema` (của **file dự án**), `inputs`, `laws`
(`{id, rule, check}`), `criteria`, `who` (`owner`, `satellite`, `host` hoặc `vedee`), `command`, `missing`, `satellite`.

Mỗi `orders[]` (`vedee.mjs:836`):

| `handIn.via` | Từ đâu | Trường |
|---|---|---|
| `answer` | phiếu của chủ nhà (`pendingTickets`, `vedee.mjs:749`) | `id`, `call`, `handIn {via, ticket}` (đường dẫn phiếu), `needs {schema, search, vision, effort}`, `expects?`, `order?` (phiếu giao việc trên phiếu), `images`, `command` (lệnh `vedee answer`) |
| `submit` | một ảnh raster cần vẽ (`rasterOrders`, `phases.mjs:2000`) | `id`, `call: "art"`, `handIn {via, item}`, `needs`, `images: []`, `order` (phiếu có `asset`, luôn có), `command` (lệnh `vedee submit`) |

### 5.7. Ảnh raster: phiếu `asset` và `vedee submit`

`image-request` v1 và schema của nó (`image-request.schema.json`) không còn. Việc vẽ một ảnh raster là một phiếu
giao việc có khối `asset`:

- `rasterOrder` (`phases.mjs:1955`) dựng phiếu của một ảnh: `id` là `art-` cộng 12 ký tự vân tay hình
  (`artFingerprint`, `:1914`); `item` là `art/<tên>`; `needs.output` là `image`; `reply.schema` là `null`;
  `handIn` là `{via: "submit", ticket: null}`; `asset` có `kind: "subject"`, `medium: "raster"`, `output: {aspect:
  "square", minSide: 1024}`, `usedIn` tính lúc dựng từ `artUsage` (không ghi vào `6-art-brief.json`, bất biến I4).
- `operation` là `edit` khi đạo diễn đã trả hình và hình còn nằm trong `art/` (ảnh đó là `source` duy nhất, ghi chú
  đạo diễn là `instruction`; `previous` mang phán quyết); ngược lại là `generate` với `images: []`. `references` chưa
  bao giờ có, và `composition` luôn `null`.
- Prompt của phiếu là `rasterOrderPrompt` (`:1931`) = `rasterPrompt` (`:1919`) kèm ghi chú
  đạo diễn đang đứng; `RASTER_FORBIDDEN` (`:1917`) liệt kê điều ảnh không được có, và `rasterPrompt` dựng câu cấm từ chính danh sách đó. `rasterItems`
  (`:1937`) là danh sách ảnh `medium: raster` của `6-art-brief.json`.
- Sổ đặt chỗ `work/image-requests.json` (`IMAGE_REQUESTS`, `:1922`; schema ở 5.9): lần đầu hỏi, ghi chú và
  số lần trả của từng ảnh, và số lần sửa hỏng (`rejected`).

`vedee submit <dự án> art/<tên> <file> --provider <tên> --model <tên> [--snapshot <id>] [--prompt-file <file>]`
(`vedee.mjs:888`):

| Bước | Điều Vedee làm |
|---|---|
| Nhận | chỉ `art/<tên>` mà `6-art-brief.json` khai `medium: raster`; từ chối nếu ảnh đã nộp đúng cho mô tả và phong cách này |
| Kiểm ảnh | `checkRasterImage(tên, file, {aspect: "square", paper})` (`vedee.mjs:911`, `raster.mjs:156`); lỗi thì không ghi gì |
| Prompt | `--prompt-file`, hoặc `rasterOrderPrompt` kèm ghi chú đạo diễn (`vedee.mjs:915`): khớp với phiếu đã phát |
| Ghi | `art/<tên>.<png\|jpg\|webp>`, xoá bản `.svg` cũ; `lock.art[tên]` = vân tay hình; `art/manifest.json` mục `art[tên]` và `provenance[tên]`; một `submission` vào sổ; nhật ký `work/submit.json` |
| Mở lại | nếu pha `art` đã `done`, xoá bản ghi lock của nó và đặt `pending`, để đạo diễn xem lại |

`manifest.provenance[tên]` = `{provider, model, snapshotId?, promptHash, references: [], at}` (schema ở 5.9). Ba nơi ghi:

| Nơi ghi | `promptHash` băm cái gì | `model` |
|---|---|---|
| `submit` (`vedee.mjs:949`) | sha1 12 hex của prompt như trên | chuỗi người nộp khai |
| công cụ ảnh Vedee tự chạy (`phases.mjs:2197`) | prompt `rasterPrompt` kèm ghi chú | `null` |
| ảnh vẽ qua router (`phases.mjs:2159`) | prompt của phiếu | model của nhà |

Không có `version` trong `manifest.json` hay `provenance`. `references` luôn là mảng rỗng.

Vẽ qua router (`paintRaster`, `providers/paint-raster.mjs:34`; gọi ở `phases.mjs:2132` khi workspace bật
router, `:2086`): hỏi `route` với `needsOf({output: "image", operation, references})`; từ chối phiếu
cũ khi sha256 của ảnh nguồn không khớp (`:41`); kiểm ảnh trước khi ghi, ảnh hỏng thì không ghi và rơi về vector;
một lần sửa hỏng được đếm (`rejected`) và sau `MAX_REJECTED_EDITS` = 2 lần thì hình để lại cho một người
(`phases.mjs:1885`). Chỉ hai cách vẽ có adapter ảnh: `openai:http` và `google:http` (`PAINTERS`, `paint-raster.mjs:29`; adapter ở `providers/images.mjs`).

### 5.8. `core/kinds.json`

Danh mục loại hình, một nguồn cho tên, khung và chữ mẫu cố định. Từ 30/11/2026 (ADR 0013 mục 5) file chỉ giữ trường mã đọc (`name`, `namePrefix`, `canvas.viewBox`, `description`, `usedIn`); các cột "Ai đặt", "medium", "Máy kiểm" dưới đây là tài liệu. `phases.mjs` đọc nó qua `KINDS` (`:28`) và
`fillKind` (`:30`); `BACKDROP_PREFIX` và tên `background-tile` lấy từ đây; `orderedArt` (`:2016`) dựng
danh sách hình `art()` vẽ và `reviewArt` xét.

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

### 5.9. Schema của file dự án

| Schema | File | Nối vào `vedee check`? |
|---|---|---|
| `art-brief` | `6-art-brief.json`: `{art: [{name, description, medium?, parts?, viewBox?}]}` | có (`fileSchemaProblems`) |
| `art-manifest` | `art/manifest.json`: `style`, `art` (tên → vân tay hoặc `null`), `provenance?` | chưa |
| `image-requests` | `work/image-requests.json`: tên → `{fingerprint, askedAt, note?, returns?, rejected?}` | chưa |
| `review-file` | `review.json`: `rounds[]`, `open[]`, `cover?` | chưa |

Cả bốn do `contracts.test.mjs` ghim với một mẫu qua và một mẫu hỏng (`:137`); `art-brief` còn được thử trên 4
file mẫu giả trong `core/tests/fixtures/synthetic`.

### 5.10. Hình dạng phán quyết

Bốn hình dạng, chưa gộp:

| Schema | Phần tử | Trường |
|---|---|---|
| `verification` | một claim | `id`, `verdict` (`supported`, `partly`, `unsupported`, `unverified`), `note` |
| `review-script` | một beat | `id`, `ok`, `severity`, `note` |
| `review-art` | một hình | `name`, `ok`, `severity`, `note` (từ P9 có `severity`) |
| `review-video` | một cảnh | `id`, `ok`, `severity`, `fix`, `note`; tuỳ chọn `codeKind`, `art` (tên các hình ghi chú nói tới, khi `fix` là `art`) |

`severity` là `blocker`, `minor` hoặc `none`; `fix` là `storyboard`, `art`, `code` hoặc `none`. Phiếu giao việc có hình
thứ năm cho `previous`: `{target, ok, severity, fix, note}` (`work-order.schema.json`, `$defs/verdict`). Quy tắc
"blocker thì `fix` không được là `none`" không nằm trong schema (schema trả lời đi vào prompt): `classifyReview`
(`phases.mjs:2506`) tìm ra, và `reviewVideo` hỏi lại một lần (`:2589`). Hình nào đạo diễn
trả bằng `fix: art` được tìm bằng `picturesNamed` (`:2496`) theo trường `art`, không đoán từ chữ của ghi
chú.

### 5.11. `vedee.tools.json`

Schema: `core/schemas/tools.schema.json` (có `title`). Khoá: `llm`, `providers[]`, `routing {quality, budget,
asyncSubmission}`, `image[]` (dạng cũ). Năng lực khai được: `text`, `structured-output`, `vision`, `image-generation`,
`image-edit`, `image-reference`, `svg-generation`, `web-search` (`CAPABILITIES`, `providers/registry.mjs:15`).

Nay chỉ còn một người mở file: `readToolsConfig` (`providers/config.mjs:37`) đọc và validate, và đưa cả `llm`
(`:84`) lẫn `image` ra. `readToolsConfigStrict` (`:93`) dừng khi file không phải JSON; `workspaceBackend`
(`llm.mjs:29`) và `loadImageTools` (`imagegen.mjs:31`) đọc qua nó. Lỗi schema vẫn chỉ vào
`problems` (các trường `image` cũ luôn được đọc rộng rãi). Dạng cũ vẫn đọc: `image[]` có `detect` và `run` là công cụ
dòng lệnh; có `satellite: true` là nhà vẽ ngoài, `waitMinutes` đọc thành `timeout` (`config.mjs:64`).

### 5.12. Router

Đường vào: `askRouted` (`route-ask.mjs:64`), chỉ khi workspace liệt kê provider, chính sách chất lượng, ngân
sách hoặc `asyncSubmission.art` và không ép backend (`wantsRouter`, `route-ask.mjs:46`).

| Bước | Hàm | Ghi chú |
|---|---|---|
| Năng lực cần | `needsOf` (`router.mjs:40`) | `structured-output` nếu có schema; `web-search` nếu có `search` hoặc tên call khớp `^(research\|verify)(\.\|$)\|^verification$` (`router.mjs:37`); `vision` nếu có ảnh; với ảnh: `image-edit` khi `operation` là `edit`, `image-reference` khi có ảnh tham chiếu, ngược lại `image-generation` |
| Chọn | `route` (`router.mjs:75`) | khả năng đã dò, ngân sách API (token và ảnh), D11, thứ tự chất lượng (`DEFAULT_QUALITY`, `router.mjs:19`) |
| Hạ cấp | `degrade` (`router.mjs:60`) | sửa ảnh hay vẽ theo tham chiếu mà không nhà nào làm được thì thành `image-generation`, và nói lý do; ảnh không ai vẽ được thì rơi về `svg-generation` |
| Vai và món | `roleOf` (`route-ask.mjs:40`) | `request.role`, `request.item` nếu có, không thì từ `CALL_ROLES` |
| Ghi | `recordSubmission` | sổ `work/asks.json` (5.5) |

Nhà (`ADAPTERS`, `route-ask.mjs:22`): `anthropic` cli và http, `openai` http và cli, `google` http và cli,
`antigravity` cli, `host`. Nhà không vào vân tay nào.

`CALL_ROLES` (`route-ask.mjs:37`) nay có đủ 15 call, đọc từ `roles.json`, nên mọi call có `role` và `item`
như bảng 2.1; call vắng mặt thì vẫn rơi về maker với `item` là tên call (`roleOf`).

### 5.13. Các file đếm lần trả (`work/`)

Do `core/cli/returns.mjs` giữ để một việc không lặp mãi:

| File | Ý |
|---|---|
| `work/art-returns.json` | số lần mỗi hình đã bị trả; tối đa `MAX_RETURNS` = 2 trong cả video (`returns.mjs:8`, `takeReturns` `:30`) |
| `work/art-open.json` | ghi chú về hình đã bị trả đủ hai lần; vào `review.json` mục `open` (`refusedOpen`, `:52`) và vẫn chặn cổng nếu là blocker |
| `work/art-accepted.json` | hình đạo diễn đã nhận, kèm băm file; hình đó không bị trả lại vì lỗi `minor` nếu chưa vẽ lại (`:60`) |
| `work/storyboard-notes.json` | ghi chú của đạo diễn về các cảnh, giữ tới khi storyboard áp xong (`returnStoryboardScenes`, `:118`) |
| `work/storyboard-rejected.json` | lần sửa storyboard vẫn lỗi, không thay storyboard đã duyệt (`phases.mjs:1571`) |

`vedee redo` xoá các file này khi làm lại pha tương ứng (`resetFrom`, `core/cli/lock.mjs:195`); phạm vi
của một lần `redo` là `phasesToReset` (`:187`): một dòng song song (storyboard và art; sound; voice)
không kéo dòng khác. `vedee resolve <dự án> storyboard` (`vedee.mjs:591`) xác nhận một lần sửa tay; `vedee resolve <dự án> direction` giữ direction khi kịch bản chỉ đổi chữ (kiểm checkDirection rồi ghi lock).

## 6. Chỗ trùng

Một sự thật nằm ở nhiều chỗ, mỗi chỗ có thể lệch. Sau W3, bảng "call → agent → role → item → schema" đã về một nguồn
(`roles.json`); còn lại:

| Chỗ trùng | Các nơi | Ghi chú |
|---|---|---|
| Tên file của từng pha | `FILES` (`phases.mjs`, chỉ 5 pha đầu), `outputOf` (`lock.mjs:14`), `PHASE_INFO.output` (`satellites.mjs:33`), `ORDER_INPUTS` (`phases.mjs:164`) | Bốn danh sách tên file, không cái nào đọc từ `roles.json` |
| Hai nghĩa của "schema" | `calls.<call>.schema` (câu trả lời) và `phases.<pha>.fileSchema` (file dự án) của `roles.json`; `next --json` nói schema của file | `storyboard` (`storyboard-draft` so với `storyboard`) và `sound` (`sound` so với `music`) là hai pha mà hai thứ khác tên |
| Phiếu văn xuôi và phiếu giao việc | `workOrder` (chữ, 5 call) và `buildOrder` (dữ liệu, mọi call) | Hai thứ cùng tên "work order", hai hình dạng; chữ in khoá tiêu chí thay tên vai |
| Luật gửi tác nhân | `lawsFor` (văn xuôi), `askOrder` và `rasterOrder` (`{id, rule, why, check}`), `next --json` `items[].laws` (`{id, rule, check}`) | Một nguồn (`laws.json`) cho ra ba hình dạng |
| Hình dạng phán quyết | `verification`, `review-script`, `review-art`, `review-video`, và `previous` của phiếu | Năm hình dạng cho một việc: nói "đạt hay chưa" (5.10) |
| Phiếu vẽ vector và phiếu vẽ raster | `art()` đưa vào prompt các mục JSON có `usedIn`, `directorNote`, `current`, `references`; `rasterOrder` dựng phiếu có `asset` | Cùng một việc "vẽ lại hình đạo diễn trả", hai cách nói; phiếu `asset` chỉ có cho raster |
| Hàm băm | `askFingerprint` (sha256, `host.mjs:66`); `artFingerprint` (sha1, `phases.mjs:1914`); `promptHash` của `provenance` (sha1 12 hex); `promptHash` của sổ (vân tay lần hỏi, vân tay phiếu, sha1 12 hex, hay sha256 của `[prompt, operation, …]`, 5.5) | Nhiều hàm băm cho nhiều thứ khác nhau; chỉ `askFingerprint` quyết định id phiếu |
| Người ghi `manifest.provenance` | `submit`, công cụ ảnh Vedee tự chạy, ảnh vẽ qua router (5.7) | Ba nơi ghi cùng một hình dạng, không có schema chạy lúc ghi |
| Nơi ghi nhận một bài nộp | `provenance` (trong manifest), sổ `work/asks.json`, nhật ký `work/submit.json`, `work/image-requests.json` | Bốn nơi nhớ ai làm gì; sổ là nguồn chính thức (3.6 của kế hoạch), ba nơi kia còn |
| Cùng một thứ ghi hai lần theo hai đường | `answer` ghi `work/answers/<id>.json` và một mục sổ | Câu trả lời đầy đủ nằm ở `answers/`, sổ chỉ là bản ghi hành chính |

## 7. Chỗ trống

Cái hợp đồng cần mà hiện không có:

| Chỗ trống | Hiện trạng |
|---|---|
| Phiếu giao việc không được validate khi chạy | Chỉ test validate (`orders.test.mjs`, `contracts.test.mjs:254`); `buildOrder` không gọi Ajv |
| Phiếu giao việc chỉ tới chủ nhà và `next` | `claude -p`, API và mọi adapter router khác không nhận phiếu (`route-ask.mjs:92`), chỉ nhận prompt |
| Lock không băm prompt | Lock băm byte của file (`lock.mjs:49`), nên sửa `5-direction.json` làm `storyboard`, `art`, `sound` cũ |
| Ba schema chưa nối vào `vedee check` | `art-manifest`, `image-requests`, `review-file` có schema và test, nhưng `allProblems` không validate chúng (5.9) |
| Phần lớn schema vẫn không có `title` | 8 trong 26 schema có `title`; 18 schema (các schema của pha, của câu trả lời, `channel`, `project`, `laws`, `music`, `sfx`, `sound`, `storyboard`…) chưa có |
| `review-video` cho phép blocker đi kèm `fix: none` | Schema cho phép (không đặt `if/then` vì schema đi vào prompt); `classifyReview` bắt và hỏi lại một lần (5.10). Lần trả lời thứ hai vẫn có thể còn blocker như vậy; nó nằm trong `inCode` và vẫn chặn cổng |
| Sổ không ghi kết quả máy kiểm của pha | Đã bớt giả: `ask` và `answer` bỏ trường `check` (máy kiểm của pha chạy sau, chưa vào sổ); chỉ `paintRaster` và `submit` ghi kết quả kiểm thật |
| Câu trả lời chữ không có `files` trong sổ | `files` rỗng với `ask` và `answer`; file dự án do pha ghi sau đó |
| Không ai nghe tiếng | `PHASE_INFO.sound.acceptor` là `machine`; không call review nào xem hay nghe nó, `review-video` chỉ nhận ảnh |
| Phiếu raster chưa dùng hết khối `asset` | `references` luôn rỗng, `composition` luôn `null`, `kind` luôn `subject`; năng lực `image-reference` có ở router nhưng không phiếu nào đòi |
| `kind` của `asset` chưa gắn với `kinds.json` | Schema chỉ kiểm dạng kebab-case (5.8) |
| `manifest.json` và `provenance` không có `version` | Chỉ phiếu giao việc, `submission`, phiếu và `next` có `version` |
| `angle.notes` và `angle` có `item` khác nhau | D11 không nối chúng (mục 2.1); không gây hại vì cả hai là maker |
| Pha `direction` chỉ có máy nghiệm thu | `checkDirection` là người duy nhất; không có call review cho `direction` |

## 8. Mười lăm tên call đóng băng

`brief`, `angle.notes`, `angle`, `research.notes`, `research`, `script`, `verify.notes`, `verification`,
`review-script`, `storyboard`, `direction`, `art`, `sound`, `review-art`, `review-video`.

Đóng băng vì nhiều thứ khoá theo chính chữ đó:

- **id phiếu của chủ nhà** là tên call cộng vân tay (`askId`, `host.mjs:76`); `vedee answer` và mọi phiên đang
  chạy dở tìm phiếu theo id; id của phiếu giao việc cũng là `askId`.
- **`roles.json`**: khoá của `calls` là tên call, và `CALL_ROLES`, `SCHEMA_OF`, `PHASE_INFO` đọc từ đó.
- **Fixture** là file `<call>.json` (`llm.mjs:66`, `core/tests/fake-host.mjs`); đổi tên call thì e2e mất
  fixture.
- **Golden prompt** là file `core/tests/golden/asks/<call>.txt`.
- **Router** nhận ra call đọc web bằng regex trên tên (`router.mjs:37`); sổ `work/asks.json` ghi tên call.
- **Test X1** ghim đúng 15 tên theo đúng thứ tự (`core/tests/contracts.test.mjs:74`) và enum `call` của
  `work-order` phải khớp (`:254` và các test lân cận). Đổi hay thêm một tên là đổi các test này, và theo nguyên
  tắc I10 của [contracts-plan.md](../archive/contracts-plan.md) §4 thì phải có lý do ghi trong PR.

## 9. So với bản kiểm kê đầu (`520b471`) và kế hoạch §2

Đã đúng với mã ở `cb402a9` (mục đánh dấu "xong" nghĩa là hết là chỗ trùng hay chỗ trống):

- **Xong**: mỗi call mang `agent`, `role`, `phase`, `item` (`callOf`); `roles.json` là nguồn duy nhất cho các bảng call,
  schema, vai (P5); phiếu giao việc có schema và được dựng cho mọi call (X6, P6); `makeChecked` chung (P7); sổ
  `work/asks.json` với `submission` v1 (K5); `next --json` v2 có `orders[]` (K5); `kinds.json` (P8); `review-art`
  có `severity`, `review-video` có `art[]` (P9); kiểm nhạc `music-motif`, `loop-closure`, `register` (P11); mọi
  `CALL_ROLES` đủ 15 call; luật `applies: script` đã vào prompt `script` và `review-script`; `promptHash` của `submit` nay
  khớp phiếu đã phát; `backdrop-backdrop-…` bị chặn bằng `stripBackdropPrefix` (check `backdrop-name`); `vedee.tools.json`
  chỉ còn một người đọc; `SCHEMA_OF` đọc từ `roles.json`.
- **Thay thế**: `image-request` v1 và `core/schemas/image-request.schema.json` không còn; phiếu ảnh là phiếu giao việc có
  `asset` (5.7). `asks[]` và `items[].requests` của `next --json` v1 không còn.
- **Mới ở ngoài kế hoạch**: `vedee resolve <dự án> storyboard`, `since.json` và `fileSchemaProblems`, các file đếm lần
  trả (5.13), vẽ ảnh qua router với `image-edit` và `image-reference` (5.7, 5.12).
- **Còn nguyên**: các chỗ ở mục 6 và 7.
