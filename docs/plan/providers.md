# Provider và router: Vedee giao việc cho model nào

Trạng thái: đang làm (28/11/2026, làn M). Quyết định ở [ADR 0008](../adr/0008-provider-registry-and-router.md); thứ tự
và trạng thái ở [roadmap.md](roadmap.md) (giai đoạn H2–H3). Tài liệu này thay `satellites.md` (27/11/2026): phần
còn đúng của nó (ranh giới Vedee giữ gì, `vedee next`, `vedee submit`, kiểm tra ảnh raster) được giữ lại dưới đây
bằng thuật ngữ mới; bản cũ còn trong lịch sử git.

Thuật ngữ theo [glossary.md](../../glossary.md), mục "Provider và router".

## 1. Ranh giới

Vedee giữ **cái gì** và **có đạt không**; provider và model quyết **làm thế nào**.

| Vedee giữ cứng | Provider và model tự quyết |
|---|---|
| Phiếu giao việc (work-order): sản phẩm, đầu vào, schema, luật, tiêu chí chấm | Cách viết prompt, số lần thử |
| Kiểm tra máy, dấu vân tay, `project.lock.json` | Công cụ riêng: tìm web, nhìn ảnh, vẽ ảnh |
| Ba cổng duyệt của chủ kênh | |
| Người làm (maker) không tự duyệt; người duyệt (reviewer) là model khác khi có thể (D11) | |
| Phần phải tất định: giọng đọc, căn chỉnh, dựng hình, bản đồ, kiểm tra máy | |

Ba nguyên tắc:

1. **Vedee có việc gì cũng chạy được với một provider.** Thiếu provider cho một capability thì dùng phương án dự
   phòng (fallback): ảnh raster thì vẽ vector (`svg-generation`), không bao giờ treo.
2. **Mọi sản phẩm vào dự án qua cửa của Vedee**: một lời gọi đồng bộ (sync-call) mà Vedee tự làm, hoặc nộp không
   đồng bộ (async-submission) bằng `vedee submit`. Ở cả hai cửa, Vedee kiểm tra máy rồi mới đóng băng. Sửa thẳng
   file đã khoá thì dấu vân tay phát hiện.
3. **Cổng duyệt không giao cho model.** Một agent được trình bày cổng cho chủ kênh; `vedee approve` chỉ chạy khi chủ
   kênh nói rõ cho đúng cổng đó.

Những gì không làm (giữ từ quyết định 27/11): model không tự nghiệm thu việc của mình; nhận xét bằng mắt của một model
không phải kiểm tra máy; không tách nền alpha của ảnh raster; không thêm `background`, `negative`, `styleRef` vào
từng mục art brief; không làm ảnh bìa AI có chữ.

## 2. Provider registry

Bốn provider đã biết (`core/pipeline/providers/registry.mjs`):

| Provider | subscription (interface `cli`) | api (interface `http`, credential) | Capability có thể có |
|---|---|---|---|
| `anthropic` | `claude` | `ANTHROPIC_API_KEY` hoặc `ANTHROPIC_AUTH_TOKEN` | text, structured-output, vision, svg-generation, web-search |
| `openai` | `codex` | `OPENAI_API_KEY` | như trên, cộng image-generation |
| `google` | `gemini` | `GEMINI_API_KEY` hoặc `GOOGLE_API_KEY` | như trên, cộng image-generation |
| `antigravity` | `agy` | không có API | text, image-generation, svg-generation |

Thêm hai loại không phải hãng:

- **host-provider** (`host`): một agent đang lái Vedee trả lời qua phiếu (`VEDEE_LLM=host`, H1, `core/pipeline/host/`).
  Capability của nó là tự khai, ghi như vậy trong provenance.
- **Công cụ tự khai** của workspace (mục `image` cũ trong `vedee.tools.json`): công cụ vẽ ảnh có dòng lệnh
  (interface `cli`), hoặc một nơi vẽ ngoài Vedee rồi nộp bằng `vedee submit` (interface `async-submission`).

**Capability-probe.** Một capability chỉ được tính khi một lần gọi thật trên máy đó cho thấy nó. API được xác minh
credential bằng lời gọi rẻ nhất (liệt kê model, không tốn phí), rồi probe `text` (model phải trả lại một từ vừa
sinh). Subscription được xác minh bằng probe `text` qua CLI; hỏng thì nghĩa là chưa cài đúng hoặc chưa đăng nhập.
Các capability khác được probe bằng chính code sẽ dùng chúng (đăng ký cùng adapter của từng provider), để probe và
lời gọi thật không lệch nhau. Probe tốn một chút (một lần gọi API hay một lượt của gói đăng ký), nên chỉ chạy khi gọi
rõ:

```bash
vedee doctor --json            # đọc kết quả đã có; không gọi model nào
vedee doctor --probe           # dò mọi provider tìm thấy
vedee doctor --probe openai    # chỉ một provider
```

Kết quả giữ ở `.vedee/providers.json` của workspace (theo máy, không vào git, không chứa khoá). Ô chưa dò thì coi
là không có (`usable: null`).

## 3. Cấu hình

`vedee.tools.json` của workspace (schema: `core/schemas/tools.schema.json`):

```json
{
  "providers": [
    { "provider": "anthropic", "access": "subscription" },
    { "provider": "openai", "access": "api", "models": { "image-generation": "gpt-image-1" } },
    { "provider": "google", "enabled": false }
  ],
  "routing": {
    "quality": { "image-generation": ["google", "openai", "antigravity"] },
    "budget": { "apiTokensPerProject": 2000000, "apiImagesPerProject": 12 },
    "asyncSubmission": { "art": { "timeout": 30 } }
  }
}
```

- `providers` chỉ để thu hẹp hoặc chỉnh: không có mục nào thì mọi provider tìm thấy trên máy đều dùng được; có mục
  thì chỉ những provider được liệt kê; `enabled: false` tắt một provider. Model mặc định nằm trong bảng của registry,
  đè bằng `models`.
- Credential không bao giờ nằm trong file này: chỉ đọc từ biến môi trường, lúc gọi.
- **Dạng cũ đọc được mãi**, để không workspace nào phải sửa file và không video đã khoá nào bị coi là cũ:
  `image[]` có `detect` và `run` là công cụ tự khai interface `cli`; `"satellite": true` là interface
  `async-submission`; `waitMinutes` và `timeoutMinutes` đọc là `timeout` (phút). `vedee doctor` ghi chú tên mới.

## 4. Router

`core/pipeline/providers/router.mjs`, một hàm thuần: cùng yêu cầu, cùng báo cáo registry, cùng cấu hình thì cùng lựa
chọn. Theo thứ tự (quyết định của chủ kênh O8 và 28/11/2026):

1. **Capability.** Chỉ giữ cách gọi có đủ capability đã xác minh (hoặc tự khai, với host-provider và công cụ tự
   khai). Research và verify cần `web-search`; ảnh cần `image-generation`; có schema thì cần `structured-output`; có
   ảnh để xem thì cần `vision`.
2. **Quota.** Quá ngân sách API của dự án (`routing.budget`) thì bỏ các cách gọi tính tiền theo lần (access `api`).
3. **D11.** Lần duyệt (reviewer) loại provider đã làm hạng mục đó, khi còn provider khác đủ capability; không còn thì
   dùng provider có và ghi `single-provider`.
4. **Chất lượng trước.** Thứ tự `routing.quality` của capability chính, không có thì mặc định của core (chữ:
   host → anthropic → openai → google; ảnh: openai → google → antigravity). Cùng hạng thì subscription trước api.
   Nơi vẽ async-submission chỉ được dùng khi không còn nơi vẽ sync-call.
5. **Fallback.** Ảnh không ai vẽ được thì vẽ vector (`svg-generation`); chữ không ai trả lời được thì dừng ở
   `waiting` kèm lý do, không treo.

Provider không vào dấu vân tay: đổi provider không làm video đã khoá phải làm lại. Provenance ghi provider, model và
access của từng sản phẩm.

**Khi nào router trả lời các lần hỏi chữ.** Chỉ khi workspace bật nó: `vedee.tools.json` có `providers` hoặc
`routing`, và không ép cách gọi cũ (`VEDEE_LLM`, hay `"llm": "cli" | "api" | "host"` trong `vedee.tools.json`). Không
bật thì `ask()` chạy y như trước (Claude CLI, rồi Claude API). Đã bật thì nên chạy `vedee doctor --probe` trước: ô
chưa dò coi là không có, nên một pha cần `web-search` sẽ dừng ở `waiting` nếu chưa provider nào được xác minh.

Vai của mỗi lần hỏi (maker hay reviewer) và hạng mục của nó lấy từ tên lần hỏi (`review-art` duyệt `art`,
`verify.notes` duyệt `research`, `storyboard` làm `video`…), trừ khi pha truyền rõ `role` và `item`. Mỗi câu trả lời
được ghi vào `work/asks.json` của dự án: lần hỏi, vai, hạng mục, provider, access, interface, model, D11, lý do chọn,
token. D11 đọc ai đã làm hạng mục từ đó; ngân sách `routing.budget.apiTokensPerProject` cộng token của access `api`.

**Ngân sách tính bằng token, không bằng tiền**: API của các hãng trả số token của mỗi lần gọi nhưng không trả giá,
và giá theo model đổi thường xuyên; một bảng giá trong core sẽ sai mà không ai biết. Muốn ước chi phí, chủ kênh nhân
token với giá đang niêm yết của model đó (model nằm trong `work/asks.json`): ví dụ 2 triệu token với giá trung bình
10 USD cho một triệu token là khoảng 20 USD cho một video. Ảnh có trần riêng, `apiImagesPerProject`.
Provider hỏng vì khoá, hạn mức, mạng hay model thì router thử provider kế tiếp trong danh sách đã xếp; model từ chối
thì không thử nơi khác. Khi lệnh không chạy trong một dự án (không có thư mục `work`, ví dụ một lần hỏi
ngoài `vedee run`), không có `asks.json` để đọc hay ghi: D11 và ngân sách token không được tính cho lần hỏi đó.
Trần số ảnh API (`apiImagesPerProject`) chỉ có hiệu lực khi pha `art` vẽ ảnh qua router (bước "Provider ảnh").

## 5. Ảnh raster

Hạng mục art brief có `"medium": "raster"` cần một ảnh vẽ. Hai cửa, cùng một phiếu và cùng một kiểm tra máy:

- **sync-call**: Vedee gọi provider ảnh (hiện là công cụ tự khai trong `image[]`; qua router tới openai, google,
  antigravity ở bước tiếp theo của làn M), từng ảnh một;
- **async-submission**: nơi vẽ ngoài Vedee đọc phiếu bằng `vedee next <project> --json` (phần tử `orders` có `handIn.via: "submit"`, trường `order`, một work-order v1 có khối
  `asset`, prompt dựng bằng đúng `rasterPrompt()` của đường sync-call, nằm trong `instructions.user`), vẽ, rồi nộp
  bằng `vedee submit <project> art/<name> <file> --provider <p> --model <m>`. Cách làm ở
  [provider-guide.md](../guide/provider-guide.md).

**Kiểm tra máy** (`core/pipeline/raster.mjs`, `checkRasterImage`), đọc bằng ffmpeg kèm Remotion nên cùng file cho
cùng kết quả trên mọi máy:

- PNG hoặc JPEG, xét theo nội dung file (WebP không nhận vì ffmpeg kèm Remotion không đọc được);
- cạnh ngắn ít nhất 1024 px; vuông, sai lệch tối đa 2%;
- dải viền có màu trung bình lệch màu `paper` tối đa ΔE 8 (CIE76);
- ảnh không trống.

Ảnh hỏng từ sync-call bị xoá và hình đó vẽ vector; ảnh nộp hỏng thì `submit` không ghi gì và in lỗi cụ thể.

**Nộp thành công**: ảnh chép vào `art/<name>.png|jpg`; `project.lock.json` ghi dấu vân tay mà pha `art` tính
(`artFingerprint`, không chứa provider); `art/manifest.json` thêm `provenance[name]` (provider, model, `snapshotId`,
`promptHash`, `references`, `at`); `work/submit.json` ghi lần nộp. Ảnh nộp sau khi pha `art` xong mở lại riêng pha
`art` để đạo diễn xem.

**Không treo**: hình đã hiện hành thì không nộp đè được; đạo diễn trả lại thì phiếu mới mang `directorNote`, tối đa
hai lần; quá `timeout` (mặc định 30 phút) kể từ lần hỏi đầu mà chưa có ảnh thì vẽ vector và đi tiếp.

## 6. Các bước

| Bước | Việc | Trạng thái |
|---|---|---|
| Cũ 0–2 | `doctor`, `next`, `submit` ảnh raster, kiểm tra ảnh (core 0.2.21) | xong |
| Registry | bốn provider, cấu hình mới và cũ, capability-probe (#63) | xong |
| Router | capability, quota, D11, chất lượng, subscription trước api (#67) | xong |
| `doctor --probe` | bảng provider trong `vedee doctor` (#68) | xong |
| Adapter chữ | openai (Responses API), google (generateContent): chữ, JSON theo schema, ảnh, tìm web; probe structured-output, vision, web-search qua chính adapter đó (#72) | xong |
| Provider chữ | `ask()` hỏi router khi workspace bật; anthropic thành adapter, có probe; `work/asks.json`; ngân sách theo token (#73) | xong |
| Provider ảnh | pha `art` gọi router; openai, google, antigravity; provenance có access | chưa làm |
| Tên trong code | `next --json` dùng tên mới (`who: "provider"`, `waiting-for-submission`), giữ tên cũ một bản phát hành | chưa làm |

Tới khi bước cuối xong, `vedee next --json` vẫn dùng tên cũ: `who: "satellite"`, trạng thái `waiting-for-satellite`,
trường `satellite`. Chúng nghĩa là "chờ một ảnh nộp bằng async-submission".

## 7. Tương thích lâu dài

- Mọi phiếu và hồ sơ có `version`. Thêm trường không phá bên đọc cũ; đổi nghĩa một trường thì nâng `version`.
- `vedee.tools.json` dạng cũ chạy y nguyên; tên trường cũ trong schema và dữ liệu đã khoá giữ nguyên.
- `art/manifest.json` và `project.lock.json` chỉ thêm khoá; mục provenance cũ không bị viết lại.
- Video đã khoá không bị vẽ lại khi đổi provider, vì dấu vân tay không chứa provider.
