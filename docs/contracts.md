# Hợp đồng giữa Vedee và các tác nhân: bản kiểm kê

Trạng thái: hiện trạng, đúng với `origin/main` commit **`520b471`** (28/11/2026, core 0.2.36, sau #91). Mọi chỗ dẫn
`file:dòng` trong tài liệu này đúng ở commit đó; sang commit khác, số dòng sẽ lệch, tìm theo tên hàm.

Tài liệu này mô tả cái **đang có**. Cái sẽ làm nằm ở [contracts-plan.md](contracts-plan.md); nếu hai tài liệu khác
nhau về hiện trạng thì tài liệu này đúng và mục 9 ghi chỗ kế hoạch đã cũ.

## 1. Cách đọc

- **`call`**: tên một lần hỏi mô hình, truyền cho `ask()` (`core/pipeline/llm.mjs:67`). Có 15 tên, đóng băng (mục 8).
- **`agent`** là vai tác nhân (strategist, researcher, illustrator…). Trong code, vai này nằm ở `PHASE_INFO.maker`
  (`core/pipeline/satellites.mjs:24`) theo **pha**, chưa có theo call. Cột `agent` dưới đây ghép call với vai bằng
  cách đọc pha chứa nó.
- **`role`** là thế đứng `maker` hoặc `reviewer` của `ask()` và router. Không call site nào truyền `role`: router lấy
  mặc định từ `CALL_ROLES` (`core/pipeline/providers/route-ask.mjs:35`) theo tên call, và bảng đó chỉ có 10 trong 15
  call (mục 5.8).
- **Vân tay lần hỏi** (`askFingerprint`, `core/pipeline/host/host.mjs:66`) băm sáu thứ: `system`, `user`, `schema`,
  `search`, `effort`, ảnh (theo nội dung). Không có gì khác vào đó. Chỉ chủ nhà (provider `host`) dùng nó, để đặt
  id phiếu.
- **`inputsOf`** (`core/cli/lock.mjs:42`) là danh sách thứ mỗi pha đọc, băm vào `project.lock.json`. Một file nằm
  trong `inputsOf` thì sửa nó làm các pha sau cũ đi.

## 2. Mười lăm call

Ba bảng dưới cùng một thứ tự và cùng khoá `call`; ghép lại là một dòng cho mỗi call.

### 2.1. Ai, hỏi gì, nhận gì

| call | pha | agent | `role` | schema trả lời | fixture | `effort` | `search` | ảnh |
|---|---|---|---|---|---|---|---|---|
| `brief` | `brief` | strategist | maker | `brief` | `brief.json` | low | 0 | không |
| `angle.notes` | `angle` | strategist | maker | không (văn bản) | không | medium | 6 | không |
| `angle` | `angle` | strategist | maker | `angles` | `angle.json` | high | 0 | không |
| `research.notes` | `research` | researcher | maker | không (văn bản, có tìm kiếm) | không | high | 15 | không |
| `research` | `research` | researcher | maker | `research` | `research.json` | medium | 0 | không |
| `script` | `script` | scriptwriter | maker | `script` | `script.json` | high | 0 | không |
| `verify.notes` | `verify` | editor | reviewer | không (văn bản, có tìm kiếm) | không | high | 6 | không |
| `verification` | `verify` | editor | reviewer | `verification` | `verification.json` | medium | 0 | không |
| `review-script` | `script` (lần đọc của biên tập) | editor | reviewer | `review-script` | `review-script.json` | high | 0 | không |
| `storyboard` | `storyboard` | scene-designer | maker | `storyboard-draft` | `storyboard.json` | high | 0 | không |
| `direction` | `direction` | director | maker | `direction` | `direction.json` | high | 0 | không |
| `art` | `art` | illustrator | maker | `art` | `art.json` | high | 0 | không |
| `sound` | `sound` | sound-designer | maker | `sound` | `sound.json` | medium | 0 | không |
| `review-art` | `art` (lần xem của đạo diễn) | director | reviewer | `review-art` | `review-art.json` | medium | 0 | tờ minh hoạ (`sheet`) |
| `review-video` | `review` | director | reviewer | `review-video` | `review-video.json` | high | 0 | ảnh từng cảnh, dải, chuyển động |

Nguồn của bảng:

- Tên call và schema: bảng `CALL_ANSWER_SCHEMA` ghim ở `core/tests/contracts.test.mjs:17` (test X1). Fixture có
  mặt cho đúng 12 call có schema, `FIXTURE_EXCEPTIONS` rỗng (`contracts.test.mjs:42`); 3 call văn bản (`*.notes`)
  không có fixture vì `ask()` trả `"(fixture notes)"` khi có `VEDEE_LLM_FIXTURES` (`llm.mjs:72`).
- `effort`, `search`, ảnh: ở chính lời gọi `ask` của call đó (số dòng ở bảng 2.2).
- `role`: đúng như bảng gốc của kế hoạch; `PHASE_INFO` không lưu `role`. Chỉ `review-art` và `review-video` được xem
  ảnh (`images:` ở `phases.mjs:2021` và `phases.mjs:2095`).
- Schema của câu trả lời khác schema của file dự án ở hai chỗ: `storyboard` trả `storyboard-draft` rồi
  `convert` đổi thành file `6-storyboard.json` theo schema `storyboard`; `sound` trả `sound` rồi tách thành
  `music.json` (schema `music`) và `sfx.json` (schema `sfx`).

### 2.2. Prompt dựng ở đâu, máy kiểm gì, mấy vòng làm lại

"Prompt dựng ở đâu" là hàm rồi dòng của lời gọi `ask`; chuỗi `user` nằm ngay dưới dòng đó (riêng `script`,
`storyboard`, `direction`, `sound`, `art` nằm ở biến `base` hoặc ngay trong lời gọi, dòng ghi ở ngoặc).
Toàn bộ nằm trong `core/pipeline/phases.mjs`. Mọi call dùng chung `system(channel)` (`phases.mjs:156`).

| call | prompt dựng ở | máy kiểm câu trả lời | vòng làm lại |
|---|---|---|---|
| `brief` | `brief()` `:170`, `ask` `:172` | khoảng `targetSeconds` của kênh (`:191-192`) | 0: có lỗi thì pha thất bại |
| `angle.notes` | `angle()` `:198`, `ask` `:200` | không | 0 |
| `angle` | `angle()` `:198`, `ask` `:212` | 3 đến 5 góc, `recommended` có thật (`:235-236`) | 0 |
| `research.notes` | `research()` `:250`, `ask` `:258`, phiếu `workOrder` `:263` | không | 0 |
| `research` | `research()` `:250`, `ask` `:280` | `checkResearch` `:311`: URL hợp lệ và có trong kết quả tìm, claim có nguồn, ít nhất 6 claim dùng được | 0 trong pha; biên tập trả lại một lần (xem `verify`) |
| `script` | `script()` `:472`, `base` `:482`, `ask` `:533` và `:539` | `checkScript` `:415` | 1 vòng tự sửa trong pha (`:537`); thêm tối đa 2 lần biên tập trả (`vedee.mjs:1099`) |
| `verify.notes` | `verify()` `:559`, `ask` `:563` | không | 0 trong pha |
| `verification` | `verify()` `:559`, `ask` `:583` | thiếu phán quyết, hoặc dưới 6 claim sống sót (`:597-598`) | 0 trong pha; `verifyChecked` chạy lại tối đa một lần sau khi trả `research` (`vedee.mjs:1065`, `:1080-1086`) |
| `review-script` | `reviewScript()` `:604`, `ask` `:608` | không (chỉ schema) | tối đa 2 lần xem (`vedee.mjs:1099`); mỗi lần có blocker thì chạy lại `script` |
| `storyboard` | `storyboard()` `:1266`, `base` `:1281`, `ask` `:1393` và `:1398` | `checkStoryboard` `:1063`, `checkArtBrief` `:1199`, tên minh hoạ kebab-case và tối đa 12 minh hoạ mới (`:1386-1387`) | tối đa 2 vòng tự sửa (`:1396`); đạo diễn có thể trả thêm một lượt (`vedee.mjs:1164`) |
| `direction` | `direction()` `:1545`, `base` `:1553`, `ask` `:1617` và `:1622` | `checkDirection` `:1470` | tối đa 2 vòng tự sửa (`:1620`) |
| `art` | `art()` `:1751`, `drawBatch` `:1831`, `ask` `:1837` | `checkSvg` `:1231` cho từng hình, thêm `checkSilhouette` `:1210` khi dùng trong cảnh morph | tối đa 2 vòng cho mỗi lô 4 hình (`:1835`); đạo diễn trả tối đa 2 lần (`vedee.mjs:1124`) |
| `sound` | `sound()` `:1939`, `base` `:1944`, `ask` `:1980` và `:1984` | `checkMusic` `:1923` cộng khoảng `pitch`, `brightness`, `decay` (`:1975-1977`) | 1 vòng tự sửa (`:1983`) |
| `review-art` | `reviewArt()` `:2013`, `ask` `:2016`, mở đầu `directorIntro` `:2005` | không (chỉ schema) | tối đa 2 lần xem (`vedee.mjs:1124`); hết 2 lần thì cái gì đang đứng được nhận |
| `review-video` | `reviewVideo()` `:2089`, `ask` `:2090`, mở đầu `directorIntro` `:2005` | `classifyReview` `:2043` chỉ chia việc, không bác câu trả lời | 2 lần xem: trước và sau một lượt sửa (`vedee.mjs:1151`, `:1164-1177`) |

Ghi chú: "vòng làm lại" ở cột cuối đếm số lần Vedee hỏi lại **cùng call**; vòng của người trả việc (đạo diễn, biên
tập) chạy lại một pha chứa call khác, nên có chữ "trả".

### 2.3. File ghi ra, vào vân tay, ai kiểm, ai nghiệm thu

"Trong `inputsOf`" nghĩa là một pha khác đọc file này **theo tên** và băm nó (`core/cli/lock.mjs:42-100`).
"Ai kiểm" là ai kiểm câu trả lời trước khi nó thành file dự án; xem mục 3 cho hai cách kiểm theo từng backend.
"Ai nghiệm thu" là ai quyết định kết quả đạt, đúng như code chạy (không phải `PHASE_INFO.acceptor`).

| call | file ghi (ở đâu) | trong `inputsOf`? | ai kiểm | ai nghiệm thu |
|---|---|---|---|---|
| `brief` | `1-brief.json` (`:190`) | có: pha `angle`, `research`, `script` | schema `brief` (`runPhase`, `vedee.mjs:330`) và máy | máy; không có cổng |
| `angle.notes` | không (văn bản đi tiếp vào call `angle`) | không | không | không |
| `angle` | `2-angles.json` (`:232`) | có: `research`, `script` | schema `angles` và máy | chủ kênh, cổng `angle` (`context.mjs:22`) |
| `research.notes` | không (văn bản đi tiếp vào call `research`) | không | không | không |
| `research` | `3-research.json` (`:301`) | có: `verify`, `script` | schema `research` và `checkResearch` | biên tập, bằng pha `verify` |
| `script` | `4-script.json` (`:548`) | có: `direction`, `storyboard`, `voice`, `render` | schema `script` và `checkScript` | biên tập (`review-script`, tối đa 2 lần), rồi chủ kênh ở cổng `script` |
| `verify.notes` | không (văn bản đi tiếp vào call `verification`) | không | không | không |
| `verification` | `3-verification.json` (`:593`), bản ghi `work/verify.json` (`:599`) | file chính có: `script`. `work/verify.json` không | schema `verification` và máy | máy: không ai xem lại phán quyết của biên tập |
| `review-script` | `work/review-script.json` (`:627`) | không | chỉ schema (backend hoặc chủ nhà) | không áp dụng: đây là chính lần nghiệm thu |
| `storyboard` | `6-storyboard.json` (`:1407`) và `6-art-brief.json` (`:1408`) | có cả hai: `6-storyboard.json` ở `render`; `6-art-brief.json` ở `art` | schema `storyboard` trên file đã đổi, `checkStoryboard` | đạo diễn, bằng `review-video` (không có lần xem riêng cho storyboard); cuối cùng chủ kênh ở cổng `video` |
| `direction` | `5-direction.json` (`:1631`) | có: `storyboard`, `art`, `sound`, `render` | schema `direction` và `checkDirection` | máy; không ai xem bằng mắt |
| `art` | `art/<tên>.svg`, `art/manifest.json` (`:1898`), `work/rejected-art/<tên>.svg` | các hình `.svg`, `.png`, `.jpg` có, vì `render` băm cả thư mục `art/`. `manifest.json` không, và `work/` không | `checkSvg` cho từng hình; không có schema cho file | đạo diễn, bằng `review-art` |
| `sound` | `music.json` (`:1989`) và `sfx.json` (`:1990`) | không theo tên. `render` băm các file `.wav` trong `media/kit/` mà `soundkit.py` tổng hợp ra | `checkMusic`; `vedee check` thêm schema `music` | không ai: `PHASE_INFO.sound.acceptor` ghi `director`, nhưng `review-art` chỉ xem tờ hình và `review-video` chỉ xem ảnh |
| `review-art` | `work/review-art.json` (`:2033`) | không | chỉ schema | không áp dụng |
| `review-video` | `work/review-video.json` (`:2127`); `review.json` do `vedee.mjs:1180` ghi | `review.json` là đầu ra của pha `review`, không là đầu vào của pha nào. Đầu vào của `review` là `out/<id>.mp4` | chỉ schema | chủ kênh, cổng `video`, và cổng này chỉ mở khi đạo diễn không còn blocker (`videoGateProblems`, `lock.mjs:135`) |

Hai file khác đi vào `inputsOf` mà không do call nào ghi: `owner-notes.json` (do `vedee research --note`, đọc ở
`research`, `lock.mjs:52`) và `project.json` (quyết định `decision.angle`).

## 3. Hai cách kiểm một câu trả lời

`ask()` (`llm.mjs:67`) có bốn đường, theo thứ tự thử:

1. `VEDEE_LLM_FIXTURES`: đọc `<call>.json`, không kiểm gì (`llm.mjs:69-73`).
2. Router, khi workspace bật nó (`wantsRouter`, `route-ask.mjs:53`): `askRouted` (`route-ask.mjs:99`) chọn một nhà.
3. Chủ nhà (`backend() === "host"`): `askHost` → `hostAsk` (`host.mjs:82`).
4. `claude -p` (`askAnthropicCli`) hoặc API (`askAnthropicApi`).

| Đường | Ai kiểm câu trả lời với schema |
|---|---|
| `cli` | Claude CLI ràng buộc đầu ra theo `--json-schema` (`providers/anthropic.mjs:34`). Vedee không chạy lại Ajv trên `data` |
| `api` | `output_config.format` kiểu `json_schema` (`providers/anthropic.mjs:132`). Cùng điều trên |
| `host` | `writeAnswer` kiểm bằng Ajv trên schema đã nằm trong phiếu (`host.mjs:145`); đáp án sai thì không ghi gì |
| fixture | không ai |

Sau đó, với 7 pha có `SCHEMA_OF` (`brief`, `angle`, `research`, `verify`, `script`, `direction`, `storyboard`;
`core/cli/context.mjs:24`), `runPhase` (`vedee.mjs:314`) kiểm lại **file đã ghi** bằng `validateFile`
(`vedee.mjs:330`, `context.mjs:95`) rồi cộng lỗi của máy kiểm. Pha `art` và `sound` không có schema cho file ở bước
này; `art` kiểm từng SVG, `sound` kiểm `checkMusic`. Hai lần xem của đạo diễn và của biên tập (`review-*`) không có
bước kiểm nào ngoài schema ở đường tương ứng.

`vedee check` chạy lại phần lớn các kiểm máy trên file đã ghi, để file sửa tay hoặc nộp từ ngoài cũng bị giữ cùng
chuẩn (`allProblems`, `vedee.mjs:188`). Nó chỉ validate schema cho project, channel, script, storyboard, direction,
music, laws. Với `direction`, các trường thêm về sau được miễn bằng regex `addedLater` (`vedee.mjs:222`).

## 4. Bốn thứ chung của mọi call

- **Luật.** `lawsFor` (`phases.mjs:101`) ghi luật thành văn xuôi `- [L-xxx] rule (why)` và được gọi cho bốn pha:
  `storyboard` (`:1301`), `direction` (`:1560`), `art` (`:1845`), `sound` (`:1950`), và qua `directorIntro` cho hai
  lần xem của đạo diễn (`:2009`, pha `art` và `storyboard`). **Không có chỗ nào gọi `lawsFor` cho `script`**,
  trong khi L-013 và L-014 khai `applies: ["script", "storyboard"]` (`core/laws.json`): lời nhắc L-014 ở prompt
  của `script` được viết tay trong chuỗi (`phases.mjs:489`), L-013 thì không có lời nhắc ở đó.
- **Phiếu giao việc.** `workOrder` (`phases.mjs:137`) chỉ mở đầu prompt của năm call: `research.notes` (`:263`),
  `script` (`:482`), `storyboard` (`:1281`), `art` (`:1841`), `sound` (`:1944`). Tiêu chí lấy từ `ROLE_CRITERIA`
  (`:120`) cộng `acceptance` của `5-direction.json` qua `criteriaFor` (`:130`). Phiếu in khoá tiêu chí
  (`Role: art`), không in tên vai (`illustrator`).
- **Tiêu chí lúc nghiệm thu.** Ba call review gọi lại `criteriaFor`: `review-script` với khoá `script`
  (`phases.mjs:620`), `review-art` với `art`, `review-video` với `video`.
- **Nhật ký.** `logWork` (`phases.mjs:147`) thêm một mục vào `work/<tên>.json` cho `verify`, `review-script`,
  `review-art`, `review-video` và `submit`.

## 5. Các hợp đồng ngoài call

### 5.1. `vedee next --json`

`next` ở `core/cli/vedee.mjs:699`; chỉ đọc. Gói kết quả dựng ở `:790`.

| Trường gốc | Ý |
|---|---|
| `version` | 2 (`NEXT_VERSION` trong `vedee.mjs`; schema `core/schemas/next.schema.json`). Bản 1 có từ K1; K5 thay thẳng bằng bản 2, không phát song song. `HOST_CONTRACT_VERSION` = 1 (`host.mjs`) là của phiếu và câu trả lời |
| `project`, `channel`, `core` | id dự án, id kênh, `core/VERSION` |
| `guide` | đường dẫn `docs/satellite-guide.md` |
| `finished` | không còn việc nào |
| `items[]` | việc của pha chưa xong, hoặc một việc cho mỗi dòng song song (`PARALLEL`, `context.mjs:19`) |
| `orders[]` | từ K5, thay `asks[]` và `items[].requests` của bản 1: mỗi việc đang chờ nộp, của chủ nhà (`handIn.via: "answer"`, từ `pendingTickets`) hoặc ảnh raster cần vẽ (`handIn.via: "submit"`) |

Mỗi `items[]` (dựng ở `order`, `vedee.mjs:734`):

| Trường | Ý |
|---|---|
| `phase`, `state` | pha và `pending`, `failed`, `out-of-date`, `awaiting-approval`, `waiting-for-host`, `waiting-for-satellite`, `approved-but-out-of-date`, `edited-after-approval` |
| `changed?`, `note?` | đầu vào đã đổi; ghi chú của pha |
| `maker`, `acceptor`, `deliverable`, `output` | từ `PHASE_INFO` (`satellites.mjs:24`), `output` theo `outputOf` (`lock.mjs:14`) |
| `schema` | `core/schemas/<PHASE_INFO.schema>.schema.json` hoặc `null`. Đây là schema của **file dự án**, không phải của câu trả lời (xem mục 6, dòng "Hai nghĩa của schema") |
| `inputs` | các file `.json` có thật trong `inputsOf` |
| `laws` | `[{id, rule, check}]` |
| `criteria` | `criteriaFor`, chỉ cho pha có khoá trong `CRITERIA_ROLE` (`vedee.mjs:704`) |
| `who` | `owner`, `satellite`, `host` hoặc `vedee` |
| `command` | danh sách lệnh để chạy |
| `missing` | thứ máy này thiếu cho pha |
| `satellite` | `raster` cho `art`, `planned` hoặc `never` cho các pha khác |
Bản 1 còn `requests?` ở đây (phiếu ảnh raster); bản 2 bỏ, chuyển thành phần tử `orders[]` (5.5).

Mỗi `orders[]`: `id`, `call`, `handIn` (`{via: "answer", ticket}` hoặc `{via: "submit", item}`), `needs {schema, search, vision, effort}`,
`expects?`, `order?` (work-order v1, có ở phiếu chủ nhà khi phiếu được dựng từ một đơn; chưa có ở raster, P10 sẽ thêm),
`request?` (image-request v1, chỉ với `submit`), `images`, `command` (lệnh nộp mẫu).

### 5.2. Phiếu của chủ nhà

Phiếu là `<dự án>/work/asks/<id>.json`, do `hostAsk` ghi (`host.mjs:82`). Id là tên call (chữ thường, ký tự lạ
thành `-`) cộng 12 ký tự hex đầu của vân tay (`askId`, `host.mjs:76`), khớp `^[a-z0-9.-]+-[0-9a-f]{12}$`
(`host.mjs:31`).

| Trường | Ý | Vào vân tay? |
|---|---|---|
| `version` | 1 (`host.mjs:39`); thiếu thì coi là 1; khác 1 thì từ chối (`checkVersion`, `host.mjs:41`) | không |
| `id`, `call`, `fingerprint` | tên, và băm của sáu thứ dưới | không |
| `system`, `user`, `schema`, `search`, `effort`, `images` | chính xác như `ask()` nhận | có (sáu thứ này là vân tay) |
| `expects` | mô tả chữ cho hình dạng câu trả lời | không |

Đổi một chữ của `system` hoặc `user` ra id mới: phiếu cũ thành mồ côi, và `clearStaleTickets` (`host.mjs:133`)
xoá phiếu chưa ai trả lời khi một lần chạy bắt đầu. Phiếu **không** có `phase`, `item`, `agent` hay `role`.

### 5.3. Câu trả lời của chủ nhà và `vedee answer`

`<dự án>/work/answers/<id>.json`, do `writeAnswer` ghi (`host.mjs:145`) một lần (ghi vào file tạm rồi đổi tên, `host.mjs:58`).

| Trường | Ý |
|---|---|
| `version` | 1 |
| `id`, `fingerprint` | khớp phiếu; câu trả lời chỉ được dùng khi `fingerprint` khớp (`hostAsk`, `host.mjs:87`) |
| `text`, `data`, `urls` | `data` có khi phiếu có schema; `urls` bắt buộc là mảng khi phiếu có `search` |
| `provider`, `model` | do chủ nhà tự khai, nên `declared` luôn `true` |
| `answeredAt` | thời điểm |

`vedee answer <dự án> <phiếu> <file> --provider <tên> --model <tên>` (`core/cli/answer.mjs:43`):

- Phiếu có schema: file là chính JSON cần trả (`readAnswerFile`, `answer.mjs:16`), nên không có chỗ ghi `version`
  (thiếu thì coi là 1). Phiếu không schema: văn bản thường, hoặc JSON `{text, urls?, version?}`.
- Từ chối, không ghi gì: phiếu không đang chờ; file không phải JSON; không khớp schema; thiếu `urls` khi phiếu có
  `search`; `text` rỗng; `version` khác 1.
- Không lấy khoá dự án, để nhiều tác nhân phụ trả song song.

### 5.4. `vedee submit` và `manifest.provenance`

`submit` ở `vedee.mjs:817`: `vedee submit <dự án> art/<tên> <file> --provider <tên> --model <tên> [--snapshot <id>] [--prompt-file <file>]`.

| Bước | Điều Vedee làm |
|---|---|
| Nhận | chỉ `art/<tên>` mà `6-art-brief.json` khai `medium: raster`; từ chối nếu ảnh đã nộp đúng cho mô tả và phong cách này |
| Kiểm ảnh | `checkRasterImage(tên, file, {aspect: "square", paper})` (`raster.mjs:156`); lỗi thì không ghi gì |
| Ghi | `art/<tên>.<png\|jpg\|webp>`, xoá bản `.svg` cũ; `lock.art[tên]` = vân tay hình; `art/manifest.json` mục `art[tên]` và `provenance[tên]`; nhật ký `work/submit.json` |
| Mở lại | nếu pha `art` đã `done`, xoá bản ghi lock của nó và đặt `pending`, để đạo diễn xem lại |

`manifest.provenance[tên]` = `{provider, model, snapshotId?, promptHash, references: [], at}`. Hai nơi ghi:

| Nơi ghi | `promptHash` băm cái gì |
|---|---|
| `submit` (`vedee.mjs:861`) | `sha(prompt)` với `prompt` = nội dung `--prompt-file`, nếu không có thì `rasterPrompt(mô tả, phong cách, giấy)` **không kèm ghi chú của đạo diễn** |
| công cụ ảnh Vedee tự chạy (`phases.mjs:1822`) | sha1 12 ký tự của prompt **đã kèm** ghi chú của đạo diễn; `model` là `null` |

Không có `version` trong `manifest.json` hay `provenance`. `references` luôn là mảng rỗng.

### 5.5. `image-request` v1

Từ K5 là trường `request` của một phần tử `orders[]` có `handIn.via: "submit"` trong `next --json` (bản 1: một phần tử của `items[].requests`). Dựng ở `rasterRequests` (`phases.mjs:1717`), mô tả ở
`core/schemas/image-request.schema.json` (có `title`). Chỉ pha `art` và chỉ minh hoạ `medium: raster` chưa hiện hành
mới có phiếu.

| Trường | Giá trị trên main |
|---|---|
| `version` | `1` |
| `project`, `item`, `name` | id dự án, `art/<tên>`, `<tên>` |
| `kind`, `aspect` | luôn `subject` và `square` (schema chỉ cho phép đúng hai giá trị đó) |
| `prompt` | `rasterPrompt` (`phases.mjs:1696`), kèm ghi chú đạo diễn nếu có |
| `style` | `{artStyle, palette, concept}` (từ `artStyleOf`, `phases.mjs:1677`) |
| `paper` | màu nền `#rrggbb` |
| `minSide`, `formats` | 1024; `png`, `jpg` |
| `forbidden` | `RASTER_FORBIDDEN` (`phases.mjs:1694`) |
| `laws` | `[{id, rule}]` của luật áp dụng cho `art` |
| `references` | luôn `[]` |
| `fingerprint` | `artFingerprint` (`phases.mjs:1691`): sha1 12 ký tự của `styleHash\|description` |
| `askedAt`, `waitUntil` | lần đầu hỏi, và hạn chờ; `null` khi chưa hỏi |
| `directorNote?` | ghi chú đạo diễn, khi có |
| `submit` | lệnh mẫu |

Không có `usedIn` (khác `art` ở `phases.mjs:1788` nơi mô tả của nhà vẽ vector có `usedIn`). Schema này được test dùng
(`core/tests/satellites.test.mjs:152`) nhưng **không runtime nào validate theo nó**.

### 5.6. `vedee.tools.json`

Schema: `core/schemas/tools.schema.json` (có `title`). Khoá: `llm`, `providers[]`, `routing {quality, budget, asyncSubmission}`, `image[]` (dạng cũ).

| Người đọc | Đọc khoá | Validate theo schema? |
|---|---|---|
| `readToolsConfig` (`providers/config.mjs:36`) | tất cả, và đưa lỗi vào `problems` | có (Ajv) |
| `loadImageTools` (`imagegen.mjs:30`) | `image` | không |
| `workspaceBackend` (`llm.mjs:29`) | `llm` | không, nhưng tự kiểm giá trị `cli`, `api`, `host` |

Dạng cũ vẫn đọc: `image[]` có `detect` và `run` là công cụ dòng lệnh; có `satellite: true` là nhà vẽ ngoài, `waitMinutes` đọc thành `timeout` (`config.mjs:63-71`).

### 5.7. Router

Đường vào: `askRouted` (`route-ask.mjs:99`), chỉ khi workspace liệt kê provider, chính sách chất lượng, ngân sách hoặc `asyncSubmission.art` và không ép backend (`wantsRouter`, `route-ask.mjs:53`).

| Bước | Hàm | Ghi chú |
|---|---|---|
| Năng lực cần | `needsOf` (`router.mjs:35`) | `structured-output` nếu có schema; `web-search` nếu có `search` hoặc tên call khớp `^(research\|verify)(\.\|$)\|^verification$` (`router.mjs:32`); `vision` nếu có ảnh |
| Chọn | `route` (`router.mjs:58`) | khả năng đã được dò, ngân sách API, D11 (người xem khác nhà với người làm), thứ tự chất lượng |
| Vai và món | `roleOf` (`route-ask.mjs:47`) | `request.role`, `request.item` nếu có, không thì lấy từ `CALL_ROLES` |
| Ghi | `appendSubmission` (`ledger.mjs`, từ K5; trước đó `recordAsk`) | `work/asks.json`, `{version: 1, asks[]}`, mỗi mục là một `submission` v1 (`core/schemas/submission.schema.json`); `vedee answer` và `vedee submit` ghi cùng sổ. Mục cũ không có `version` vẫn đọc được |

Nhà (`ADAPTERS`, `route-ask.mjs:20`): `anthropic` cli và http, `openai` http và cli, `google` http và cli, `antigravity` cli, `host`. Nhà không vào vân tay nào.

### 5.8. `CALL_ROLES`

`route-ask.mjs:35`, 10 mục:

| call | `role` | `item` |
|---|---|---|
| `research`, `research.notes` | maker | `research` |
| `verify.notes`, `verification` | reviewer | `research` |
| `script` | maker | `script` |
| `review-script` | reviewer | `script` |
| `storyboard` | maker | `video` |
| `art` | maker | `art` |
| `review-art` | reviewer | `art` |
| `review-video` | reviewer | `video` |

Năm call vắng mặt (`brief`, `angle.notes`, `angle`, `direction`, `sound`) rơi vào mặc định maker với `item` là chính tên call (`roleOf`, `route-ask.mjs:47-50`). Hai cặp có `item` khác nhau (`angle.notes` và `angle`) nên D11 không nối chúng.

## 6. Chỗ trùng

Một sự thật nằm ở nhiều chỗ, mỗi chỗ có thể lệch:

| Chỗ trùng | Các nơi | Ghi chú |
|---|---|---|
| Bảng call → schema → vai | `SCHEMA` (`phases.mjs:21`, chỉ 4 pha), các chỗ đọc thẳng file (`verification`, `review-script`, `storyboard-draft`, `direction`, `sound`, `art`, và `reviewSchema` `phases.mjs:1999`), `SCHEMA_OF` (`context.mjs:24`), `PHASE_INFO.schema` (`satellites.mjs:24`), `CRITERIA_ROLE` (`vedee.mjs:704`), `CALL_ROLES` (`route-ask.mjs:35`) | Sáu bảng; chỉ X1 ghim bảng gốc (`contracts.test.mjs:17`) |
| Hai nghĩa của "schema" | `PHASE_INFO.schema` và `next --json` nói schema của file dự án (`storyboard`, `music`); call nói schema của câu trả lời (`storyboard-draft`, `sound`) | `storyboard` và `sound` là hai pha mà hai thứ khác tên |
| Phiếu giao việc | `workOrder` (5 call); các call khác không có phiếu (`brief`, `angle`, `verify`, `direction`, ba lần review) | In khoá tiêu chí thay tên vai |
| Luật gửi tác nhân | `lawsFor` (văn xuôi), `rasterRequests` (`{id, rule}`), `next --json` (`{id, rule, check}`) | Một nguồn (`laws.json`) cho ra ba hình dạng |
| Hình dạng phán quyết | `verification` (`verdict`: supported, partly, unsupported, unverified), `review-script` (`ok`, `severity`), `review-art` (`ok`, `note`, không `severity`), `review-video` (`ok`, `severity`, `fix`, `codeKind`) | Bốn hình dạng cho một việc: nói "đạt hay chưa" |
| Phiếu ảnh và phiếu vẽ vector | `rasterRequests` dựng phiếu ảnh; `art` dựng mô tả vector và thêm `usedIn`, `directorNote` (`phases.mjs:1787-1788`) | Hai hình dạng của cùng một món |
| Hash của prompt | `askFingerprint` (sha256, 12 hex vào id, `host.mjs:66`) và `artFingerprint` (sha1, `phases.mjs:1691`) và `promptHash` của provenance (sha1, `vedee.mjs:861`, `phases.mjs:1822`) | Ba hàm băm cho ba thứ khác nhau; chỉ cái đầu quyết định id phiếu |
| Người đọc `vedee.tools.json` | `readToolsConfig`, `loadImageTools`, `workspaceBackend` | Ba người, hai trong số đó bỏ qua schema |
| Hai danh sách việc | `items[]` (theo pha) và `orders[]` (theo việc chờ nộp) trong `next --json` v2 | Khác hình dạng, cùng trả lời "việc gì đang chờ"; từ K5 `orders[]` là danh sách duy nhất các việc nộp |
| Tên minh hoạ phông cảnh | ví dụ trong prompt `direction` đã có tiền tố, `art()` ghép thêm `BACKDROP_PREFIX` (`phases.mjs:1638`, `:1757`) | Từng sinh ra `backdrop-backdrop-…` ở dự án bánh mì |

## 7. Chỗ trống

Cái hợp đồng cần mà hiện không có:

| Chỗ trống | Hiện trạng |
|---|---|
| Không call nào mang `agent`, `role`, `phase`, `item` | Không call site nào truyền; `ask()` nhận `role`, `item` nhưng chỉ router dùng (`llm.mjs:67`) |
| Phiếu của chủ nhà không có `phase`, `item` | Có `version` (từ K1), `call`, `expects`; không có hai trường trên (`host.mjs:92`) |
| Lock không băm prompt | Lock băm byte của file (`lock.mjs:42`), nên sửa `5-direction.json` làm `storyboard`, `art`, `sound` cũ |
| `art/manifest.json`, `6-art-brief.json`, `review.json`, `work/image-requests.json` không có schema | Chỉ `image-request` và `tools` có schema mô tả; hai file đầu do pha ghi nhưng `vedee check` không validate |
| Schema không có `title` | 18/20 schema; chỉ `image-request` và `tools` có |
| `review-video` cho phép blocker đi kèm `fix: none` | Schema cho phép (`review-video.schema.json`); `classifyReview` (`phases.mjs:2043`) không trả nó về cho ai, nhưng nó vẫn mở |
| `review-art` không có `severity` | Chỉ `ok` và `note`; `artReviewed` trả mọi mục `!ok` có `note` (`vedee.mjs:1127`) |
| Luật `applies: script` không vào prompt `script` | Xem mục 4 |
| Không ai nghiệm thu tiếng | `PHASE_INFO.sound.acceptor` là `director` nhưng không call review nào xem hay nghe nó |
| Phiếu ảnh chỉ `square`, `references` luôn rỗng, không `usedIn` | Mục 5.5 |
| `submit` và `manifest.provenance` không có `version` | Mục 5.4 |
| `promptHash` của `submit` lệch với prompt đã phát | Tính từ prompt không có ghi chú của đạo diễn (mục 5.4) |
| `CALL_ROLES` thiếu 5 call | Mục 5.8 |
| Router chỉ có một năng lực ảnh | `image-generation` (`router.mjs:19`) |

## 8. Mười lăm tên call đóng băng

`brief`, `angle.notes`, `angle`, `research.notes`, `research`, `script`, `verify.notes`, `verification`,
`review-script`, `storyboard`, `direction`, `art`, `sound`, `review-art`, `review-video`.

Đóng băng vì nhiều thứ khoá theo chính chữ đó:

- **id phiếu của chủ nhà** là tên call cộng vân tay (`askId`, `host.mjs:76`); `vedee answer` và mọi phiên đang chạy
  dở tìm phiếu theo id.
- **Fixture** là file `<call>.json` (`llm.mjs:72`, `core/tests/fake-host.mjs`); đổi tên call thì e2e mất fixture.
- **Router** nhận ra call đọc web bằng regex trên tên (`router.mjs:32`) và vai bằng `CALL_ROLES`
  (`route-ask.mjs:35`); `work/asks.json` ghi tên call.
- **Test X1** ghim đúng 15 tên theo đúng thứ tự (`core/tests/contracts.test.mjs:69`). Đổi hay thêm một tên là
  đổi test, và theo nguyên tắc I10 của [contracts-plan.md](contracts-plan.md) §4 thì phải có lý do ghi trong PR.

## 9. Chỗ kế hoạch §2 đã cũ

So với [contracts-plan.md](contracts-plan.md) §2 (mốc `8328e3c`), sau K1 (#91) và X1 (#82):

- Hàng 7 và 8: phiếu, câu trả lời và `next --json` **đã có** `version` (`HOST_CONTRACT_VERSION`, `host.mjs:39`).
  Bản kế hoạch ghi "không có `version`". Còn thiếu `phase` và `item`.
- Hàng 6: phiếu ảnh có nhiều trường hơn kế hoạch kể (mục 5.5), và `image-request.schema.json` có `title` và được test
  dùng; điều vẫn đúng là không runtime nào validate theo nó.
- Hàng 4: 18 trong 20 schema vẫn không có `title`. Số đếm của kế hoạch đúng.
- Hàng 15: `CALL_ROLES` có 10 mục (kế hoạch không đếm) và thiếu 5 call.
- Hàng 16: đã có test X1 ghim fixture: 12 file, mỗi call có schema có một fixture (`contracts.test.mjs:85`).
- Mục Số liệu từ vedee-studio, mục Nhánh: không kiểm lại ở đây vì không phải hợp đồng trong code.
