# Vedee ở giữa, các nền tảng AI là vệ tinh

Quyết định kiến trúc và kế hoạch triển khai theo từng giai đoạn. Chủ kênh chốt hướng này ngày 27/11/2026, sau khi
xem đề xuất tích hợp Muse (Meta) gửi lại.

## 1. Quyết định

Vedee đứng ở giữa. Mọi nền tảng AI xung quanh là **vệ tinh**: Claude, ChatGPT, Gemini, Grok, Antigravity, Muse…
Vedee tận dụng những gì môi trường đang có để làm ra video. Khi thiếu thứ gì, Vedee chỉ đường: nói rõ thiếu gì,
nó chặn pha nào, cách bổ sung, và Vedee làm gì thay. Phần còn lại, agent của từng nền tảng tự xoay xở.

Ranh giới là **cái gì** và **làm thế nào**:

| Vedee giữ cứng: cái gì, có đạt không | Vệ tinh tự quyết: làm thế nào |
|---|---|
| Phiếu giao việc: sản phẩm, đầu vào, schema, luật áp dụng, tiêu chí chấm | Công cụ, mô hình, cách viết prompt |
| Kiểm tra máy, dấu vân tay, `project.lock.json` | Thử bao nhiêu lần, chia việc thế nào |
| Ba cổng duyệt của chủ kênh | Chạy trong chat, CLI, API hay theo lịch |
| Ai nghiệm thu ai: người làm không tự duyệt | Thế mạnh riêng: ảnh tham chiếu, tìm kiếm, nhìn ảnh |
| Phần phải tất định: giọng đọc, căn chỉnh, dựng hình, bản đồ, kiểm tra | Cách xoay xở khi môi trường thiếu thứ gì |

Ba nguyên tắc giữ hệ thống không vỡ:

1. **Vedee có việc gì cũng chạy được một mình.** Claude qua `ask()` (`core/pipeline/llm.mjs`) vẫn là vệ tinh mặc
   định ở chế độ đẩy. Vệ tinh khác là phần cộng thêm, không bao giờ là điều kiện bắt buộc. Thiếu vệ tinh thì
   dùng phương án dự phòng (ảnh raster thì vẽ vector), không bao giờ treo.
2. **Vệ tinh chỉ ghi vào dự án qua cửa của Vedee** (`vedee submit`, từ giai đoạn 2). Ở đó Vedee kiểm tra rồi mới
   đóng băng. Vệ tinh sửa thẳng file đã khoá thì dấu vân tay trong `project.lock.json` phát hiện, như hiện nay.
3. **Cổng duyệt không giao cho vệ tinh.** Vệ tinh được trình bày cổng cho chủ kênh xem; `vedee approve` chỉ chạy
   khi chủ kênh nói rõ cho đúng cổng đó.

Hai chiều làm việc:

- **Đẩy** (như trước): Vedee tự gọi vệ tinh có dòng lệnh hoặc API (`claude -p`, Claude API, `agy` trong
  `vedee.tools.json`).
- **Kéo** (mới): vệ tinh không có dòng lệnh (một trợ lý trong chat như Muse, ChatGPT, Gemini) chạy `vedee next`
  để biết việc kế tiếp, tự làm theo cách của nó, rồi nộp bằng `vedee submit`.

### Những gì không làm

Rút ra từ đề xuất của Muse:

- Vệ tinh không tự nghiệm thu việc của chính nó. Đạo diễn (`reviewArt`, `reviewVideo`) vẫn là người nghiệm thu.
- Kiểm tra bằng mắt của một mô hình không phải kiểm tra máy. Trường `check` của một luật phải tất định và có ca
  thử trong `checks.test.mjs`. Nhận xét của vệ tinh chỉ để tham khảo.
- Không tách nền alpha: renderer cố ý hiển thị ảnh raster như một tấm thẻ (`registry.tsx`, `registerRasterArt`).
- Không thêm `background`, `negative`, `styleRef` vào từng mục art brief. Các thứ đó suy ra từ `5-direction.json`
  và từ luật.
- Không làm ảnh bìa AI có chữ. Bìa vẫn là khung hình đạo diễn chọn, để mọi con số trên bìa đều có nguồn (L-010).
- Không tổng quát hoá `llm.mjs` cho mọi nền tảng trước khi có số đo (giai đoạn 6).

## 2. Các giai đoạn

> Từ 27/11/2026, lộ trình sau giai đoạn 3 nằm ở [host-mode.md](host-mode.md): chủ kênh đổi hướng sang một môi trường AI
> có shell (Claude Code, Codex, Muse IDE, Antigravity) chạy trọn video, và bỏ ba quyết định ở đây (D1, D2, D3 trong
> tài liệu đó). Các giai đoạn 4–7 dưới đây chỉ còn để tra lại.

| # | Giai đoạn | Trạng thái | Phát hành |
|---|---|---|---|
| 0 | Quyết định kiến trúc, tài liệu này, `blueprint.md` | xong | không tag (chỉ tài liệu) |
| 1 | `vedee doctor`, `vedee next` (chỉ đọc) | xong | vào `v0.2.21` |
| 2 | `vedee submit` cho ảnh raster, hồ sơ nguồn gốc, chờ vệ tinh | xong (core 0.2.21) | **tag `v0.2.21`**: lệnh và khai báo mới |
| 3 | Hướng dẫn cho vệ tinh, chạy thử với Muse | hướng dẫn xong; chạy thử chờ đội Muse | không tag |
| 4 | Ảnh khoá phong cách cho raster | sau 3 | gộp vào mốc |
| 5 | `next`/`submit` cho các pha chữ, khoá provider theo dự án | sau 3, từng pha một | tag mỗi pha |
| 6 | Đo đạc và so sánh provider | chạy song song từ 3 | không tag |
| 7 | Phông cảnh raster (có điều kiện) | chỉ khi số đo ủng hộ | tag ở mốc, nâng `VERSION` |

### Giai đoạn 0: quyết định kiến trúc (xong)

- Tài liệu này; `blueprint.md` có mục "Vệ tinh"; `glossary.md` có các thuật ngữ vệ tinh, đẩy, kéo.
- Xong khi: chủ kênh duyệt hướng đi (27/11/2026).

### Giai đoạn 1: chỉ đường (xong)

Mục tiêu: agent nào cũng đọc được máy này có gì và dự án đang chờ việc gì, bằng dữ liệu chứ không phải đoán.

- `core/pipeline/satellites.mjs`:
  - `PHASE_INFO`: với mỗi pha, ai làm, ai nghiệm thu, sản phẩm, file ghi ra, schema, cần gì từ máy, và có bao
    giờ giao cho vệ tinh không. `voice` và `render` thì không bao giờ.
  - `probeEnvironment()`: workspace, Claude (`llm`), công cụ ảnh, Python có VieNeu, ffmpeg. Mỗi mục có
    `neededBy`, `fix` và `fallback` (`null` khi thiếu thì pha đó không chạy được).
- `vedee doctor [--json]`: in bảng trên. Chỉ lỗi khi không có workspace; thiếu công cụ thì báo, không lỗi, vì một
  máy khác hoặc một vệ tinh có thể làm thay.
- `vedee next <project> [--json]`: phiếu giao việc kế tiếp. Đọc trạng thái giống hệt `step`, nhưng không làm gì.
  Ở chặng ba nhánh song song, mỗi nhánh cho một phiếu.
  - Mỗi phiếu có: `phase`, `state`, `maker`, `acceptor`, `deliverable`, `output`, `schema`, `inputs`, `laws`,
    `criteria`, `who`, `command`, `missing`, `satellite`.
  - `state` là một trong `pending`, `failed`, `out-of-date`, `awaiting-approval`, `approved-but-out-of-date`,
    `edited-after-approval`.
  - `who` là `owner` ở cổng duyệt, còn lại là `vedee`.
  - `satellite` là `raster` (pha `art`: vệ tinh nộp được ảnh raster từ giai đoạn 2), `planned` hoặc `never`.
- Test: `core/tests/satellites.test.mjs`.

### Giai đoạn 2: nộp ảnh raster từ vệ tinh (xong, core 0.2.21)

Mục tiêu: một vệ tinh không có dòng lệnh (Muse, ChatGPT, Gemini trong chat) vẽ được các minh hoạ `raster`, và
Vedee kiểm tra, đóng băng, truy vết như ảnh do một công cụ dòng lệnh vẽ.

**Khai báo vệ tinh** trong `vedee.tools.json` của workspace. Đây là kiểu mục mới; các mục dòng lệnh cũ chạy y nguyên:

```json
{ "image": [ { "name": "muse", "satellite": true, "waitMinutes": 30 } ] }
```

Mục đầu tiên dùng được trong danh sách quyết định chế độ: mục dòng lệnh thì Vedee tự gọi (đẩy), mục vệ tinh thì
Vedee chờ vệ tinh nộp ảnh (kéo). Mục vệ tinh không cần lệnh `detect`: khai báo nó là lời hứa sẽ có người vẽ.

**Vòng làm việc của vệ tinh:**

1. `vedee run <project>`: pha `art` vẽ mọi hình vector, ghi lại thời điểm hỏi từng hình raster vào
   `work/image-requests.json`, rồi dừng ở trạng thái `waiting` (`…` trong `vedee status`). Đây không phải lỗi;
   `vedee run` kết thúc bình thường.
2. `vedee next <project> --json`: ở pha `art` có `requests`, mỗi hình raster chưa hiện hành một phiếu, theo
   `core/schemas/image-request.schema.json`. Một phiếu gồm:
   - `prompt`, dựng bằng đúng hàm `rasterPrompt()` mà đường đẩy dùng, nên hai đường không bao giờ lệch nhau;
   - `style` (`artStyle`, `palette`, `concept`) và `paper`;
   - `minSide` (1024) và `formats` (`png`, `jpg`);
   - `forbidden` (danh sách cố định trong core: chữ, watermark, mặt người thật, bản đồ, đường biên quốc gia),
     kèm `laws`: các luật áp cho pha `art`, nguyên văn;
   - `fingerprint`, `askedAt`, `waitUntil`; `directorNote` khi đạo diễn trả lại;
   - `submit`: lệnh nộp đã điền sẵn.
3. Vệ tinh vẽ theo cách của nó, rồi nộp:
   `vedee submit <project> art/<name> <file> --provider <name> --model <name> [--snapshot <id>] [--prompt-file <file>]`.
4. `vedee run <project>` lần nữa: hình đã hiện hành nên không bị vẽ lại, pha `art` xong, đạo diễn nghiệm thu bảng
   minh hoạ như mọi khi.

**Kiểm tra máy** (`core/pipeline/raster.mjs`), áp cho cả ảnh nộp lẫn ảnh từ công cụ dòng lệnh:

- định dạng PNG hoặc JPEG, xét theo nội dung file chứ không theo tên. WebP không được nhận, vì bản ffmpeg kèm
  Remotion không đọc được nó;
- cạnh ngắn ít nhất 1024 px;
- vuông, sai lệch tối đa 2%;
- dải viền (3/64 mỗi cạnh) có màu trung bình lệch màu `paper` tối đa ΔE 8 (CIE76);
- ảnh không trống: phần giữa không được vừa phẳng vừa cùng màu giấy. Chủ thể một màu phẳng vẫn được nhận.

Ảnh được đọc bằng ffmpeg và ffprobe kèm Remotion, không dùng bản cài trên máy, nên cùng một file cho cùng một kết
quả trên mọi máy, và không cần thêm phụ thuộc mới. Ảnh hỏng thì `submit` không ghi gì vào dự án và in lỗi cụ thể để
vệ tinh tự sửa. Ảnh hỏng từ công cụ dòng lệnh thì bị xoá, và hình đó được vẽ bằng vector.

**Nộp thành công:**

- ảnh được chép vào `art/<name>.png` hoặc `.jpg`, xoá các bản cũ cùng tên kể cả `.svg`;
- `project.lock.json` ghi `art[name]` bằng đúng dấu vân tay mà pha `art` tính (`artFingerprint`);
- `art/manifest.json` thêm `provenance[name]`: `provider`, `model`, `snapshotId`, `promptHash`, `references`, `at`.
  Pha `art` giữ hồ sơ này chừng nào hình còn hiện hành;
- `work/submit.json` ghi lại lần nộp.

Dấu vân tay không chứa provider, nên đổi provider không làm vẽ lại video đã khoá. Cách tính dấu vân tay giữ nguyên
như trước bản này, nên video đã khoá ở các workspace không bị coi là phải vẽ lại.

**Quy tắc giữ hệ thống không vỡ:**

- Hình đã hiện hành thì không nộp đè được. Muốn thay thì phải có ghi chú của đạo diễn, hoặc đổi mô tả.
- Ảnh nộp sau khi pha `art` đã xong mở lại **riêng** pha `art`, để đạo diễn xem ảnh trước khi nó vào video. Giọng
  đọc và âm thanh không bị làm lại. Render và cổng video tự nhận ra thư mục `art` đã đổi, như mọi thay đổi khác.
- Đạo diễn trả lại một hình raster thì phiếu mới mang `directorNote`. Mỗi hình bị trả lại tối đa hai lần; sau đó
  hình đang có được nhận, như mọi hạng mục khác.
- Quá `waitMinutes` (mặc định 30) kể từ lần hỏi đầu mà vệ tinh chưa nộp, pha `art` vẽ hình đó bằng vector và đi
  tiếp. Không có gì treo, `plan tick` vẫn chạy được không người trông.
- `vedee doctor` báo vệ tinh đã khai báo; `vedee tools test` từ chối thử một vệ tinh, vì không có lệnh nào để chạy.

**Test:** `core/tests/satellites.test.mjs` (phiếu đúng schema; nộp hỏng không ghi gì; nộp tốt có hồ sơ; chờ rồi
xong; quá hạn thì vẽ vector; nộp muộn mở lại riêng pha `art`; công cụ dòng lệnh qua cùng kiểm tra) và
`core/tests/checks.test.mjs` (`raster-image`: ca phải qua, ca phải hỏng, file PNG và JPEG thật, mọi bộ lọc PNG).

**Phát hành:** core 0.2.21, tag `v0.2.21`. Renderer không đổi, nên `picture` giữ 0.2.16 và video đã duyệt vẫn hiện
hành. Ở workspace: chuyển tag, `npm install`, `vedee check` mọi dự án; khai báo vệ tinh trong `vedee.tools.json`
khi muốn dùng.

### Giai đoạn 3: hướng dẫn cho vệ tinh, chạy thử với Muse

**Hướng dẫn (xong).** [satellite-guide.md](satellite-guide.md), viết cho agent đọc:

- năm điều không bao giờ làm;
- hai cách làm việc: tự chạy lệnh, và qua người chuyển cho vệ tinh chỉ chạy trong chat (Muse, ChatGPT trên web);
- vòng `doctor` → `next` → làm → `submit` → `run`, cách đọc phiếu, cách sửa từng lỗi của `submit`;
- những gì vệ tinh chưa làm được, và mẫu skill chỉ trỏ về hướng dẫn chứ không chép lại luật.

Hướng dẫn được cài cùng Vedee (`docs/` có trong gói), và `vedee next --json` trả đường dẫn của nó ở trường `guide`.

**Chạy thử (chờ đội Muse và chủ kênh).**

1. Đội Muse cài skill theo mẫu ở mục 8 của hướng dẫn.
2. Chủ kênh khai báo `{ "name": "muse", "satellite": true, "waitMinutes": 30 }` trong `vedee.tools.json` của
   vedee-studio. Từ lúc đó, mọi video mới chờ Muse tối đa 30 phút ở pha `art`, rồi vẽ vector phần còn thiếu.
3. Làm 2–3 video mới có hình raster, theo cách qua người chuyển (mục 6 của hướng dẫn) cho tới khi Muse có cách
   chạy lệnh trên máy chứa workspace.
4. Ghi số đo theo giai đoạn 6: số ảnh qua `submit` ngay lần đầu, lỗi hay gặp, số lần Đạo diễn trả lại.

Xong khi: một video đi trọn với ít nhất một hình do Muse vẽ, qua kiểm tra máy và Đạo diễn, và chủ kênh duyệt cổng
video.

### Giai đoạn 4: ảnh khoá phong cách

- Pha `art` thêm một phiếu `kind: "style-key"` đầu tiên khi video có hình `raster`: một ảnh tổng hợp phong cách
  dựng từ `5-direction.json` (`artStyle`, `palette`, `concept`).
- Mọi phiếu raster khác có `references: ["art/style-key.<đuôi>"]`. Vệ tinh hỗ trợ ảnh tham chiếu thì dùng; công cụ
  dòng lệnh thì có thêm chỗ thay `{refs}` trong `run`.
- `style-key` không xuất hiện trong video và không vào bảng minh hoạ, nhưng có trong `provenance`.
- Dấu vân tay của mỗi hình raster cộng thêm dấu vân tay của `style-key`: đổi ảnh khoá thì vẽ lại cả bộ.

### Giai đoạn 5: các pha chữ qua vệ tinh

Làm từng pha một, mỗi pha một bản phát hành. Bắt đầu với `research` vì nhiều nền tảng mạnh về tìm kiếm, và
Biên tập trưởng đã nghiệm thu nó ở pha `verify`.

- Tách mỗi pha trong `phases.mjs` thành hai nửa:
  - `order()`: dựng phiếu, gồm system, user, schema, luật, tiêu chí. Đây chính là thứ đang gửi cho `ask()`.
  - `accept(data)`: chạy đúng các kiểm tra máy hiện có.

  `ask()` dùng cả hai như cũ; `vedee next` trả về `order()`; `vedee submit` gọi `accept()`.
- Khoá provider theo dự án: `project.lock.json` thêm `providers: { "<phase>": { "provider": "…", "model": "…" } }`.
  Đổi provider giữa chừng thì `vedee next` báo, và pha đó được coi là đã đổi đầu vào.
- Người làm và người duyệt khác provider ở pha rủi ro (`research`/`verify`, `script`): ghi lại provider của cả
  hai; `vedee next` cảnh báo khi trùng. Chỉ là cảnh báo, không chặn, vì Claude làm cả hai vẫn là cấu hình mặc
  định hợp lệ.
- Các pha không bao giờ giao ra ngoài: `voice`, `render` và mọi kiểm tra máy.

### Giai đoạn 6: đo đạc

- `work/metrics.json` theo dự án: mỗi lần làm có pha, provider, model, số lần thử, kiểm tra máy hỏng, số lần đạo
  diễn hay biên tập trả lại, thời gian, lượng dùng (đã có `usage`).
- `vedee report`: gộp theo provider trên mọi dự án của workspace.
- Quy tắc mở rộng: chỉ thêm một provider cho một pha khi số đo trên ít nhất 3 dự án tốt hơn mặc định, hoặc bằng
  mặc định mà rẻ hay nhanh hơn rõ.

### Giai đoạn 7: phông cảnh raster (có điều kiện)

Chỉ làm khi giai đoạn 3–6 cho thấy ảnh raster được đạo diễn chấp nhận ổn định.

- Renderer nhận phông cảnh raster 1080×1920. Thay đổi trong `core/renderer/` nên phải nâng `core/VERSION`,
  chạy `vedee stamp` và `npm run test:render`.
- Kiểm tra máy mới cho L-009: dải y 1040–1720 của phông cảnh phải gần như phẳng (độ lệch chuẩn độ sáng dưới
  ngưỡng sau khi thu nhỏ). Ghi tên kiểm tra vào trường `check` của L-009 và thêm ca thử.
- `kind: "backdrop"`, `aspect: "tall"` trong phiếu yêu cầu ảnh.

## 3. Tương thích lâu dài

- Mọi phiếu và hồ sơ có `version`. Thêm trường thì không phá bên đọc cũ; đổi nghĩa một trường thì nâng
  `version`.
- `vedee.tools.json` cũ (mục dòng lệnh) chạy y nguyên. Mục vệ tinh là kiểu thêm vào.
- `art/manifest.json` chỉ thêm khoá; `project.lock.json` chỉ thêm khoá.
- Video đã khoá không bị vẽ lại khi đổi provider, vì dấu vân tay không chứa provider.
- Khi một nền tảng ra API hay dòng lệnh, chỉ cần chuyển nó từ kéo sang đẩy bằng một mục dòng lệnh trong
  `vedee.tools.json`; phiếu và kiểm tra giữ nguyên.
- Mỗi bản phát hành đổi khai báo hay lệnh thì workspace chuyển tag, chạy `vedee lock` cho video đã duyệt và
  `vedee check` mọi dự án, như mọi lần nâng cấp.
