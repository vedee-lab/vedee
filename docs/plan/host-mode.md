# Kế hoạch: nền móng, chất lượng, rồi chạy trọn video trong một môi trường AI

> **Số hiệu luật trong tài liệu này là số cũ** (trước 29/11/2026, khi 16 luật gộp thành chín luật L-001…L-009). Bảng cũ → mới: [`docs/laws-v2.md`](../laws-v2.md). Giữ nguyên để đọc lịch sử.

Trạng thái: đã duyệt (28/11/2026, chủ kênh, cùng [roadmap.md](roadmap.md)). Giai đoạn N xong (27/11/2026, tag `v0.2.22`); thứ tự và
trạng thái các giai đoạn nằm ở [roadmap.md](roadmap.md).

Tài liệu này thay lộ trình giai đoạn 4–7 cũ của tài liệu vệ tinh (nay là [providers.md](providers.md)); phần đã xong
ở đó (`doctor`, `next`, `submit` ảnh raster, [provider-guide.md](../guide/provider-guide.md)) được dùng lại.

Từ 28/11/2026, [ADR 0008](../adr/0008-provider-registry-and-router.md) thay D1–D3, sửa D11 và H4, đưa H2–H3 lên trước G,
và chuẩn hoá thuật ngữ: "chủ nhà" ở tài liệu này là host-provider; "sổ năng lực" là provider registry; "bộ phân việc"
là router. Chi tiết H2–H3 nay nằm ở [providers.md](providers.md); mục 6.2–6.3 dưới đây giữ làm bối cảnh.

Thứ tự làm: **N** (nền móng) → **Q** (vòng chất lượng) → **H1–H5** (chế độ chủ nhà) → **C** (sửa nội dung các video
cũ, chạy song song từ sau Q). Mục 2 giải thích vì sao.

## 1. Mục tiêu

Một môi trường AI có shell và agent, gọi là **chủ nhà** (host), mở workspace và **làm ra trọn một video, từ brief
tới cổng duyệt video**, ngay trên máy đó. Không cần GitHub làm cầu nối, không cần người chuyển việc.

Các chủ nhà nhắm tới: Claude Code, Codex, Gemini CLI, Antigravity: môi trường có shell và agent, nên mọi điều viết
cho Claude Code dưới đây cũng áp cho chúng.

Chủ nhà dùng mọi mô hình nó có: Claude, Codex, Gemini, theo gói đăng ký (CLI đã đăng nhập) hoặc API key, cộng
công cụ vẽ ảnh của chính nó. Vedee **tự nhận ra** máy có những gì, mỗi thứ làm được gì, và **giao từng việc cho
thứ phù hợp**. Đổi chủ nhà thì quy trình y hệt: cùng lệnh, cùng phiếu, cùng kiểm tra.

Vedee vẫn giữ cứng: phiếu giao việc, schema, luật, kiểm tra máy, dấu vân tay và `project.lock.json`, hai cổng
duyệt của chủ kênh, người làm không tự duyệt, và mọi phần phải tất định (giọng đọc, căn chỉnh, dựng hình, bản đồ).

**Điều kiện đi kèm:** video tới cổng của chủ kênh phải là video đạo diễn đã nhận. Chủ kênh duyệt nội dung, không
làm người kiểm lỗi cuối cùng.

## 2. Hiện trạng (27/11/2026) và vì sao xếp thứ tự này

Số liệu từ 4 video của vedee-studio:

| Video | Lượt đạo diễn xem | Ghi chú còn mở (lỗi nhỏ) | Lỗi chặn còn mở | Lỗi trong renderer (`code`) |
|---|---|---|---|---|
| phở | 2 | 7 | 0 | 0 |
| hủ tiếu | 1 | 10 | 0 | 4 |
| cà phê trứng | 2 | 4 | 3 | 0 |
| bánh mì | 2 | 8 | 4 | 3 |

- Không video nào được đạo diễn nhận sạch; hai video tới cổng chủ kênh khi còn lỗi chặn.
- `vedee check 2026-11-banh-mi` báo "all checks passed" trong khi đạo diễn bắt được 4 lỗi chặn.
- Trong một ngày gặp 6 lỗi chỉ có trên Windows (gọi `claude.cmd`, đường dẫn venv, checkout CRLF, Python ghi CRLF,
  font của `drawtext`, symlink của Hugging Face); CI chỉ chạy Ubuntu nên không bắt được lỗi nào.
- Vedee có 121 commit trong 2 ngày; vedee-studio pin commit 3 lần trong ngày 27/11.

Các vấn đề của quy trình, theo mức ảnh hưởng:

| # | Vấn đề | Bằng chứng | Giải ở |
|---|---|---|---|
| P1 | Máy kiểm tra hình dạng dữ liệu, không kiểm tra cái người xem thấy | Kiểm tra L-003 chỉ bắt một hình dùng cho nhiều mục, không bắt nhãn không có hình (bánh mì c02-s1, c05-s2); L-010 bỏ qua số trong nhãn chữ; không kiểm tra chữ bị hình đè | Q1–Q3 |
| P2 | Lỗi trong renderer không có đường về | Đạo diễn gắn `[code]` cho đồ trang trí đè tiêu đề: 4 lỗi ở hủ tiếu, 3 ở bánh mì, cùng một kiểu; vòng sửa chỉ gửi về storyboard và art | Q4 |
| P3 | Cổng video không được bảo vệ | Vòng sửa dừng sau 2 lượt; `approve video` không chặn khi còn lỗi chặn; cà phê trứng lọt qua như vậy | Q5 |
| P4 | Kịch bản nói chắc hơn nguồn, lặp lại | Phở nói chắc claim c32 dù xếp "partly"; bánh mì mở đầu "Hơn 150 năm trước" trong khi thân bài chỉ nói "sách báo thường lấy mốc 1859"; biên tập viên nhận cả hai | Q6 |
| P5 | Chủ kênh làm trên Windows, vedee viết cho Linux | 6 lỗi Windows trong một ngày | N1–N3 |
| P6 | Phát hành và làm chung thư mục | Pin commit liên tục, README vẫn ghi "cài theo tag"; một session khác sửa renderer chưa commit ngay trong checkout mà session này dùng | N5, N6 |
| P7 | Kế hoạch thử một nơi vẽ ảnh ngoài không khớp thực tế | Bánh mì là video thử nộp ảnh ngoài nhưng không có hình raster nào (`image-requests.json` rỗng); nơi vẽ phải làm từ `main` trong khi video ở nhánh khác | D2, D12, ADR 0008 |

Vì vậy:

- **N trước tiên**: không có nền móng thì mọi thứ khác lỗi theo kiểu khó đoán, nhất là trên máy của chủ kênh.
- **Q trước chủ nhà**: thêm nhiều mô hình khi vòng chất lượng còn lỏng chỉ làm chất lượng dao động mạnh hơn, vì mỗi
  mô hình sai một kiểu, mà máy kiểm tra chưa bắt được các kiểu đó.
- **C sau Q**: các kiểm tra mới sẽ chỉ ra đúng chỗ cần sửa trong video cũ, thay vì sửa theo trí nhớ.

## 3. Nắn lại các quyết định cũ

| # | Quyết định cũ (ở đâu) | Vì sao không còn hợp | Đề xuất | Làm ở |
|---|---|---|---|---|
| D1 | Không tổng quát hoá `llm.mjs` cho nền tảng khác trước khi có số đo (tài liệu vệ tinh §1) | Chặn mục tiêu mới; không có provider thứ hai thì cũng không đo được | Thay bởi ADR 0008: provider registry và router | H2 |
| D2 | Một nền tảng vẽ ảnh ngoài, nộp qua PR GitHub (tài liệu vệ tinh, `CLAUDE.md` của vedee-studio) | Chưa nộp được ảnh nào; ảnh raster phụ thuộc một sản phẩm | Thay bởi ADR 0008: ảnh raster qua provider phổ biến (OpenAI, Google, Antigravity) bằng sync-call; async-submission chỉ còn cho nơi không gọi trực tiếp được | H3 |
| D3 | Mục ảnh đầu tiên trong `vedee.tools.json` thắng; mục nộp ngoài luôn coi là "có" | Antigravity ở vedee-studio không bao giờ được dùng; chờ 120 phút dù không ai vẽ | Thay bởi ADR 0008: router chọn theo capability đã xác minh; async-submission chỉ khi không còn nơi vẽ sync-call | H3 |
| D4 | Chỉ một file hướng dẫn agent: `CLAUDE.md` | Codex, Antigravity, Gemini đọc file khác (`AGENTS.md`, `GEMINI.md`…) | Một nguồn trong template sinh mọi file hướng dẫn; test kiểm chúng không lệch | H4 |
| D5 | Kiểm tra máy chỉ chạy lúc pha tạo file; `vedee check` không chạy lại `checkDirection`, `checkSvg`, `checkMusic` | Nhiều agent cùng sửa file thì file sửa tay hay nộp từ ngoài lọt qua | Mọi kiểm tra chạy lúc tạo, lúc nộp, và ở `vedee check` | N4 |
| D6 | `approve video` không đòi đạo diễn đã nhận | Cà phê trứng duyệt khi còn 3 lỗi chặn; bánh mì đang ở cổng với 4 lỗi chặn | Từ chối khi lần nghiệm thu cũ hơn bản render hoặc còn lỗi chặn; `--force` phải kèm lý do, ghi vào lock | Q5 |
| D7 | Dấu vân tay tính trên từng byte | Checkout CRLF trông như đã sửa; `stamp` trên Windows làm CI đỏ; `timeline.json` do Python ghi CRLF | Đổi xuống dòng về LF trước khi băm file chữ (file LF cho đúng giá trị cũ, không làm lại lock); mọi file Vedee ghi ra đều LF; giữ `.gitattributes` | N2 |
| D8 | Dự án khoá theo `major.minor`, không có lệnh nâng | Lên 0.3 thì mọi dự án cũ bị từ chối, chỉ còn cách sửa tay | `vedee migrate <project>`: chạy lại mọi kiểm tra rồi mới nâng `project.core` | N4 |
| D9 | Chỉ tag ở mốc; workspace tạm pin commit | Pin commit 3 lần trong một ngày; tài liệu ghi "cài theo tag" | Thêm trường hợp phải tag ngay: bản sửa mà thiếu nó thì một workspace không chạy được | N5 |
| D10 | CI chỉ chạy Ubuntu, không chạy `test:e2e` | 6 lỗi Windows lọt qua CI | Thêm job CI Windows; e2e chạy trong CI (với VieNeu cache, hoặc giọng giả cho e2e) | N1 |
| D11 | "Người làm không tự duyệt" chỉ tách theo vai và ngữ cảnh | Khi máy có từ hai mô hình, tách được cả mô hình | Bắt buộc (O8, ADR 0008): khi có từ hai provider đủ capability, người duyệt là provider khác người làm; chỉ một thì ghi `single-provider` | H3 |
| D12 | vedee-studio làm mọi video trên một nhánh dài (`claude/quirky-newton-fpfmq2`) | Bánh mì không có trên `main`; agent khác mở `main` không thấy nó | Mỗi video (hoặc mỗi thay đổi) một nhánh, merge vào `main` sau mỗi cổng | N6 |
| D13 | Nhiều session dùng chung một checkout | Một session sửa renderer chưa commit trong checkout mà session khác dùng để merge và pin | Mỗi session một worktree; ghi vào `CLAUDE.md` của cả hai repo | N6 |
| D14 | Vòng sửa của đạo diễn tối đa 2 lượt rồi chuyển cổng | Video tới cổng với lỗi chặn; lỗi `code` không ai sửa được trong vòng | Giữ giới hạn lượt, nhưng hết lượt mà còn lỗi chặn thì dự án dừng ở `failed` kèm danh sách lỗi, không tới cổng chủ kênh | Q5 |

## 4. Giai đoạn N: nền móng (xong 27/11/2026)

Gộp ở PR #15, phát hành trong tag `v0.2.22`; vedee-studio cài theo tag này.

| # | Việc | Xong khi |
|---|---|---|
| N1 | CI Windows (job `check` trên `windows-latest`); `test:e2e` trong CI. `test:render` trên Windows chuyển sang Q+4 ([roadmap.md](roadmap.md)) | CI xanh trên cả hai hệ điều hành |
| N2 | D7: băm theo LF; mọi file Vedee ghi ra đều LF (JS và Python); test có một checkout CRLF giả | Checkout CRLF không làm file nào trông như đã sửa |
| N3 | `doctor` kiểm thêm: mô hình VieNeu đã tải chưa, dung lượng đĩa, symlink của Hugging Face trên Windows, CLI đã đăng nhập chưa | `doctor` trên máy mới chỉ đúng việc còn thiếu |
| N4 | `fail()` trong nhánh song song thành lỗi của riêng nhánh đó (không `process.exit`); D5; D8 `vedee migrate` | Một nhánh lỗi không giết nhánh khác; `migrate` chạy qua 4 video của vedee-studio |
| N5 | D9 vào `CLAUDE.md` của vedee; tag `v0.2.22` gồm các bản sửa Windows đã merge (PR #13, #14) và N1–N4; vedee-studio về lại tag | vedee-studio cài theo tag, không pin commit |
| N6 | D12, D13 vào `CLAUDE.md` của hai repo và template workspace | Có quy định; session sau làm theo |

## 5. Giai đoạn Q: vòng chất lượng

Mục tiêu: lỗi mà đạo diễn bắt được bằng mắt thì máy bắt được trước, ở nơi có thể bắt tất định; phần còn lại đạo
diễn bắt, và video chỉ tới cổng khi đạo diễn đã nhận.

| # | Việc | Xong khi |
|---|---|---|
| Q1 | **Kiểm tra bố cục từ dữ liệu renderer.** Renderer xuất hộp bao (vị trí, kích thước) của chữ, hình và đồ trang trí ở khung đã dừng của mỗi cảnh; kiểm tra tất định: chữ không bị hình hay đồ trang trí đè, không chạm mép khung, tiêu đề không ngắt dòng ngoài ý | Bắt được c02-s2 (bánh mì), c01-s1 (cà phê trứng) và các lỗi `code` đồ trang trí đè chữ. Đo ở các điểm kiểm tra của [ADR 0006](../adr/0006-layout-checkpoints.md) |
| Q2 | **Sửa kiểm tra L-003:** mỗi nhãn hay mục được gọi tên phải có hình riêng hoặc trỏ vào phần riêng của một hình; thêm ca phải hỏng. Làm bằng kiểm tra `art-parts-named`: hình của cảnh `callouts` khai báo `parts`, mỗi nhãn phải là một phần | Bắt được c02-s1 và c05-s2 (bánh mì) |
| Q3 | **Mở rộng L-010** sang mọi chữ trên màn hình (nhãn, tiêu đề); **kiểm tra glyph**: chữ ngoài bộ glyph của font kênh (粿條) thì hỏng | Bắt được "2 xu – 5 xu" (phở) và 粿條 (hủ tiếu). "8/2024" (phở) khớp lời và claim; nó sai vì claim chỉ "partly", nên thuộc Q6 |
| Q4 | **Đường về cho lỗi `code`.** Lỗi đạo diễn gắn `code` ghi vào `work/core-issues.json` của dự án; `vedee doctor`/`status` liệt kê; mỗi lỗi lặp ở từ hai video thì thành một việc cần sửa ở vedee, kèm khung hình | Lỗi đồ trang trí đè chữ có một việc cụ thể ở vedee, và Q1 chặn nó |
| Q5 | **D6 và D14:** `approve video` từ chối khi còn lỗi chặn hoặc lần nghiệm thu cũ hơn bản render; hết lượt mà còn lỗi chặn thì dừng ở `failed` | Bánh mì hiện tại không duyệt được nếu không `--force` kèm lý do |
| Q6 | **Mức chắc chắn theo kết quả kiểm chứng.** Claim xếp "partly" hay yếu hơn không được trích ở hook, tiêu đề hay nhãn; câu trích nó phải có từ rào đón (danh sách trong core, có ca thử) | Bắt được hook "Hơn 150 năm trước" (bánh mì) và c06 (phở) |
| Q7 | **Ca thử cho mọi luật:** L-003 có ca thử; L-002 và L-004 có ca phải hỏng; test khẳng định mỗi tên trong trường `check` của một luật có thật trong code | `npm test` hỏng khi một luật trỏ tới kiểm tra không tồn tại |
| Q8 | Các lỗi đã biết: ghi chú của đạo diễn cho ảnh raster không vào prompt vẽ lại và hình bị vẽ thêm bản vector thừa; `checkSvg` chặn SMIL và `style="transform:…"`; ảnh raster lỗi khi render thì báo lỗi thay vì ô trống; pha `art` dọn mục cũ khỏi lock; âm thanh sát méo (đỉnh 0,1 dBFS ở bánh mì) | Từng mục có ca thử |

**Bài kiểm tra của giai đoạn Q:** chạy lại bánh mì từ storyboard. Đạt khi:

1. `vedee check` (trước khi render) bắt được cả 4 lỗi chặn mà đạo diễn đã thấy ở lần chạy 27/11;
2. sau khi sửa, đạo diễn nhận video trong tối đa 2 lượt xem;
3. không còn lỗi `code` nào mở.

Mỗi việc Q1–Q8 thêm hoặc đổi một kiểm tra thì theo quy định hiện có: ghi tên kiểm tra vào trường `check` của
luật, thêm ca phải qua và phải hỏng vào `checks.test.mjs`, tag ngay, rồi `vedee check` mọi dự án.

## 6. Giai đoạn H: chế độ chủ nhà

### 6.1. Đơn vị việc là một lần hỏi (`ask`), không phải một pha

Mọi pha sáng tạo đã đi qua một hàm duy nhất, `ask()` trong `core/pipeline/llm.mjs`. Có 15 loại lần hỏi:
`brief`, `angle`, `angle.notes`, `research.notes`, `research`, `verify.notes`, `verification`, `script`,
`review-script`, `direction`, `storyboard`, `art`, `review-art`, `sound`, `review-video`. Mỗi pha còn có vòng
"hỏi → kiểm tra máy → hỏi lại kèm lỗi" ngay trong code.

Vì vậy chủ nhà **không viết lại pha nào**. Nó chỉ trả lời từng lần hỏi; logic pha, kiểm tra, vòng sửa lỗi và lock
vẫn là của Vedee. Kế hoạch cũ ("`submit` cho từng pha chữ", giai đoạn 5 của tài liệu vệ tinh) phải chép kiểm tra và
vòng sửa của mỗi pha sang một đường thứ hai, và sẽ dần lệch khỏi đường chính.

Mỗi lần hỏi khai báo nó cần gì:

| Nhu cầu | Ý nghĩa | Ví dụ |
|---|---|---|
| `schema` | trả JSON theo schema | `script`, `storyboard`, `direction` |
| `search` | tìm và mở trang web, trả về URL đã mở | `research.notes` (tối đa 15 lần tìm), `verify.notes` |
| `vision` | nhìn ảnh | `review-art`, `review-video` |
| `effort` | mức suy luận | `low` … `high` |
| `role` | người làm hay người nghiệm thu | `review-*`, `verify.notes` là nghiệm thu |
| `item` | hạng mục được làm hay được duyệt | để tách provider người làm và người duyệt (D11) |

### 6.2. Sổ năng lực (provider registry)

Một **provider** là một cách gọi một mô hình, khai báo nó làm được gì:

| Provider | Cách gọi | Ghi chú |
|---|---|---|
| `claude-cli`, `claude-api` | `claude -p`, Anthropic SDK | đang dùng; chuyển sang giao diện mới, giữ nguyên hành vi |
| `codex-cli` | `codex exec` | máy của chủ kênh đã cài |
| `gemini-cli` | `gemini -p` | |
| `openai-api`, `gemini-api` | SDK của từng hãng | cần API key trong biến môi trường |
| `host` | chủ nhà tự trả lời (6.3) | luôn có khi một agent đang lái |

Năng lực của từng provider (`schema`, `search`, `vision`) **không ghi từ trí nhớ**: H2 xác minh từng ô bằng một
lần gọi thử thật (`vedee providers test <name>`) rồi mới ghi vào sổ; ô nào chưa thử thì coi là không có.

`vedee doctor` dò từng provider (có lệnh không, đã đăng nhập chưa, có key không) và in bảng năng lực của máy này.
Ảnh raster theo cùng cơ chế: provider ảnh là công cụ dòng lệnh hoặc `host` (công cụ ảnh của chính chủ nhà, nộp
bằng `vedee submit` như hiện nay).

### 6.3. Bộ phân việc (router) và provider `host`

Với mỗi lần hỏi, bộ phân việc:

1. loại provider thiếu nhu cầu bắt buộc;
2. áp D11: lần hỏi nghiệm thu thì ưu tiên provider khác provider đã làm `item` đó;
3. xếp theo thứ tự trong `vedee.tools.json` (mục mới `providers`), không có thì theo mặc định của core (từ số đo
   H5);
4. ghi vào `work/asks.json`: lần hỏi nào, provider, model, thời gian, token, có phải hỏi lại không.

**Provider `host`** cho chủ nhà tự làm bằng mô hình nó chọn, kể cả mô hình chỉ có trong IDE:

1. `ask()` chọn `host` → ghi phiếu `work/asks/<id>.json` (system, user, schema, nhu cầu, ảnh cần xem), rồi nhánh
   đó dừng ở trạng thái `waiting`; nhánh khác vẫn chạy. `vedee run` kết thúc bình thường.
2. `vedee next <project> --json` liệt kê mọi phiếu đang chờ, kể cả ở các nhánh song song, để chủ nhà chia cho
   agent con làm cùng lúc.
3. Chủ nhà trả lời, rồi `vedee answer <project> <id> <file> --provider <p> --model <m>`. Vedee kiểm schema và mọi
   kiểm tra máy áp được ngay lúc nộp; sai thì không ghi gì và in lỗi cụ thể.
4. `vedee run` lần nữa: pha chạy lại từ đầu, lần hỏi đã có câu trả lời được lấy lại ngay (khoá theo dấu vân tay
   của system + user + schema + ảnh), lần hỏi kế tiếp lại thành phiếu. Cơ chế phát lại này đã có dạng thô
   (`VEDEE_LLM_FIXTURES` trong test).

Nhờ phát lại, kiểm tra và vòng sửa lỗi của pha chạy y như đường đẩy, không có nhánh code thứ hai.

Vòng làm việc của chủ nhà:

```
vedee doctor --json                 # máy này có gì
lặp:
  vedee run <project>               # Vedee tự gọi provider nó gọi được; dừng ở phiếu host, cổng duyệt, hoặc xong
  vedee next <project> --json       # việc đang chờ: phiếu lần hỏi, ảnh raster, hay cổng của chủ kênh
  trả lời từng phiếu (có thể song song) → vedee answer / vedee submit
  ở cổng: vedee show <project> <gate> --json, trình bày cho chủ kênh; chỉ approve khi chủ kênh nói rõ
```

### 6.4. Những phần chế độ chủ nhà còn thiếu

1. **Khoá dự án khi đang chạy.** Chủ nhà, agent con và `plan tick` có thể chạy `vedee` trên cùng dự án một lúc.
   Thêm khoá `work/.running` (pid, máy, lệnh); lệnh thứ hai thì chờ hoặc từ chối; khoá của tiến trình đã chết thì
   tự gỡ.
2. **Ngân sách.** Trần token hoặc chi phí cho mỗi video (`channel.json` hoặc `project.json`); vượt thì dừng ở
   `waiting` kèm lý do.
3. **Nguồn gốc khai báo.** Provider và model do chủ nhà tự khai trong `answer` thì Vedee không kiểm chứng được: ghi
   là "tự khai" trong `asks.json`, tách với provider do Vedee tự gọi.
4. **Nội dung web là dữ liệu, không phải lệnh.** Prompt của research và verify nói rõ điều này; hướng dẫn chủ nhà
   nhắc lại. URL trong research được kiểm là mở được trước khi nhận.
5. **Chạy không người trông.** `plan tick` không có chủ nhà lái thì bộ phân việc bỏ qua `host` và dùng provider tự
   gọi được; không có provider nào thì dừng ở `waiting`, không treo.
6. **Cổng duyệt cho chủ nhà trình bày.** `vedee show <project> angle|script|review --json` cho dữ liệu có cấu
   trúc, để mọi chủ nhà trình bày cổng giống nhau.
7. **Chủ nhà giả trong CI.** Một script trả lời phiếu từ `core/pipeline/test-fixtures`, để `test:e2e` chạy trọn
   đường `host` trên Ubuntu và Windows.
8. **Tiếp tục sau khi đứt phiên.** Mọi trạng thái nằm trên đĩa; `vedee next` là điểm tiếp tục duy nhất. Hướng dẫn
   chủ nhà dặn: phiên mới thì bắt đầu bằng `doctor` rồi `next`, không đoán từ trí nhớ.

### 6.5. Các giai đoạn H

| # | Giai đoạn | Xong khi | Phát hành |
|---|---|---|---|
| H1 | Provider `host`: phiếu, `vedee answer`, phát lại, khoá dự án, `show --json`, chủ nhà giả trong CI | một video chạy trọn với mọi lần hỏi qua `host` (CI và máy thật) | tag |
| H2 | Sổ năng lực: `codex-cli`, `gemini-cli`, API; `providers test` (D1) | `doctor` in đúng năng lực đã xác minh trên máy thật | tag |
| H3 | Bộ phân việc, D3, D11, `asks.json`, ngân sách | mỗi lần hỏi đi đúng provider; người duyệt khác người làm khi có thể | tag |
| H4 | Hướng dẫn chủ nhà: một nguồn sinh `CLAUDE.md`, `AGENTS.md`, `GEMINI.md` (D4); hướng dẫn agent ở [provider-guide.md](../guide/provider-guide.md) | chạy trọn một video thật lần lượt trên Claude Code, Codex, Antigravity | tag ở mốc |
| H5 | (Đã bỏ, chủ kênh 28/11/2026) Đo và chọn mặc định | bảng pha × provider: số lần đạo diễn trả lại, số lần hỏi lại, thời gian, chi phí | không tag |

- H1 là mốc chính của chế độ chủ nhà: xong H1 thì mọi chủ nhà có shell chạy được trọn video bằng
  chính mô hình của nó, chưa cần H2–H3.
- H2 chuyển `claude-cli`/`claude-api` ra `core/pipeline/providers/` với giao diện chung
  `{ name, detect(), capabilities, ask(request) }`, gọi CLI qua `commandLine()` để chạy được trên Windows. CI dùng
  CLI giả, không gọi mô hình thật.
- H3 không đưa provider vào dấu vân tay (như ảnh raster): đổi provider không làm video đã khoá phải làm lại.
- H4 cần một video có hình raster để thử công cụ ảnh của chủ nhà (bài học P7): chọn chủ đề hoặc hướng hình để
  storyboard có ít nhất vài hình raster.

## 7. Giai đoạn C: nội dung các video cũ (sau Q)

Chạy `vedee check` (với các kiểm tra của Q) trên mọi dự án, rồi chủ kênh quyết từng video: sửa và render lại, hay
giữ như đã duyệt.

| Video | Việc đã biết |
|---|---|
| bánh mì | 4 lỗi chặn và 8 lỗi nhỏ (27/11); hook "Hơn 150 năm trước"; âm thanh sát méo. Là bài kiểm tra của Q |
| cà phê trứng | duyệt khi còn 3 lỗi chặn, chưa có vòng xem bản render cuối; nhãn "từng ở khách sạn" → "từng làm ở khách sạn"; claim c4 chỉ dựa vào một blog; `5-direction.json` thiếu `voice` |
| phở | claim c32 ("8/2024", "cùng lúc") nói chắc hơn kết quả kiểm chứng; nhãn "2 xu – 5 xu" lệch lời "vài xu"; `5-direction.json` thiếu `voice` và các trường schema mới đòi |
| hủ tiếu | 粿條 phụ thuộc font của máy; 13 mục art cũ trong lock; 4 lỗi `code` |

## 8. Rủi ro và câu hỏi còn lại

- **Q1 là việc lớn nhất:** renderer phải xuất hộp bao một cách tất định. Nếu khó, làm trước cho các loại cảnh hay
  lỗi (tiêu đề, nhãn, đồ trang trí), mở rộng dần.
- **Q6 có thể chặn nhầm** câu rào đón tốt mà không dùng từ trong danh sách: cho đạo diễn và biên tập viên một lối
  ghi chú lý do, ghi vào lock.
- **Chất lượng không đều giữa các mô hình** (H): kiểm tra máy của Q và nghiệm thu của đạo diễn chặn đầu ra hỏng;
  kịch bản và storyboard giữ Claude làm mặc định tới khi số đo nói khác.
- **Tìm web khác nhau giữa các provider:** provider không tìm web được thì không được chọn cho research và verify.
- **Chủ kênh đã quyết (28/11/2026, O8):**
  1. Trước khi có số đo, chọn mặc định theo chất lượng, không theo chi phí.
  2. Máy có từ hai provider thì người duyệt bắt buộc là mô hình khác người làm (D11).
  3. D14 giữ: hết lượt sửa mà còn lỗi chặn thì dự án dừng ở `failed`, không tới cổng chủ kênh (đã làm ở Q5).

## 9. Tài liệu cần sửa khi làm H

- `blueprint.md`: mục "Provider và router" (có từ ADR 0008).
- `glossary.md`: mục "Provider và router" (có từ ADR 0008); phiếu lần hỏi khi H1 xong.
- `core/workspace/template/CLAUDE.md` và `CLAUDE.md` của vedee-studio: vòng làm việc của host-provider; bỏ quy trình
  nộp ảnh riêng của Muse (ADR 0008).
