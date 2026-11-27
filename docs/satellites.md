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

| # | Giai đoạn | Trạng thái | Phát hành |
|---|---|---|---|
| 0 | Quyết định kiến trúc, tài liệu này, `blueprint.md` | xong | không tag (chỉ tài liệu) |
| 1 | `vedee doctor`, `vedee next` (chỉ đọc) | xong | không tag; vào tag kế tiếp |
| 2 | `vedee submit` cho ảnh raster, hồ sơ nguồn gốc, chờ vệ tinh | tiếp theo | **tag**: workspace phải biết lệnh và khai báo mới |
| 3 | Hướng dẫn cho vệ tinh, chạy thử với Muse | sau 2 | không tag |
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
  - `satellite` là `planned` hoặc `never`.
- Test: `core/tests/satellites.test.mjs`.

### Giai đoạn 2: nộp ảnh raster từ vệ tinh

Mục tiêu: một vệ tinh không có dòng lệnh (Muse, ChatGPT, Gemini trong chat) vẽ được các minh hoạ `raster`, và
Vedee kiểm tra, đóng băng, truy vết như ảnh do `agy` vẽ.

**Phiếu yêu cầu ảnh.** `vedee next` ở pha `art` thêm `requests`: mỗi minh hoạ `raster` chưa hiện hành có một
phiếu.

```json
{
  "item": "art/salt-coffee-cup",
  "kind": "subject",
  "aspect": "square",
  "prompt": "…",
  "style": { "artStyle": "…", "palette": { "paper": "…", "paperDark": "…", "tan": "…", "red": "…", "ink": "…" } },
  "forbidden": ["text", "watermark", "map", "country-outline", "real-face"],
  "references": [],
  "fingerprint": "a1b2c3d4e5f6",
  "submit": "vedee submit <project> art/salt-coffee-cup <file> --provider <name> --model <name>"
}
```

- `prompt` dựng bằng đúng hàm mà pha `art` dùng cho công cụ dòng lệnh. Tách nó thành `rasterPrompt()` trong
  `phases.mjs`, để hai đường không bao giờ lệch nhau.
- `forbidden` sinh từ các luật áp cho pha `art`, không viết tay.
- `kind` lúc này chỉ có `subject`; `style-key` (giai đoạn 4) và `backdrop` (giai đoạn 7) thêm sau.
- Schema: `core/schemas/image-request.schema.json`, có `version: 1`.

**`vedee submit <project> art/<name> <file> --provider <p> --model <m> [--snapshot <id>] [--prompt-file <f>]`**

1. Từ chối khi tên không có trong `6-art-brief.json` với `medium: "raster"`, hoặc khi phiếu đã có hình hiện hành
   (muốn vẽ lại thì đạo diễn trả lại, hoặc `vedee redo`).
2. Kiểm tra máy, tất định, chỉ dùng ffmpeg/ffprobe vốn đã cần (không thêm phụ thuộc):
   - định dạng PNG, JPEG hoặc WebP theo nội dung thật (`formatOf` có sẵn);
   - cạnh ngắn ít nhất 1024 px;
   - tỉ lệ khung đúng `aspect`, sai lệch tối đa 2%;
   - viền ảnh (dải 4% quanh mép, thu nhỏ còn 64×64) lệch màu `paper` tối đa ΔE 8;
   - ảnh không trống (độ lệch chuẩn độ sáng vùng giữa trên ngưỡng).

   Mỗi kiểm tra có ca phải qua và ca phải hỏng trong `checks.test.mjs`.
3. Qua thì chép vào `art/<name>.<đuôi thật>`, ghi `lock.art[name]` bằng đúng dấu vân tay mà pha `art` tính, và
   ghi hồ sơ nguồn gốc. Lần chạy `vedee run` sau, pha `art` thấy hình đã hiện hành nên không vẽ lại (`isCurrent`
   có sẵn).
4. Hỏng thì không ghi gì vào dự án, và in danh sách lỗi cụ thể để vệ tinh tự sửa rồi nộp lại.

**Hồ sơ nguồn gốc.** `art/manifest.json` thêm khoá `provenance`, giữ nguyên `style` và `art`, để file khoá và
code cũ đọc như trước:

```json
{ "style": "…", "art": { "salt-coffee-cup": "a1b2c3d4e5f6" },
  "provenance": { "salt-coffee-cup": { "provider": "muse", "model": "muse-image", "snapshotId": "…", "promptHash": "…", "references": [], "submittedAt": "2026-12-01T09:00:00Z" } } }
```

Công cụ dòng lệnh (`agy`) cũng ghi `provenance`, với `provider` là tên công cụ trong `vedee.tools.json`. Dấu vân
tay của hình **không** chứa provider, để đổi provider không làm vẽ lại video đã khoá.

**Chờ vệ tinh.** `vedee.tools.json` nhận thêm một kiểu mục, tương thích ngược với mục dòng lệnh hiện có:

```json
{ "image": [ { "name": "muse", "satellite": true, "waitMinutes": 30 } ] }
```

- Khi mục đầu tiên dùng được là vệ tinh, và còn hình `raster` chưa nộp, pha `art` vẫn vẽ hết hình vector, rồi
  dừng ở trạng thái `waiting` (không phải `failed`). `vedee run` kết thúc bình thường, `vedee next` liệt kê phiếu.
- Quá `waitMinutes` kể từ lần đầu ghi phiếu (ghi trong `work/`), pha `art` vẽ phần còn thiếu bằng vector và đi
  tiếp. Không có gì treo, `plan tick` vẫn chạy được không người trông.
- `vedee status` có thêm ký hiệu cho `waiting`; `vedee doctor` báo vệ tinh đã khai báo.

**Phát hành:** nâng `core/VERSION` (lệnh và khai báo mới, renderer không đổi nên `picture` giữ nguyên), tag.
Ở vedee-studio: chuyển tag, `vedee check` mọi dự án.

**Xong khi:** e2e có một "vệ tinh giả" (script nộp một ảnh mẫu) đi trọn một dự án trên fixtures; ảnh hỏng bị từ
chối với lỗi cụ thể; hết `waitMinutes` thì vẽ vector.

### Giai đoạn 3: hướng dẫn cho vệ tinh, chạy thử với Muse

- `docs/satellite-guide.md`, viết cho agent đọc: vòng lặp `vedee doctor` → `vedee next --json` → làm →
  `vedee submit` → `vedee run`; điều được làm, điều không được làm (không sửa file đã khoá, không `approve` khi
  chủ kênh chưa nói, không tự nghiệm thu); cách đọc lỗi `submit` để sửa.
- Mẫu skill cho nền tảng có skill (Muse, Claude Code): chỉ trỏ về hướng dẫn trên, không chép lại luật.
- Chạy thử ở vedee-studio với Muse trên 2–3 dự án mới. Ghi số đo theo giai đoạn 6.
- Xong khi: một video đi trọn với ít nhất một hình do Muse vẽ, qua kiểm tra máy và đạo diễn, và chủ kênh duyệt
  cổng video.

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
