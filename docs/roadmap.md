# Lộ trình

Trạng thái: đề xuất, chờ chủ kênh duyệt (27/11/2026). Giai đoạn N xong (27/11/2026, tag `v0.2.22`).

Đây là **nơi duy nhất ghi thứ tự làm việc** của Vedee. Chi tiết từng việc của N, Q, H, C nằm ở
[host-mode.md](host-mode.md); chi tiết phần hình động (P, G) nằm ở [animation.md](animation.md); mục tiêu và chỉ số
nằm ở [vision.md](vision.md) và [metrics.md](metrics.md). Khi một giai đoạn bắt đầu hoặc xong, cập nhật bảng trạng
thái dưới đây trong cùng pull request.

## Quy tắc vận hành

- **Tối đa hai luồng code và một luồng nội dung cùng lúc.** Luồng nội dung là làm và đăng video ở vedee-studio;
  từ 28/11/2026 luồng này tạm dừng (0b hoãn).
- **Mỗi luồng một worktree, một nhánh, nhiều pull request nhỏ** (`CLAUDE.md`, mục Shipping). Không làm trong checkout
  của phiên khác.
- **Gộp lần lượt.** Hai pull request cùng nâng `core/VERSION` thì gộp cái trước, cái sau rebase và lấy số kế tiếp.
- **Gắn tag ở mốc**, gom các lần đổi `picture` để mỗi video cũ chỉ phải `vedee lock` một lần mỗi mốc.
- **Cổng giai đoạn** là điều kiện để bắt đầu giai đoạn sau, khác với ba cổng duyệt video của chủ kênh.

## Sơ đồ

```mermaid
flowchart LR
  Z0["0 · Dọn nhà"] --> N["N · Nền móng"]
  N --> Q["Q · Vòng chất lượng"]
  Q --> GQ{"Cổng Q"}
  GQ --> P1["P1 · Thí điểm tableau"]
  P1 --> GP1{"Cổng P1"}
  GP1 --> P2["P2 · Thí điểm thứ hai"]
  P2 --> GP2{"Cổng P2"}
  GQ --> H1["H1 · Chủ nhà"]
  H1 --> H25["H2–H5 · Nhiều mô hình"]
  GP2 --> G["G · tableau vào core"]
  H1 --> G
  GQ --> C["C · Sửa video cũ"]
  Z0b["0b · Đăng và đo"] -. "số liệu người xem" .-> GP1
  S["S1–S3 · Chạy thử"] -. "kết quả" .-> P1
```

0b hoãn (chủ kênh, 28/11/2026): xây Vedee trước, chưa đăng video. S1–S3 là nghiên cứu trong worktree tạm, không gộp, chạy được bất cứ lúc nào.

## Các giai đoạn

| Mã | Giai đoạn | Mục tiêu | Cần trước | Cổng: xong khi | Cỡ | Trạng thái |
|---|---|---|---|---|---|---|
| 0 | Dọn nhà | 4 | — | Checkout dùng chung `D:\vedee-lab\vedee` về `main` sạch; nhánh số lăn và bóng ma, nhánh demo được cất | S | Xong (28/11/2026): PR #16 gộp, core 0.2.24 |
| 0b | Đăng và đo | 1, 5, 6 | — | Video đầu tiên đã đăng và có số liệu người xem sau 7 ngày trong `plan/published.json`; mỗi video mới ghi thời gian và chi phí | S | Hoãn (28/11/2026): chủ kênh ưu tiên xây Vedee trước; bánh mì hoãn |
| N | Nền móng (N1–N6) | 4 | — | CI xanh trên Ubuntu và Windows; vedee-studio cài theo tag `v0.2.22` | M | Xong (27/11/2026): PR #15, tag `v0.2.22`. `test:render` trên Windows chuyển sang Q+4 |
| Q | Vòng chất lượng (Q1–Q8, Q+1–Q+4) | 2, 3 | N | Bánh mì chạy lại qua các kiểm tra của Q, đạo diễn nhận, 0 lỗi chặn; đã có mốc chỉ số của 4 video cũ | L | Đang làm (28/11/2026): mọi hạng mục Q1–Q8, Q+1–Q+4 xong (PR #19–#39); còn bài kiểm tra cuối (chạy lại bánh mì, cần VieNeu trên máy chủ kênh) |
| P1 | Thí điểm `tableau` trong một dự án | 5 | Cổng Q | Các điều kiện ở [animation.md](animation.md#cổng-thí-điểm) | M | Chờ Q |
| P2 | Thí điểm thứ hai, `tableau` ở catalog kênh | 5 | Cổng P1 | Agent tự viết `tableau` đạt kiểm tra từ 80% số lần; luật dừng không kích hoạt | M | Chờ P1 |
| H1 | Chủ nhà: phiếu, `vedee answer`, khoá dự án | 6 | Cổng Q | Một video chạy trọn qua provider `host` (CI và máy thật) | L | Chờ Q |
| H2–H5 | Sổ năng lực, bộ phân việc, hướng dẫn, đo | 6 | H1 | Theo [host-mode.md](host-mode.md) mục 6.5 | L | Chờ H1 |
| G | Đưa `tableau` vào core (G1–G6) | 5 | Cổng P2, H1 | Các bước G1–G5 gộp, một tag mốc, 4 video cũ `vedee lock` không phát sinh lỗi mới | L | Chờ P2 |
| C | Sửa nội dung video cũ | 2, 3 | Q | Chủ kênh quyết từng video: sửa và render lại, hay giữ | M | Chờ Q |

Cỡ là ước lượng tương đối (S nhỏ, M vừa, L lớn), chưa phải lịch.

### 0 · Dọn nhà

Xong ngày 28/11/2026: PR #16 gộp ở core 0.2.24, trước Q1a. Bước 1 và 2 xong cùng ngày: nhánh `feat/odometer-ghost` và `spike/actors-demo` đã đẩy lên GitHub,
`D:edee-labedee` về `main` sạch. Bước 3: pull request #16, chưa gộp.

1. Trong một worktree riêng, commit phần số lăn và bóng ma (`core/renderer/scenes/data.tsx`, `catalog.json`,
   `phases.mjs`, test) vào nhánh `feat/odometer-ghost`. Commit `core/tests/demo-actors.tsx` vào nhánh
   `spike/actors-demo`; nhánh này không gộp.
2. Đưa `D:\vedee-lab\vedee` về `main` sạch; gỡ hai dòng đã thêm vào `.git/info/exclude`.
3. Rebase `feat/odometer-ghost` lên `main`, nâng lên phiên bản kế tiếp, `vedee stamp`, mở pull request.
   Gộp cùng đợt với thay đổi renderer của Q1, để workspace chỉ `vedee lock` một lần.

### 0b · Đăng và đo (hoãn)

Hoãn ngày 28/11/2026: chủ kênh ưu tiên xây Vedee trước; video bánh mì hoãn, không đăng. Mở lại khi chủ kênh quyết.
Trong lúc hoãn, mốc thời gian render lấy ở S3 và Q+3, không chờ 0b. Các bước dưới đây giữ để làm khi mở lại.

1. Chủ kênh quyết video bánh mì (hẹn đăng 1/12, còn 4 lỗi chặn, đồng thời là ca thử của Q): hoãn, sửa tay, hay đăng.
2. Đăng các video chủ kênh đã duyệt; ghi vào `plan/published.json` theo mẫu ở [metrics.md](metrics.md#mẫu-ghi-video-đã-đăng).
3. Sau 7 ngày: ghi tỉ lệ xem hết và giữ chân. Đây là mốc so sánh cho cổng P1.
4. Từ video kế tiếp: ghi thời gian từng pha, thời gian render, và chi phí nếu có.

### Q · thêm vào kế hoạch Q của host-mode.md

Bốn việc nhỏ, rút từ phản biện chéo ngày 27/11/2026, phục vụ cả Q lẫn P1:

| # | Việc | Xong khi |
|---|---|---|
| Q+1 | Hộp bao của Q1 nhận **nhiều điểm kiểm tra mỗi cảnh** (khung đã dừng và từng bước), không chỉ một khung. Chốt trước khi làm Q1 | Thiết kế Q1 có danh sách điểm kiểm tra theo cảnh. Đề xuất: [ADR 0006](adr/0006-layout-checkpoints.md) |
| Q+2 | `frames()` (`core/cli/vedee.mjs`): ảnh đủ to để đọc; thêm dải khung theo mốc lời, cắt từ MP4 cuối | Đạo diễn thấy được mọi lần đổi hình của một cảnh |
| Q+3 | Chỉ số chỉ báo cáo, không chặn: khoảng dài nhất không có sự kiện hình, tỉ lệ loại cảnh, số sự kiện biến đổi | Có mốc của 4 video cũ trong [metrics.md](metrics.md). Xong (28/11/2026): `vedee metrics` |
| Q+2 | `frames()` (`core/cli/vedee.mjs`): ảnh đủ to để đọc; thêm dải khung theo mốc lời, cắt từ MP4 cuối | Đạo diễn thấy được mọi lần đổi hình của một cảnh. Xong (28/11/2026): dải theo điểm kiểm tra của Q1 |
| Q+3 | Chỉ số chỉ báo cáo, không chặn: khoảng dài nhất không có sự kiện hình, tỉ lệ loại cảnh, số sự kiện biến đổi | Có mốc của 4 video cũ trong [metrics.md](metrics.md) |
| Q+4 | ~~`test:render` chạy trên `windows-latest`;~~ thêm ca dựng cả `VedeeVideo` để kiểm chuyển cảnh, máy quay, đoạn hai cảnh chồng nhau | CI xanh với các ca mới. Xong (28/11/2026): ca `FullVideo`, so ở cỡ thật. Windows bỏ khỏi `test:render` theo O17: Chrome trên Windows vẽ cùng một khung khác nhau giữa hai lần dựng |

### S1–S3 · chạy thử cho P1

Mỗi việc khoảng một ngày, trong worktree tạm, kết quả ghi vào [animation.md](animation.md#chạy-thử):

- **S1.** Dựng 40–60 vật có độ mờ, đếm lớp vẽ bằng `compositedAt` của `core/tests/render-determinism.mjs`; so cách đổi màu
  bằng sửa markup với cách dùng filter.
- **S2.** Đưa `props` của `tableau` vào storyboard một dự án mà không phá file khoá.
- **S3.** Đo thời gian render một cảnh `tableau` 600 khung ở 4 luồng.

### Việc lẻ từ review 27/11/2026

Ba mục của bản review ngày 27/11/2026 chưa nằm trong giai đoạn nào. Các mục khác của bản review đã sửa ở N, hoặc đã
có chỗ trong Q7, Q8, C và G1.

| # | Việc | Làm ở | Xong khi |
|---|---|---|---|
| R1 | Biểu tượng `vietnam` của core (`core/renderer/vietnam/`): nhãn "Hoàng Sa" đè lên đường bờ biển (review ghi, chưa kiểm lại) | Đầu Q, vì liên quan L-001 | Nhãn không chạm đường bờ; có ca thử. Xong (28/11/2026, core 0.2.23): nhãn Hoàng Sa đặt trên chùm đảo, `core/tests/vietnam-labels.test.mjs` |
| R2 | `entry()` (`core/cli/vedee.mjs`) chèn mã dự án, kênh và tên file vào import TSX mà không escape; `project.channel` không bị giới hạn trong `channels/` | Q | Mã dự án hay tên kênh lạ bị từ chối; có ca phải hỏng. Xong (28/11/2026): `entryNameProblems` (`core/pipeline/paths.mjs`), `core/tests/names.test.mjs` |
| R3 | `validateFile` tạo Ajv và biên dịch schema mỗi lần gọi | Để sau | Khi đo thấy chậm |

## Để sau, và khi nào làm

| Hạng mục | Làm khi |
|---|---|
| Git LFS | Kho vedee-studio vượt khoảng 500 MB, hoặc có file vượt 50 MB. Khi đó chỉ áp cho file mới; `doctor` từ chối băm file trỏ của LFS |
| Máy chủ render | Tổng thời gian render vượt khoảng 2 giờ mỗi tuần, hoặc máy chủ kênh không mở liên tục được. Trước đó phải chứng minh Linux và Windows render ra giống nhau |
| Container chạy `plan tick` theo lịch | Sau H1 (khoá dự án) và H3 (ngân sách). Trước đó dùng Task Scheduler của Windows |
| Kho vật dùng chung cấp kênh | Cùng một vật được vẽ ở từ 3 dự án trở lên |
| Biểu đồ mẫu (`pile-ghost`, `object-bars`, `share-recolor`) | Có kịch bản đã duyệt với từ 2 số không phải năm, cần đúng kiểu đó |
| `ring`, `stairs`, `equation`, `split`, `count-badge`, `role-change`, `color-bridge` | Hai video cần tới |
| G6 `carry` (mang vật qua ranh giới cảnh) | Thí điểm cần mang vật qua ranh giới mà một cảnh dài không làm được |
| Tách `vedee.mjs`, `phases.mjs` thành module | Ở H2, khi không còn luồng nào khác đang sửa hai file này |

Những việc quyết định không làm được ghi ở [vision.md](vision.md#không-làm).

## Câu hỏi chờ chủ kênh

| # | Câu hỏi | Chặn |
|---|---|---|
| O1 | ~~Video bánh mì: hoãn, sửa tay, hay đăng như hiện tại?~~ Hoãn (chủ kênh, 28/11/2026) | 0b |
| O2 | ~~Ai làm Q?~~ Chủ kênh bảo bắt đầu Q ở phiên đang làm, lần lượt từng việc, trong worktree `vedee-quality` (28/11/2026) | Q |
| O3 | ~~Số liệu người xem: nhập tay, hay lấy qua API của nền tảng?~~ Chưa cần (chủ kênh, 28/11/2026): xây Vedee trước | 0b |
| O4 | Có bao giờ mang vật qua ranh giới chương không (G6)? | G6 |
| O5 | Bảng màu có thêm vai "kỳ trước" và "tiền" không? Đó là thay đổi `channel-defaults` | P1 |
| O6 | Tách phần catalog cho prompt ra khỏi `core/renderer/` để sửa catalog không làm cũ video? | G |
| O7 | ~~Kiểm tra thêm sau khi video đã làm: chặn hay chỉ cảnh báo?~~ Chỉ cảnh báo trên dự án tạo trước kiểm tra đó (`CHECK_SINCE`); dự án mới bị chặn (chủ kênh, 28/11/2026) | Q, G |
| O9 | ~~Thiết kế điểm kiểm tra của Q1?~~ Duyệt [ADR 0006](adr/0006-layout-checkpoints.md); Q1 làm trong 3 PR: Q1a (`tween`, bộ ghi khoảng, kèm PR #16), Q1b (`vedee layout`), Q1c (kiểm tra) (chủ kênh, 28/11/2026) | Q |
| O10 | ~~Kiểm tra bố cục của Q1 thuộc luật nào?~~ Luật nền mới L-015, kiểm tra `layout` (chủ kênh, 28/11/2026) | Q |
| O11 | ~~Tag khi nào?~~ Một lần, ngay sau Q1a: gồm R1, Q2, Q3, Q5, Q6, Q7, PR #16, Q1a; vedee-studio chỉ `vedee lock` một lần (chủ kênh, 28/11/2026) | Q |
| O12 | ~~Ai nâng vedee-studio lên tag mới?~~ Phiên làm Q, qua một PR trên vedee-studio (lock 4 video, `vedee check`, `vedee lint`) (chủ kênh, 28/11/2026) | Q |
| O13 | ~~Nới luật rào đón của Q6?~~ Giữ chặt; chỉ nới khi chặn nhầm một kịch bản thật từ 2 lần (chủ kênh, 28/11/2026) | Q |
| O14 | ~~Sau Q1 làm gì, khi nào hỏi chủ kênh?~~ Q4 → Q8 → R2 → Q+2 → Q+3 → Q+4 rồi bài kiểm tra của Q; tự gộp khi CI xanh; chỉ hỏi khi cần luật mới ngoài L-015, khi một kiểm tra chặn video đang làm, hoặc khi studio phải lock thêm; C để sau Q (chủ kênh, 28/11/2026) | Q |
| O15 | ~~Phiên cloud không đẩy được tag và không xoá được nhánh: làm sao?~~ Workflow `Release` tag theo lệnh (kiểm commit trên `main`, CI xanh, phiên bản khớp); vedee-studio bật tự xoá nhánh khi PR gộp (chủ kênh, 28/11/2026) | Q |
| O16 | ~~Q4b: nền của chương chạm chữ, sửa thế nào?~~ Phương án A: renderer làm quầng giấy sau tiêu đề che nền ở chỗ chữ, kiểm tra nền chỉ là chốt chặn; studio lock thêm một lần ở tag sau (chủ kênh, 28/11/2026) | Q |
| O17 | ~~Chrome trên Windows dựng không ổn định: làm gì?~~ Tách vai: video phát hành chỉ dựng trên Linux (Ubuntu, hoặc WSL2 trên cùng máy Windows); Windows là máy phụ để viết, xem thử, `vedee check`, `vedee lint`. CI giữ `check` trên Windows, bỏ `test:render` trên Windows (chủ kênh, 28/11/2026) | Q |
| O8 | Ba câu hỏi ở [host-mode.md](host-mode.md) mục 8: chất lượng hay chi phí, người duyệt khác mô hình, D14 | H |

## Lịch sử

| Ngày | Thay đổi |
|---|---|
| 28/11/2026 | O17: video phát hành chỉ dựng trên Linux; Windows là máy phụ. Ba lần chạy CI cho thấy Chrome trên Windows vẽ cùng một khung khác nhau giữa hai lần dựng (cả với OpenGL phần mềm `swangle`), nên `test:render` chỉ chạy trên Ubuntu. Q+4 xong |
| 28/11/2026 | Q+4: ~~`test:render` chạy cả trên Windows;~~ ca `FullVideo` dựng cả `VedeeVideo` (hai chương, chuyển cảnh, máy quay tiến lại gần); khung được so ở cỡ thật (tỉ lệ 1): ở nửa cỡ, Chrome thu nhỏ ảnh hạt và bóng đổ khác nhau giữa khung đầu và các khung sau của một trang, làm bài test hỏng mà video thật không sai |
| 28/11/2026 | Q8 xong: ảnh raster không tải được thì dừng render và nêu tên hình thay vì để ô trống (`cancelRender`, ca `BrokenRaster` trong `test:render`); tiếng của video cuối có đỉnh trên −1 dBFS thì qua bộ giới hạn trước khi ghi lock (`limiterArgs`; e2e khẳng định đỉnh dưới trần). Core 0.2.29 |
| 28/11/2026 | Q4b (O16, phương án A): quầng màu giấy quanh mọi chữ lớn (`textHalo`, viền giấy 0,3em và quầng mờ tới 0,7em), kiểm tra cấu trúc `text-halo` thêm vào L-015; nền của chương dừng trước chữ ở bánh mì hook-s1, c01-s2, c04-s1. Core 0.2.28; vedee-studio lock lại ở tag sau. Q4 xong |
| 28/11/2026 | Chủ kênh duyệt O15 (workflow `Release` cho phiên cloud; vedee-studio tự xoá nhánh) và O16 (Q4b theo phương án A). Thêm `.github/workflows/release.yml` |
| 28/11/2026 | Q+3: `vedee metrics <project>` tính từ các khoảng mà bộ đo bố cục ghi: khoảng dài nhất không có sự kiện hình, sự kiện mỗi phút, số chuyển động, tỉ lệ loại cảnh. Mốc của 4 video cũ đã vào [metrics.md](metrics.md) |
| 28/11/2026 | Q+2: khung cho đạo diễn rộng 720 px (2×2 mỗi tờ); mỗi cảnh có từ ba điểm kiểm tra của Q1 trở lên có thêm một dải khung theo từng bước, cắt từ MP4; lời dặn của đạo diễn nói cách đọc dải; lệnh mới `vedee frames <project>` |
| 28/11/2026 | R2: mã dự án, mã kênh và tên file hình phải là kebab-case trước khi vào đường dẫn hay file entry; mọi import trong entry được đặt trong chuỗi JSON |
| 28/11/2026 | Q8, phần không đổi renderer: `checkSvg` chặn SMIL và `style="transform:…"`; ảnh raster bị trả lại được vẽ lại với ghi chú của đạo diễn và không còn sinh thêm bản vector; pha `art` bỏ khỏi lock dấu vân tay của hình không còn dùng. Còn lại của Q8 (ảnh raster lỗi khi render, đỉnh âm thanh) đổi hình hoặc tiếng, chờ cùng đợt với Q4b |
| 28/11/2026 | Q4: lỗi `code` của đạo diễn có loại (`codeKind`), ghi vào `work/core-issues.json` kèm khung hình; `vedee issues` gom qua mọi video, `vedee status` hiện số lỗi. Trên vedee-studio, việc cần sửa ở Vedee: nền trang trí của chương chạm chữ (7 chỗ ở bánh mì và hủ tiếu). Còn lại để xong Q4: Q1 đo cả nền (Q4b) để chặn lỗi này |
| 28/11/2026 | Q1b, Q1c: `vedee layout` đo mọi cảnh ở các điểm kiểm tra và ghi `work/layout.json`; luật nền L-015, kiểm tra `layout` chạy trước mỗi lần render (O10). Trên 4 video thật: bắt c02-s2 (bánh mì, tiêu đề ngắt dòng và bị hình đè), sao lấp lánh đè tiêu đề hook (bánh mì), đũa chạm chữ (hủ tiếu c05-s1), hai thành phần chưa hiện xong khi cắt (hủ tiếu outro-s1) |
| 28/11/2026 | Q1a: `tween` và bộ ghi khoảng (`collectSpans`, `takeSpans`, `span`) trong `timing.ts`; mọi `interpolate` trần trong cảnh chuyển sang `tween`; eslint cấm `interpolate` trần trong cảnh của core, kênh và dự án. Thêm phần renderer của Q1b để studio chỉ lock một lần: nhãn đo `data-box` trên chữ, hình, đồ trang trí và composition `Layout` (`core/renderer/layout.tsx`). Core 0.2.27, hình không đổi |
| 28/11/2026 | Chủ kênh duyệt O9–O14 một lần: ADR 0006, L-015, tag sau Q1a, phiên Q nâng vedee-studio, giữ luật rào đón, thứ tự sau Q1. Giai đoạn 0 xong: PR #16 (số lăn, bóng ma) gộp ở core 0.2.24 |
| 28/11/2026 | Q+1: [ADR 0006](adr/0006-layout-checkpoints.md) (đề xuất): điểm kiểm tra bố cục suy từ `pop`, `ease`, `drawIn` và hàm mới `tween`, có bảng điểm kiểm tra theo từng loại cảnh |
| 28/11/2026 | Q6: luật nền mới L-014, kiểm tra `certainty-from-verdict`: claim `partly`/`unverified` không ở mở đầu, số của nó không lên màn hình, câu dựa vào nó phải có từ rào đón (`HEDGES`). Trên 4 video thật: bắt mở đầu bánh mì và "8/2024" phở (c06), cùng 14 chỗ khác ở cả 4 video (chỉ cảnh báo) |
| 28/11/2026 | Q3: L-010 thêm kiểm tra `numbers-in-text` (mọi con số trong tiêu đề, nhãn); luật nền mới L-013 với kiểm tra `font-glyphs` (chữ ngoài bộ ký tự của font kênh thì hỏng). Cả hai chỉ cảnh báo trên dự án tạo trước 28/11. Trên 4 video thật: bắt "2 xu – 5 xu" (phở), 粿條 (hủ tiếu, cả phụ đề), thêm "→" (bánh mì), "Hơn 100 năm" và "Đầu TK 20" (phở). "8/2024" khớp lời đọc và claim c32, chỉ sai vì c32 kiểm chứng "partly": chuyển sang Q6 |
| 28/11/2026 | Q5: `approve video` chỉ mở cho bản render đạo diễn đã nhận (D6); hết lượt còn lỗi chặn thì `review` dừng ở `failed` (D14) |
| 28/11/2026 | Q7: mỗi tên trong trường `check` của luật phải có code giữ nó (`unknownChecks`); thêm ca phải hỏng cho L-002, L-003, L-004 |
| 28/11/2026 | R1: nhãn Hoàng Sa đặt trên chùm đảo, core 0.2.23 (thay đổi hình); PR #16 lấy số kế tiếp |
| 28/11/2026 | Q bắt đầu với Q2 (kiểm tra `art-parts-named`). O2: một phiên làm Q. O7: kiểm tra mới chỉ cảnh báo trên video cũ |
| 28/11/2026 | Chủ kênh: bánh mì hoãn; 0b hoãn, xây Vedee trước (O1, O3). Cổng P1 tạm bỏ điều kiện giữ chân người xem |
| 28/11/2026 | N xong (PR #15, tag `v0.2.22`, vedee-studio cài theo tag); `test:render` trên Windows chuyển hẳn sang Q+4. Dọn nhà: bước 1–2 của giai đoạn 0 xong, PR #16 mở; vedee-studio về `main` (nhánh dài đã gộp ở PR #42 và đã xoá). Thêm R1–R3 từ review 27/11 |
| 27/11/2026 | Tạo lộ trình hợp nhất: gộp kế hoạch N/Q/H/C của host-mode.md với kế hoạch hình động sau phản biện chéo của 6 agent; thêm giai đoạn 0, 0b, Q+1 đến Q+4, P1, P2, G ([ADR 0001](adr/0001-one-roadmap.md) đến [0005](adr/0005-defer-render-infra.md)) |
