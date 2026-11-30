# Thuật ngữ dự án Vedee

Mỗi mục gồm: thuật ngữ chuẩn, cách gọi tiếng Việt trong dự án, và nó nằm ở đâu trong mã hoặc dữ liệu.
Khi hai cách gọi cùng tồn tại, cột đầu là cách nên dùng.

## 1. Sản phẩm

| Thuật ngữ | Tiếng Việt | Nghĩa trong Vedee |
|---|---|---|
| **Motion graphics** | đồ hoạ chuyển động | Thể loại video Vedee làm ra: hình vẽ và chữ chuyển động theo lời đọc, không quay phim. |
| **Explainer** | video giải thích | Video ngắn trả lời một câu hỏi lõi, 45–90 giây, khổ dọc 1080×1920. |
| **Keyword** | từ khoá | Đầu vào duy nhất của một video, ví dụ "phở". |
| **Hook** | câu mở | Chương đầu: nêu điều gây tò mò và câu hỏi lõi. Beat có `role: "hook"`. |
| **CTA** (call to action) | lời mời | Câu cuối mời người xem bình luận. Beat có `role: "cta"`. |

## 2. Kiến trúc (architecture tiers)

Phụ thuộc một chiều: dự án → kênh → core.

| Thuật ngữ | Tiếng Việt | Nghĩa trong Vedee |
|---|---|---|
| **Core** | lõi, corebase | Mã ít thay đổi: pipeline, bộ dựng, kiểu cảnh chung, schema, lệnh `vedee`. Thư mục `core/`, có số phiên bản trong `core/VERSION`. |
| **Channel** | kênh | Bộ nhận diện dùng chung cho mọi video của một kênh (brand kit): giọng, màu, phông, nhịp, bộ âm thanh, hiệu ứng mặc định. Thư mục `channels/<id>/`. |
| **Channel defaults** | nền chuẩn của kênh | Thiết lập Vedee đặt sẵn cho mọi kênh (`core/channel-defaults.json`): khổ hình, nhịp, giọng đọc, phụ đề, âm thanh, hiệu ứng. `channel.json` của kênh chỉ ghi phần khác nền chuẩn, cộng `id`, `name`, `editorial`; `vedee channel show` in ra thiết lập sau khi gộp. |
| **Project** | dự án | Một video: dữ liệu, minh hoạ riêng, file sinh ra. Thư mục `projects/<id>/`. |
| **Extension** | phần mở rộng | Thứ kênh hoặc dự án cắm vào bộ dựng (cảnh, minh hoạ, âm thanh) qua file `index`. |
| **Promotion rule** | quy tắc thăng cấp | Dùng ở hai dự án thì chuyển lên kênh; dùng ở hai kênh thì chuyển lên core. |

## 3. Pipeline

| Thuật ngữ | Tiếng Việt | Nghĩa trong Vedee |
|---|---|---|
| **Pipeline** | luồng | Chuỗi 12 stage biến từ khoá thành video. |
| **Stage** | pha | Một bước của pipeline; đọc artifact của stage trước, ghi artifact của mình. |
| **Artifact** | file kết quả | File một stage ghi ra, ví dụ `4-script.json`. |
| **Approval gate** | cổng duyệt | Chỗ pipeline dừng chờ người duyệt. Có ba: `angle`, `script`, `video`. Người duyệt chỉ duyệt ba cổng này; việc AI tự làm do đạo diễn nghiệm thu. Mỗi cổng đặt `manual` hoặc `auto` trong `channel.json`. |
| **Human-in-the-loop** | có người duyệt | Cách vận hành mà máy làm, người quyết ở các cổng. |
| **Machine check** | kiểm tra máy | Các điều kiện tự động phải qua trước cổng hoặc trước khi render. Lệnh `vedee check`. |
| **Art parts** | phần của hình | Những thứ một minh hoạ phải cho thấy rõ, mỗi thứ một phần riêng (`parts` trong `6-art-brief.json`). Mỗi nhãn của cảnh `callouts` phải là một phần của hình đó (kiểm tra `art-parts-named`, luật L-009). |
| **Warning** | cảnh báo | Điều một kiểm tra mới tìm thấy ở dự án tạo trước kiểm tra đó (`CHECK_SINCE`): `vedee check` in ra nhưng không chặn. |
| **Backend** | — | Tên cũ trong code (`backend()` của `llm.mjs`, biến `VEDEE_LLM`) cho cách gọi Claude: `cli`, `api` hoặc `host`. Thuật ngữ chuẩn là access và interface của provider `anthropic` (mục 3a). |
| **Submit** | nộp | Lệnh `vedee submit`: nộp một sản phẩm bằng async-submission (hiện là ảnh raster); Vedee kiểm tra máy, đóng băng và ghi provenance. Hỏng thì không ghi gì. |
| **Provenance** | nguồn gốc | Ai làm một sản phẩm: provider, model, access, dấu vân tay prompt. Với ảnh raster nằm trong `art/manifest.json`. Provider không nằm trong dấu vân tay. |
| **Doctor** | khám máy | Lệnh `vedee doctor`: máy có gì, thiếu gì, mỗi thứ thiếu chặn pha nào và Vedee làm gì thay. |

Mười hai stage. Sau stage 6, ba nhánh việc chạy song song: dựng cảnh rồi vẽ, âm thanh, giọng đọc.

| # | Stage | Artifact | Việc làm |
|---|---|---|---|
| 1 | **Brief** | `1-brief.json` | Từ khoá → intent, khán giả, mục tiêu. |
| 2 | **Angle** | `2-angles.json` | Khảo sát sơ bộ → 3–5 góc kể. Cổng 1. |
| 3 | **Research** | `3-research.json` | Câu hỏi → nguồn → dữ kiện → khoảng trống → insight. |
| 4 | **Verify** | `3-verification.json` | Biên tập trưởng mở từng nguồn, cho mỗi dữ kiện một phán quyết. |
| 5 | **Script** | `4-script.json` | Biên kịch viết, biên tập trưởng nghiệm thu. Cổng 2. |
| 6 | **Direction** | `5-direction.json` | Định hướng sáng tạo riêng của video. |
| 7 | **Storyboard** | `6-storyboard.json`, `6-art-brief.json` | Chọn cảnh cho từng beat, liệt kê hình cần vẽ. |
| 8 | **Art** | `art/` | Vẽ minh hoạ, chất liệu nền, phông cảnh; đạo diễn nghiệm thu. |
| 9 | **Sound** | `music.json`, `sfx.json`, `media/kit/` | Viết nhạc nền và chọn chất tiếng động. |
| 10 | **Voice** | `timeline.json`, `media/audio/` | Đọc lời và đo mốc thời gian. |
| 11 | **Render** | `out/<id>.mp4` | Dựng video và ghi bài đăng. |
| 12 | **Review** | `review.json` | Đạo diễn xem từng cảnh, trả lại lỗi chặn, dựng lại và xem lần nữa. Cổng 3. |

## 3a. Provider và router

Thuật ngữ theo cách các nhà cung cấp model và agent dùng ([ADR 0008](docs/adr/0008-provider-registry-and-router.md),
[docs/providers.md](docs/providers.md)). Không dùng "vệ tinh", "đẩy/kéo", "chủ nhà" trong tài liệu và cấu hình mới.

| Thuật ngữ | Tiếng Việt | Nghĩa trong Vedee |
|---|---|---|
| **Provider** | nhà cung cấp | Hãng có model Vedee gọi được: `anthropic`, `openai`, `google`, `antigravity` (`core/pipeline/providers/registry.mjs`). |
| **Model** | mô hình | Một model cụ thể của provider (`claude-opus-5-5`, `gpt-image-1`…). Mặc định nằm ở bảng của registry, đè bằng `providers[].models` trong `vedee.tools.json`. |
| **Access** | cách truy cập | `subscription` (CLI đã cài và đăng nhập, tính vào gói của chủ kênh) hoặc `api` (khoá trong biến môi trường, tính tiền theo lần gọi). |
| **Interface** | giao diện gọi | `cli` (dòng lệnh), `http` (endpoint của provider) hoặc `host` (agent đang lái Vedee trả lời qua phiếu). Công cụ tự khai còn có `async-submission`. |
| **Endpoint** | điểm gọi | Địa chỉ HTTP của API một provider. |
| **Credential** | thông tin xác thực | Khoá API. Chỉ đọc từ biến môi trường lúc gọi; không bao giờ ghi vào file, log hay lock. |
| **Quota** | hạn mức | Giới hạn dùng của một provider hay ngân sách của dự án (`routing.budget`). Hết ngân sách thì router bỏ access `api`. |
| **Capability** | năng lực | Việc một provider làm được: `text`, `structured-output`, `vision`, `image-generation`, `svg-generation`, `web-search`. Chỉ tính khi một capability-probe đã xác minh. |
| **Capability-probe** | dò năng lực | Một lần gọi thật, rẻ, có đáp án kiểm được, xác minh một capability trên máy này. `vedee doctor --probe`; kết quả ở `.vedee/providers.json`. |
| **Provider registry** | danh bạ provider | Danh sách provider đã biết, cách tìm từng access, và báo cáo capability đã xác minh (`core/pipeline/providers/`). |
| **Router** | bộ định tuyến | Chọn provider cho từng request: capability → quota → D11 → chất lượng → subscription trước api → fallback (`router.mjs`). |
| **Routing-policy** | chính sách định tuyến | Mục `routing` trong `vedee.tools.json`: thứ tự chất lượng theo capability, ngân sách, async-submission. |
| **Host-provider** | host-provider (tên cũ: chủ nhà) | Agent đang lái Vedee (Claude Code, Codex…) tự trả lời các lần hỏi qua phiếu (`VEDEE_LLM=host`, `vedee answer`). Capability của nó là tự khai. |
| **Output** | kiểu đầu ra | `text`, `json`, `svg` hoặc `image`. |
| **Format** | định dạng | Định dạng file ảnh: `png`, `jpg`, `webp`, `svg`. Ảnh raster chỉ nhận `png`, `jpg`. |
| **Request / response** | yêu cầu / phản hồi | Một lần hỏi một provider và câu trả lời của nó. |
| **Work-order** | phiếu giao việc | Việc giao cho một vai: sản phẩm, đầu vào, schema, luật, tiêu chí chấm. `vedee next --json` in phiếu dưới dạng dữ liệu. |
| **Sync-call** | gọi đồng bộ | Vedee tự gọi provider và chờ phản hồi (thay "đẩy"). |
| **Async-submission** | nộp không đồng bộ | Việc làm ngoài Vedee, đọc phiếu bằng `vedee next`, nộp bằng `vedee submit` (thay "vệ tinh, kéo"). |
| **Timeout** | hạn chờ | Thời gian chờ tối đa, tính bằng phút. Tên cũ `waitMinutes`, `timeoutMinutes` vẫn đọc được. |
| **Fallback** | phương án dự phòng | Cách đi tiếp khi không có provider phù hợp: ảnh raster thì vẽ vector (`svg-generation`), chữ thì dừng ở `waiting` kèm lý do. |
| **Maker / reviewer** | người làm / người duyệt | Vai làm một hạng mục và vai nghiệm thu nó. Người làm không tự duyệt; khi có từ hai provider, người duyệt là model của provider khác (D11). |
| **Review round** | lượt duyệt | Một lần người giao xem và trả lại; tối đa hai lượt cho mỗi hạng mục. |
| **Gate** | cổng duyệt | Một trong ba cổng của chủ kênh (mục 3, "Approval gate"). |

## 3b. Sáng tạo theo dự án

Nguyên tắc: cấu trúc chung, giá trị sáng tạo riêng. Kênh khoá thương hiệu; mỗi dự án tự quyết phần còn lại.

| Thuật ngữ | Tiếng Việt | Nghĩa trong Vedee |
|---|---|---|
| **Brand lock** | khoá thương hiệu | Những thứ mọi video của kênh phải giữ: giọng đọc, khổ hình, cấu trúc, phụ đề đọc được, khung chương, và các điều luật trong `laws.json`. |
| **Law** | luật ghi nhớ | Quy tắc ghi lại sau một lỗi nghiêm trọng để nó không tái diễn. Mỗi luật có nội dung, lý do, pha áp dụng, sự cố gốc và tên kiểm tra máy nếu có. Có hai lớp: luật nền và luật kênh. Lệnh `vedee law list`, `vedee law add`. |
| **Base law** | luật nền | Luật đi cùng Vedee, mọi kênh đều có và không bỏ hay thay được: chín luật L-001…L-009 trong `core/laws.json`, ba tầng. Từ 29/11/2026 số hiệu đã đánh lại; `merged` ghi số cũ, bảng cũ → mới ở `docs/laws-v2.md`. |
| **Tier (of a law)** | tầng (của luật) | 1 cứng (chủ quyền, sự thật, tôn trọng và pháp lý), 2 có ngưỡng đo (đọc được, bố cục, thời điểm, âm thanh), 3 hướng dẫn phong cách (nhịp chuyển động, hình). |
| **Tolerance** | ngưỡng | Con số mà máy kiểm tra của một luật đọc, ghi ở trường `tolerance` của luật trong `core/laws.json`: nguồn duy nhất, kiểm tra không tự gõ số. `{}` là không dung sai. |
| **Channel law** | luật kênh | Luật riêng của một kênh, thêm vào luật nền. `channels/<id>/laws.json`; `vedee law add` ghi vào đây. |
| **Structural guarantee** | bảo đảm bằng cấu trúc | Cách chặn lỗi mạnh nhất: mã được viết sao cho không thể làm sai. Ví dụ L-001: hình Việt Nam chỉ được vẽ qua một component luôn có Hoàng Sa và Trường Sa. |
| **Creative direction** | định hướng sáng tạo | Quyết định riêng cho một video: ý tưởng, bảng màu, nền, nét vẽ, chuyển động, đề bài nhạc và tiếng động. `5-direction.json`. |
| **Lead** | người giao và duyệt | Vai vừa giao việc vừa nghiệm thu cho một nửa của video. Có hai: biên tập trưởng (chữ) và đạo diễn (hình và tiếng). |
| **Editor** | biên tập trưởng | Người giao và duyệt của nửa chữ: mở từng nguồn để đối chiếu dữ kiện, rồi nghiệm thu kịch bản trước cổng 2. |
| **Verdict** | phán quyết | Kết quả đối chiếu một dữ kiện với nguồn: `supported` (nguồn nói đúng vậy), `partly` (chỉ đúng một phần), `unsupported` (nguồn không nói vậy, bị loại khỏi kịch bản), `unverified` (không mở được nguồn). `3-verification.json`. |
| **Director** | đạo diễn | Người giao và duyệt của nửa hình và tiếng, kiêm ba việc: đặt định hướng sáng tạo, giao việc, và nghiệm thu. Người làm không bao giờ tự duyệt việc của mình. |
| **Work order** | phiếu giao việc | Phần mở đầu mọi yêu cầu gửi tác nhân làm: vai, sản phẩm phải nộp, vì sao cần, và sẽ bị chấm theo những điểm nào. |
| **Acceptance criteria** | tiêu chí nghiệm thu | Điểm chấm của từng vai: phần cố định theo vai cộng phần đạo diễn thêm cho riêng video (`acceptance` trong `5-direction.json`). |
| **Review** | nghiệm thu | Đạo diễn nhìn sản phẩm và chấm: bảng minh hoạ sau khi vẽ, mỗi cảnh một khung hình sau khi dựng. Chỉ trả lại lỗi thật, tối đa hai lần. `review.json`, `work/`. |
| **Blocker / minor** | lỗi chặn / lỗi nhỏ | Lỗi chặn là thứ người xem thấy là sai hoặc phạm luật, phải sửa. Lỗi nhỏ chỉ được ghi lại. |
| **Art sheet** | bảng minh hoạ | Một ảnh gom mọi hình của dự án trên đúng nền và màu của video, để đạo diễn nghiệm thu. `out/art-sheet.png`. |
| **Ledger** | sổ định hướng đã dùng | Tóm tắt định hướng của các dự án trước, đưa cho đạo diễn như danh sách những gì không được lặp lại. |
| **Specialist agent** | tác nhân chuyên biệt | Một lần gọi Claude với một nhiệm vụ. Sáu vai làm: chiến lược, nghiên cứu, biên kịch, dựng cảnh, hoạ sĩ, âm thanh. Chỉ nhận khoá thương hiệu, định hướng và phần việc của mình. |
| **Palette role** | vai màu | Tám vai trong bảng màu: `paper`, `paperDark`, `card`, `ink`, `red` (màu nhấn), `green`, `blue`, `tan`. |
| **Contrast ratio** | độ tương phản | Tỉ lệ sáng tối giữa chữ và nền; kiểm tra máy bắt buộc đạt ngưỡng để chữ luôn đọc được. |
| **Stage** | sân khấu | Toàn bộ những gì nằm sau các cảnh, gồm bốn tầng: màu nền, chất liệu, phông cảnh, không khí. `core/renderer/stage.tsx`. |
| **Background** | nền | Lớp dưới cùng của cả video: màu nền (base) và chất liệu (texture). Không đổi suốt video. |
| **Background tile** | ô hoạ tiết nền | Hình lặp làm chất liệu nền, vẽ riêng cho từng video. `art/background-tile.svg`. |
| **Backdrop** | phông cảnh | Bối cảnh đứng sau chủ thể, cho biết đang ở đâu: dãy phố, bầu trời, hàng cây. Tối đa ba cái, mỗi cái gắn với vài chương, trôi chậm để tạo chiều sâu. `art/backdrop-<name>.svg`. |
| **Ambience** | không khí | Chuyển động chậm làm nền sống: `stars`, `fireflies`, `dust`, `embers`, `snow`, `rain`, `mist`, `sunbeams`. |
| **Parallax** | trôi lệch lớp | Phông cảnh di chuyển chậm hơn chủ thể, tạo cảm giác xa gần. |
| **Caption file** | file phụ đề | `out/<id>.srt`: các cụm phụ đề đúng như trên hình, kèm thời gian, để tải lên cùng video. |
| **Cover** | ảnh bìa | `out/<id>.cover.png`: một cảnh do Đạo diễn chọn, chụp lúc mọi thứ đã hiện, bỏ phụ đề, nhãn chương và ô câu hỏi. |
| **Caption zone** | vùng phụ đề | Dải ngang chứa phụ đề và ô câu hỏi; phông cảnh và không khí tự mờ đi ở đây (luật L-004). |
| **Emblem** | hình biểu trưng | Hình nhỏ đặt ở dải riêng dưới tiêu đề của cảnh bình chọn, ví dụ bản đồ Việt Nam. Khác với phông cảnh. |
| **Score** | bản nhạc | Nốt nhạc do tác nhân nhạc sĩ viết (nhịp, thang âm, hợp âm, giai điệu). `music.json`. |
| **Vector / raster** | hình vector / hình điểm ảnh | Vector do Claude vẽ bằng SVG; raster do công cụ tạo hình bên ngoài vẽ, nếu máy có. |
| **Image tool** | công cụ tạo hình | Công cụ dòng lệnh bên ngoài sinh ảnh raster, khai báo trong `vedee.tools.json`; Vedee tự dò cái nào có thì dùng. |
| **Fallback** | phương án dự phòng | Cách làm thay thế khi cách chính không có: không có công cụ tạo hình thì vẽ vector; dự án không có định hướng thì dùng mặc định của kênh. |


## 4. Nghiên cứu

| Thuật ngữ | Tiếng Việt | Nghĩa trong Vedee |
|---|---|---|
| **Intent** | ý định tìm kiếm | Điều người xem muốn biết khi gặp từ khoá. |
| **5W1H** | — | Ai, cái gì, khi nào, ở đâu, vì sao, thế nào. Phần `scout` của stage Angle. |
| **Entity** | thực thể | Người, nơi chốn, món ăn, sự kiện lặp lại trong đề tài. |
| **Angle** | góc kể | Một cách đi vào đề tài, gồm hook, câu hỏi lõi, mức bằng chứng, rủi ro. |
| **Source** | nguồn | Trang web được dẫn; có URL, nơi xuất bản, loại nguồn. |
| **Claim** | dữ kiện | Một câu khẳng định kiểm chứng được, gắn với nguồn và có mức `confidence` (high, medium, low). |
| **Evidence** | bằng chứng | Tập các claim trả lời một câu hỏi. |
| **Gap** | khoảng trống | Câu hỏi chưa trả lời được hoặc các nguồn mâu thuẫn. |
| **Insight** | — | Ý không hiển nhiên nối các dữ kiện lại. |

## 5. Dữ liệu (data model)

Bốn lớp dữ liệu, nối với nhau bằng mã beat.

| Thuật ngữ | Tiếng Việt | Nghĩa trong Vedee |
|---|---|---|
| **Constants layer** | lớp hằng số | `channel.json`. |
| **Editorial layer** | lớp biên tập | `4-script.json`: nói gì, dựa trên dữ kiện nào. |
| **Presentation layer** | lớp trình bày | `6-storyboard.json`: trên màn hình có gì khi từng beat được đọc. |
| **Measured layer** | lớp số đo | `timeline.json`: máy ghi, không sửa tay. |
| **Chapter** (segment) | chương | Một chặng của câu chuyện; có nhãn và câu hỏi hiện trên màn hình. |
| **Beat** | beat, câu thoại | Một câu đọc trong một hơi. Đơn vị nhỏ nhất của kịch bản. |
| **Beat id** | mã beat | Khoá chính (primary key) của toàn hệ thống: dữ kiện, phụ đề, cảnh, hiệu ứng, mốc thời gian đều trỏ về nó. |
| **`text` / `say`** | phụ đề / lời đọc | `text` hiện trên phụ đề ("năm 1913"); `say` là cách giọng đọc ("năm một chín một ba"), chỉ điền khi khác `text`. |
| **Pronunciations** | từ điển phát âm | Cặp viết và đọc áp dụng cho mọi beat. |
| **Highlights** | từ nhấn | Từ trong `text` được tô nổi trên phụ đề. |
| **Breath** | quãng nghỉ | Khoảng nghỉ sau beat: `none`, `short`, `long`. |
| **Scene** | cảnh | Một khung hình giữ qua một hoặc vài beat liên tiếp của cùng chương. |
| **Scene type** | kiểu cảnh | Mẫu cảnh có sẵn: `versus`, `stamp`, `spot`, `callouts`, `lineup`, `balance`, `poll`, `map`, các cảnh số liệu `stat`, `compare`, `units`, cảnh hành trình `journey` và cảnh biến hình `morph`. |
| **Journey** | cảnh hành trình | Một minh hoạ đi theo đường vẽ tay từ điểm đầu tới điểm cuối, vết đường hiện theo sau (GSAP MotionPath). Đường tượng trưng, không phải bản đồ (L-001). |
| **Unit chart** | biểu đồ đơn vị | Cảnh `units`: mỗi đơn vị một dấu (chấm, ô, hình người), hiện từ tâm ra, rồi phần được đếm đổi màu nhấn, kèm số "13/40". Hai con số theo luật L-002. |
| **Bounding box** | hộp bao | Hình chữ nhật quanh một thứ cảnh vẽ (chữ, hình, đồ trang trí), đo trong trình duyệt bằng composition `Layout`. Với chữ còn có vùng chữ thật (`ink`). |
| **Checkpoint** | điểm kiểm tra | Khung của một cảnh nơi kiểm tra bố cục đo hộp bao: cuối mỗi chuyển động, dọc mỗi lần di chuyển, và khung đã dừng (ADR 0006, luật L-005). |
| **Span** | khoảng | Đoạn khung mà một chuyển động chạy, do `tween`, `pop`, `ease`, `drawIn` hay `span` báo; từ đó suy ra điểm kiểm tra. |
| **Morph** | cảnh biến hình | Cảnh `morph`: một hình bóng biến thành hình bóng khác (GSAP MorphSVG). Hai minh hoạ phải là hình bóng một nét `<path>`; tối đa một cảnh mỗi video. |
| **Focus** | máy quay tiến vào | Trường `focus` của cảnh: máy quay tiến vào một điểm (1,2–2 lần) khi lời đọc tới mốc. Tối đa hai lần mỗi video. |
| **Figure scene** | cảnh số liệu | Cảnh hiện con số: `stat` (một số lớn đếm lên), `compare` (2–4 thanh). Mỗi số phải trỏ tới một dữ kiện đã xác nhận mà lời đọc của cảnh dựa vào (luật L-002). |
| **Props** | tham số | Dữ liệu điền vào một kiểu cảnh. |
| **Scene catalog** | danh mục cảnh | Mô tả mọi kiểu cảnh, âm thanh, chuyển cảnh, hiệu ứng mà stage Storyboard được phép chọn. Phần mô tả cho prompt nằm ở `core/pipeline/scene-catalog.json`; renderer chỉ giữ `core/renderer/shared.json`; kênh thêm `channels/<id>/catalog.json`. |
| **Cue** | mốc theo lời | Cụm từ trong `text`; chi tiết gắn cue sẽ xuất hiện đúng lúc cụm từ đó được đọc. Thuộc tính `at`. |
| **Art** | minh hoạ | Hình vẽ gọi theo tên: file `.svg` trong `art/` hoặc component đăng ký bằng mã. Luôn vừa khung 400×400, đặt theo tâm. |
| **Art brief** | đề bài minh hoạ | Danh sách hình cần vẽ kèm mô tả. `6-art-brief.json`. |
| **Publish** | bài đăng | Tiêu đề, mô tả, hashtag, danh sách nguồn. Ghi ra `out/<id>.publish.txt`. |
| **Schema** | — | Khuôn bắt buộc của một file dữ liệu. Thư mục `core/schemas/`. |

## 6. Hình ảnh

Một video có 5 compositing layer, từ dưới lên. Đây là cách nhìn của bộ dựng; bảng mười lớp kỹ thuật trong
`blueprint.md` tách lớp 1 thành nền, phông cảnh và không khí (lớp 1–3 ở đó), nên có bảy lớp hình.

| # | Thuật ngữ | Tiếng Việt | Nội dung |
|---|---|---|---|
| 1 | **Stage** | sân khấu | Nền, chất liệu, phông cảnh, không khí. |
| 2 | **Scene layer** | lớp cảnh | Minh hoạ, nhãn, tiêu đề, bản đồ. |
| 3 | **Overlay graphics** | khung chương | Nhãn chương (chapter chip) và ô câu hỏi (question pill). |
| 4 | **Open captions** | phụ đề | In cứng vào hình. |
| 5 | **Grain overlay** | vân giấy | Lớp hạt phủ toàn khung, và giấy WebGL nếu Đạo diễn chọn. |

| Thuật ngữ | Tiếng Việt | Nghĩa trong Vedee |
|---|---|---|
| **Compositing layer** | lớp hình | Một lớp trong chồng hình của video. |
| **Karaoke captions** | phụ đề tô từng từ | Từ đang đọc được tô màu. Kiểu khác: `phrase` (hiện cả cụm), `off`. |
| **Chip** | nhãn | Ô chữ nhỏ bật ra cạnh minh hoạ. |
| **Transition** | chuyển cảnh | Cách một cảnh đi vào: `cut`, `fade`, `zoom`, `push-left`, `push-up`, `wipe`; và hai kiểu nổi bật `iris` (mở tròn), `paper-tear` (xé giấy), chỉ một cảnh mỗi video (luật L-008). |
| **Camera move** | chuyển động máy quay | Dịch chuyển chậm suốt một cảnh: `push-in`, `pull-out`, `drift-left`, `drift-right`, `none`. |
| **Camera shake** | rung | Rung ngắn khi có va chạm, ví dụ con dấu đóng xuống. |
| **Overlay effect** | hiệu ứng phủ | Hiệu ứng đặt lên trên cảnh theo cue: `steam`, `sparkle`, `burst`, `spotlight`, `shake`. |
| **Target** | điểm đặt | Vị trí của hiệu ứng phủ: `center`, `left`, `right`, `top`. |
| **Mark** | nhấn chữ | Nét vẽ tay lên một chữ trong cảnh, vẽ ra khi lời đọc tới mốc: `circle` (khoanh tròn), `underline` (gạch dưới), `highlight` (tô bút dạ), `strike` (gạch bỏ), `box` (đóng khung). Trường `marks` của cảnh. |
| **Feel** | chất chuyển động | Cách nhãn, con dấu, minh hoạ bật ra: `smooth` (bật nhanh, vượt nhẹ), `bouncy` (rơi và nảy), `snappy` (tới ngay), `soft` (chậm rãi). Trường `motion.feel`; đường cong làm bằng GSAP CustomEase, CustomBounce. |
| **Title style** | kiểu hiện tiêu đề | Cách tiêu đề và chữ lớn hiện ra: `pop` (bật ra nguyên khối), `rise-words` (từng từ nổi lên) hoặc `rise-lines` (từng dòng trồi lên từ sau mặt nạ). Trường `motion.titleStyle`. |
| **Draw-on** | nét vẽ hiện dần | Minh hoạ SVG được vẽ ra từng nét khi xuất hiện, màu tô hiện sau (`evolvePath`). Trường `motion.drawOn` trong định hướng. Không áp dụng cho bản đồ của kênh (L-001). |
| **VFX** | hiệu ứng hình | Gọi chung transition, camera move, overlay effect, mark và draw-on. |
| **Finishing** | hoàn thiện hình | Khâu cuối phủ lên toàn khung: hạt giấy tĩnh, và giấy WebGL nếu Đạo diễn chọn. |
| **Paper texture** | giấy WebGL | Vân giấy vẽ bằng shader WebGL, phủ lên toàn khung: `paper` (thớ sợi), `crumpled` (giấy nhàu). Trường `motion.paper` trong định hướng. Shader chỉ chạy **một lần** mỗi dự án (`vedee paper`), ra `media/paper-<style>-<seed>.png` lưu cùng dự án; video chỉ phủ ảnh này nên dựng nhanh và tái lập được. |
| **Safe area** | vùng an toàn | Vùng không bị giao diện của nền tảng che; nội dung chính phải nằm trong đó. |
| **Tableau** | cảnh biến hoá | Kế hoạch (`docs/animation.md`): một cảnh trải nhiều câu trong một chương, trong đó đồ vật của đề tài đổi bố cục theo lời đọc. Kiểu cảnh `tableau`. |
| **Cast** | dàn vật | Các vật trong một `tableau`: hình do Họa sĩ vẽ (`art`) hoặc hình vẽ bằng code (`token`). Trường `cast`. |
| **Step** | bước | Một lần đổi bố cục trong `tableau`, gắn với một cụm từ của lời đọc (`at`). Trường `steps`. |
| **Count**, **tally** | số vật, số đếm | `count`: số vật để trang trí, không mang nghĩa số liệu. `tally`: một con số đếm có nghĩa, kèm `claim`, đi qua luật L-002. |

Lưu ý về chữ SFX: trong nghề phim, SFX có thể chỉ **practical effects** (hiệu ứng thật lúc quay) hoặc **sound effects**. Vedee không quay phim nên không có practical effects; trong dự án, `sfx` luôn nghĩa là sound effects.

## 7. Âm thanh

Một video có 3 audio track:

| Thuật ngữ | Tiếng Việt | Nghĩa trong Vedee |
|---|---|---|
| **VO** (voice-over), narration | giọng đọc | Sinh bằng VieNeu TTS. Kênh đưa danh sách giọng (mỗi miền một giọng), Đạo diễn chọn một giọng cho từng video. |
| **Music bed**, BGM | nhạc nền | Vòng lặp chạy suốt video. Bản của dự án do pha `sound` tổng hợp ở `media/kit/music/bed.wav`; bản của kênh, `channels/<id>/audio/music/bed.wav`, chỉ dùng khi dự án không có. |
| **Sound effects** (`sfx`) | tiếng động | `pop`, `tick`, `whoosh`, `stamp`, `ding`. Phần lớn tự động theo cue và đổi chương. |

| Thuật ngữ | Tiếng Việt | Nghĩa trong Vedee |
|---|---|---|
| **Audio track**, stem | track tiếng | Một đường âm thanh riêng trong bản phối. |
| **TTS** (text-to-speech) | chuyển chữ thành giọng | Công cụ đọc lời. |
| **Take** | đoạn đọc | Một lần đọc liền. Mỗi chương là một take, để câu nối câu tự nhiên. |
| **Forced alignment** | căn chỉnh | Tìm thời điểm từng từ được đọc trong take. Vedee dùng Whisper nghe lại rồi khớp với lời. |
| **Match score** | điểm khớp chữ | Tỉ lệ lời đọc khớp với kịch bản; dưới 90% thì take bị đọc lại. |
| **Word timing** | mốc thời gian từng từ | Thời điểm bắt đầu và kết thúc của mỗi từ phụ đề. |
| **Pacing** | nhịp | Khoảng lặng quanh các take: `lead`, `gap`, `tail` (tính bằng khung hình). |
| **Ducking** | hạ nhạc | Nhạc nền tự nhỏ lại khi có giọng đọc. |
| **Sound kit** | bộ âm thanh | Nhạc nền và tiếng động của một kênh. Bản khởi đầu được tổng hợp bằng `soundkit.py`. |
| **Sound design** | thiết kế âm thanh | Việc chọn và đặt tiếng động. |
| **Mix** | bản phối | Tổng của ba track. |
| **Loudness (LUFS)** | âm lượng | Độ lớn cảm nhận của bản phối; `vedee render` in ra sau mỗi lần dựng. |
| **Peak (dBFS)** | đỉnh | Mức cao nhất của tín hiệu; gần 0 là sắp vỡ tiếng (clipping). |

## 8. Tái lập (reproducibility)

| Thuật ngữ | Tiếng Việt | Nghĩa trong Vedee |
|---|---|---|
| **Deterministic** | tất định | Cùng đầu vào luôn cho cùng đầu ra. Đúng với stage Render; không đúng với Claude, tìm kiếm web và TTS. |
| **Reproducible** | tái lập được | Dựng lại được đúng video cũ nhờ đóng băng những gì đã sinh. Mục tiêu của Vedee. |
| **Freeze** | đóng băng | Sinh một lần rồi giữ nguyên file, không sinh lại nếu đầu vào không đổi. |
| **Content hash** | dấu vân tay | Mã rút gọn từ nội dung một file; nội dung đổi thì mã đổi. |
| **Lock file** | file khoá | `project.lock.json`: ghi dấu vân tay của đầu vào từng stage và của nội dung đã duyệt. |
| **Picture version** (`picture`) | phiên bản đổi hình | Trong `core/renderer.stamp.json`: phiên bản Vedee gần nhất làm video ra khác đi. Video dựng từ phiên bản đó trở về sau vẫn còn mới; nâng phiên bản vì việc khác không bắt khoá lại video. |
| **Stale** | đã cũ | Một artifact có đầu vào đã thay đổi sau khi nó được sinh. Hiện dấu `~` trong `vedee status`. |
| **Cache** | bộ nhớ đệm | Kết quả giữ lại để khỏi làm lại, ví dụ take của chương chưa đổi lời. |
| **Idempotent** | chạy lại an toàn | Chạy một lệnh nhiều lần không sinh trùng hay làm hỏng. |
| **Seed** | hạt giống | Số cố định để thứ "ngẫu nhiên" (vị trí sao, giấy màu) lần nào cũng giống nhau. |
| **Fixture** | dữ liệu giả lập | Câu trả lời soạn sẵn để thử pipeline mà không gọi Claude. `core/pipeline/test-fixtures/`. |

## 9. Kỹ thuật dựng

| Thuật ngữ | Tiếng Việt | Nghĩa trong Vedee |
|---|---|---|
| **Remotion** | — | Thư viện dựng video bằng React; mỗi khung hình là một lần vẽ trang web. |
| **Composition** | — | Một video trong Remotion, có kích thước, số khung hình mỗi giây và độ dài. |
| **Frame**, **fps** | khung hình | Vedee dựng ở 30 khung hình mỗi giây. |
| **Sequence** | — | Một đoạn trên dòng thời gian, có điểm bắt đầu và độ dài. |
| **Render** | dựng, xuất | Tính từng khung hình rồi mã hoá thành mp4. |
| **Schedule** | lịch khung hình | Bảng tính ra từ kịch bản, storyboard và timeline: cảnh nào, từ nào, ở khung hình nào. |
| **Entry file** | file vào | File do `vedee` sinh, nối một dự án và kênh của nó vào bộ dựng. Thư mục `.vedee/`. |
| **SVG** | — | Định dạng hình vẽ vector dùng cho minh hoạ. |
| **Structured output** | đầu ra có cấu trúc | Bắt câu trả lời của Claude theo đúng một schema. |

## 10. Đặt tên

Tên là tiếng Anh, lời là tiếng Việt. Thứ máy đọc như một cái tên thì viết tiếng Anh, kebab-case; thứ người đọc thì
viết tiếng Việt. Không trộn hai thứ tiếng trong cùng một loại tên.

| Loại | Viết bằng | Ví dụ |
|---|---|---|
| Thư mục, file, id kênh | tiếng Anh, kebab-case | `channels/example/`, `my-channel` |
| Tên minh hoạ, phông cảnh | tiếng Anh, kebab-case | `egg-coffee-cup`, `backdrop-hanoi-old-quarter-night` |
| Khoá và giá trị enum trong JSON | tiếng Anh | `"region": "north"`, `"status": "done"` |
| Lệnh, cờ, tên CI, nhánh git, tiêu đề commit | tiếng Anh | `vedee init --channel`, `rename-template-channel` |
| Tên hiển thị, mô tả, ghi chú, kịch bản, tài liệu | tiếng Việt | `"name": "Kênh mẫu"`, `"note": "giọng miền Bắc"` |
| Mã dự án | ngày + từ khoá bỏ dấu (ngoại lệ) | `2026-11-che-dau` |

Mã dự án là ngoại lệ duy nhất: từ khoá là chữ của chủ kênh, không dịch. Minh hoạ đã vẽ trong các video đã khoá giữ
tên cũ (đổi tên thì phải dựng lại video).

## 11. Kế hoạch và đo lường

| Thuật ngữ | Tiếng Việt | Nghĩa trong Vedee |
|---|---|---|
| **Roadmap** | lộ trình | Thứ tự làm việc duy nhất của Vedee, trong `docs/roadmap.md`. |
| **Stage** (of the roadmap) | giai đoạn | Một khối việc trong lộ trình, có mã: `0`, `N`, `Q`, `P1`, `P2`, `H1`–`H5`, `G`, `C`. Khác **stage** (sân khấu) ở mục 6. |
| **Stage gate** | cổng giai đoạn | Điều kiện để bắt đầu giai đoạn sau. Khác **approval gate** (cổng duyệt video của chủ kênh). |
| **Lane** | làn | Cách chia việc từ 28/11/2026: mỗi làn sở hữu một số file, một phiên thợ, một pull request mở một lúc (R renderer, P pipeline, K CLI, S vedee-studio, N tài liệu; ADR 0007). Từ 29/11/2026 thay bằng chia phiên theo task (`CLAUDE.md`, mục Shipping): một điều phối, tối đa 3 phiên thợ và 1 phiên rà, hai task chạm cùng file chạy lần lượt. Tên làn còn trong lịch sử của `docs/roadmap.md`. |
| **Work package** | gói | Một đợt việc trên kho Vedee, ghi trong `build/packages/<id>.yaml`: mục tiêu, `owns`, `verify`, `done`, trạng thái (`docs/agents.md`, ADR 0014). |
| **Builder** | lead của đợt | Phiên làm một gói; chỉ ghi trong `owns` của gói (`npm run owns`), viết `build/handoff/<id>.md`. |
| **Reviewer** | người rà độc lập | Phiên rà một gói bằng ngữ cảnh mới khi diff chạm phần phải rà; ghi `build/review/<id>[.r<n>].md`. |
| **Coordinator** | điều phối | Phiên giữ hàng đợi gộp, trao lượt gộp, theo dõi các phiên thợ và chạy workflow Release ở mốc. Không viết code sản phẩm. |
| **Merge turn** | lượt gộp | Lúc một pull request vào hàng chờ gộp (merge queue, từ 28/11/2026): thợ nâng `core/VERSION` nếu cần (`npm run bump`), ghi dòng trạng thái của mình, rồi bật tự động gộp; không rebase. Hàng chờ chạy Check trên `main` cộng các pull request đứng trước và chỉ gộp khi xanh. Hai pull request cùng nâng `core/VERSION` thì lần lượt (`CLAUDE.md`, mục Shipping). |
| **Guard** | guard | Workflow `guard` gắn nhãn "cần chủ kênh" cho pull request chạm luật, `core/channel-defaults.json`, `STRUCTURAL_CHECKS`, `.github/workflows/`, `.github/actions/`, `eslint.config.mjs` hay `core/workspace/restrictions.mjs`, đổi hay bỏ một mục của `CHECK_SINCE` (thêm mục mới thì không), hoặc xoá ca thử. Phiên không tự gộp pull request mang nhãn này; chủ kênh gộp. |
| **Work package** | gói | Một nhóm việc nhỏ trong `docs/roadmap.md` làm cùng lúc, mỗi gói có điều kiện xong. Bốn gói của vòng chất lượng ở các dòng dưới. |
| **Package: meaning** (Nghĩa) | gói Nghĩa | Kiểm tra chữ có nghĩa: phụ đề không cắt sau chữ phủ định hay hư từ, câu mở đầu ngắn, `spot` không quá 25%, mỗi nhãn một hình riêng. Làn P. |
| **Package: rhythm** (Nhịp) | gói Nhịp | `cue-gap`: mỗi cảnh không quá 3,5 giây không có gì mới; mỗi chương 1–3 cảnh. Làn P. |
| **Package: director** (Đạo diễn) | gói Đạo diễn | Đạo diễn thấy `work/metrics.json`, lỗi nhỏ loại `storyboard` đi kèm lượt làm lại, brief nhạc chỉ nhắc cái bộ tổng hợp có, `label-size-even`. Làn P. |
| **Package: on-screen text** (Chữ trên màn) | gói Chữ trên màn | Phần renderer vẽ chữ: chia phụ đề không cắt sau chữ phủ định, nhãn anh em cùng cỡ, gạch chân và vòng khoanh đúng chỗ. Làn R. |
| **Blind comparison** | so sánh mù | Chủ kênh xem hai đoạn khoảng 20 giây không ghi tên (một có `tableau`, một dùng mẫu cảnh thường) và chấm 1–5 theo năm câu; cổng thí điểm P1 (`docs/animation.md`). |
| **Project scene catalog** | danh mục cảnh của dự án | `projects/<id>/catalog.json`: cảnh riêng của một dự án, `loadCatalog` đọc thêm vào danh mục core và kênh, chỉ nhận tên chưa dùng; tên của bản đồ vẫn là của core (giai đoạn P0, `core/pipeline/catalog.mjs`). |
| **Pilot** | thí điểm | Thử một kỹ thuật mới trong một dự án trước khi đưa lên kênh hoặc core. |
| **Spike** | chạy thử | Việc nghiên cứu ngắn trong worktree tạm, không gộp, để trả lời một câu hỏi kỹ thuật. |
| **Kill rule** | luật dừng | Điều kiện để dừng một hướng đã thử, ghi trước khi thử. |
| **Metric** | chỉ số | Một số đo có định nghĩa, nguồn dữ liệu, mốc và mục tiêu, trong `docs/metrics.md`. |
| **Baseline** | mốc | Giá trị của chỉ số trước khi đổi, để so sau khi đổi. |
| **ADR** (architecture decision record) | quyết định kiến trúc | Một file trong `docs/adr/` ghi một quyết định: bối cảnh, phương án, lựa chọn, hệ quả. Không viết lại; đổi hướng thì viết ADR mới. |
