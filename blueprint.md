# Bản tổng hợp Vedee

Vedee là một pipeline 12 pha với 3 cổng duyệt, nơi 8 vai tác nhân làm việc dưới 2 người giao và duyệt,
dựng ra video 10 lớp có cấu trúc chung của kênh và diện mạo riêng của từng đề tài.

Tài liệu này là bản chuẩn về cấu trúc. Chi tiết vận hành ở `README.md`, từ vựng ở `glossary.md`,
quy tắc làm việc cho các phiên sau ở `CLAUDE.md`. Một thư mục dự án đi qua từng file, theo từng pha, ở
[docs/guide/project-anatomy.md](docs/guide/project-anatomy.md). Mục lục mọi tài liệu ở [docs/README.md](docs/README.md);
thứ tự làm việc ở [docs/plan/roadmap.md](docs/plan/roadmap.md).

## Các con số

| Hạng mục | Số | Nội dung |
|---|---|---|
| Tầng mã nguồn | 3 | Core, kênh, dự án; phụ thuộc một chiều |
| Thư mục gốc | 2 | Nơi cài Vedee (core) và workspace (kênh, dự án); trùng nhau trừ khi đặt `VEDEE_WORKSPACE` |
| Kênh mẫu | 1 | `core/workspace/template/channels/example`; `vedee init` tạo workspace mới từ đây |
| Lớp dữ liệu | 4 | Hằng số kênh, kịch bản, storyboard, số đo; nối bằng mã beat |
| Pha | 12 | Xem mục "Luồng" |
| Cổng duyệt của người | 3 | Góc kể, giọng đọc, video cuối (ADR 0019, ADR 0037) |
| Vai tác nhân | 8 | 2 vai giao và duyệt, 6 vai làm |
| Vòng lặp chất lượng | 1 | Giao → làm → máy kiểm → người giao nghiệm thu; trả lại tối đa 2 lần |
| Lớp kỹ thuật của video | 10 | 7 lớp hình, 3 track tiếng; cộng 5 phép xử lý |
| Luật nền | 9 | `core/laws.json` (L-001…L-009, ba tầng: cứng, đọc được, phong cách; bảng đổi từ luật cũ ở `docs/laws-v2.md`), mọi kênh đều có; luật riêng của từng kênh nằm trong workspace của kênh đó (`channels/<id>/laws.json`) |

## Luồng

```
từ khoá
  → 1 brief → 2 góc kể → ◆ CỔNG 1 (bạn chọn góc kể)
  → 3 nghiên cứu → 4 đối chiếu nguồn → 5 kịch bản (biên tập trưởng và máy nghiệm thu, không chờ bạn)
  → 6 định hướng
  → 7 giọng đọc → ◆ CỔNG 2 (bạn nghe giọng, sửa từ đọc sai, trước khi vẽ gì)
  → ┌ 8 dựng cảnh → 9 vẽ ┐
    └ 10 âm thanh         ┘ hai nhánh chạy song song
  → 11 dựng video → 12 nghiệm thu → ◆ CỔNG 3 (bạn duyệt video)
  → video + bài đăng + phụ đề .srt + ảnh bìa
```

Đây là luồng duy nhất: mọi video dựng bằng hình vẽ của Hoạ sĩ đặt vào các cảnh, qua cùng một bộ dựng và cùng các kiểm tra
([ADR 0034](docs/adr/0034-one-drawn-flow.md)).

| # | Pha | File ghi ra | Ai làm | Ai nghiệm thu |
|---|---|---|---|---|
| 1 | `brief` | `1-brief.json` | Chiến lược | máy |
| 2 | `angle` | `2-angles.json` (mỗi góc chọn một công thức biên tập, `core/recipes.json`) | Chiến lược | bạn (cổng 1) |
| 3 | `research` | `3-research.json` | Nghiên cứu | Biên tập trưởng, ở pha 4 |
| 4 | `verify` | `3-verification.json` | Biên tập trưởng | máy |
| 5 | `script` | `4-script.json` | Biên kịch | Biên tập trưởng và máy (không có cổng; cổng video chặn lại bằng máy) |
| 6 | `direction` | `5-direction.json` | Đạo diễn | máy |
| 7 | `voice` | `timeline.json`, `media/audio/` | mã (VieNeu, căn chỉnh) | bạn (cổng 2), sau khi máy đo điểm khớp chữ |
| 8 | `storyboard` | `6-storyboard.json`, `6-art-brief.json` | Dựng cảnh | Đạo diễn, ở pha 12 |
| 9 | `art` | `art/` | Hoạ sĩ | Đạo diễn, xem bảng minh hoạ |
| 10 | `sound` | `music.json`, `sfx.json`, `media/kit/` | Âm thanh, rồi máy tổng hợp | số đo, và tai bạn ở cổng video |
| 11 | `render` | `work/layout.json`, rồi `out/<id>.mp4`, `.publish.txt`, `.srt`; `media/paper-*.png` một lần nếu có giấy | mã (Remotion) | máy: bố cục trước khi render (`vedee layout`, L-005), âm lượng và đỉnh sau |
| 12 | `review` | `review.json`, `out/<id>.cover.png` | Đạo diễn (kể cả chọn cảnh làm bìa) | bạn (cổng video) |

## Tám vai tác nhân

Một vai chỉ tồn tại khi nó có sản phẩm riêng và cần ngữ cảnh riêng. Người làm không bao giờ tự duyệt
việc của mình; người đặt tiêu chí cũng là người chấm theo tiêu chí đó.

| Nửa | Vai | Loại | Sản phẩm |
|---|---|---|---|
| Chữ | **Biên tập trưởng** | giao và duyệt | Đối chiếu từng dữ kiện với nguồn; nghiệm thu kịch bản |
| | Chiến lược | làm | Brief, các góc kể |
| | Nghiên cứu | làm | Câu hỏi, nguồn, dữ kiện, khoảng trống, insight |
| | Biên kịch | làm | Kịch bản |
| Hình và tiếng | **Đạo diễn** | giao và duyệt | Định hướng và tiêu chí; nghiệm thu minh hoạ và video |
| | Dựng cảnh | làm | Storyboard, danh sách hình cần vẽ |
| | Hoạ sĩ (nhiều bản song song) | làm | Minh hoạ, chất liệu nền, phông cảnh |
| | Âm thanh | làm | Bản nhạc nền và chất liệu tiếng động |

Việc cố ý không giao cho tác nhân, vì cần chính xác và lặp lại được: điều phối, giọng đọc, căn chỉnh,
tổng hợp âm thanh, dựng hình, kiểm tra máy, file khoá.

## Một vòng lặp cho mọi hạng mục

1. **Giao.** Phiếu giao việc: vai, sản phẩm, vì sao cần, sẽ bị chấm theo điểm nào.
2. **Làm.** Một vai, một việc, chỉ với ngữ cảnh việc đó cần. Không tác nhân nào đọc dự án khác.
3. **Máy kiểm.** Khuôn dữ liệu, luật, độ tương phản, mốc theo lời.
4. **Người giao nghiệm thu.** Biên tập trưởng mở nguồn và đọc kịch bản; Đạo diễn nhìn bảng minh hoạ và
   nhìn mỗi cảnh một khung hình, cộng một khung giữa mỗi chuyển cảnh có chuyển động. Chỉ trả lại lỗi thật,
   kèm ghi chú làm được ngay.

Việc bị trả lại tối đa hai lần. Sau đó người giao nhận phần đang có và ghi lại điểm còn mở trong
`work/` và `review.json`. Không bước nào trong vòng lặp chờ người; người chỉ duyệt ba cổng (góc kể, giọng đọc, video).
Còn lỗi chặn thì đạo diễn không chấp nhận video, kể cả lỗi không ai trong vòng sửa được vì nằm trong code dựng
hình (`fix: "code"`): lỗi đó không bị trả lại nhưng vẫn mở.
Hết lượt mà còn lỗi chặn thì bước review dừng ở `failed` kèm danh sách lỗi, không tới cổng video (D14). Cổng video
chỉ mở cho video đạo diễn đã chấp nhận, đúng bản render đạo diễn đã xem: `vedee approve <id> video` từ chối nếu còn
lỗi chặn hay lần xem cũ hơn bản render (D6). Muốn duyệt bất chấp thì phải `--force --reason "<lý do>"`, và lý do
được ghi vào file khoá.

Khi yêu cầu mâu thuẫn: luật → thương hiệu → kịch bản → định hướng → lựa chọn của người làm.

## Mười lớp kỹ thuật của một video

| # | Lớp | Phạm vi | Ai quyết | Ai làm |
|---|---|---|---|---|
| 1 | Nền: màu và chất liệu | cả video | Đạo diễn | Hoạ sĩ |
| 2 | Phông cảnh | theo chương | Đạo diễn | Hoạ sĩ |
| 3 | Không khí | cả video | Đạo diễn | mã |
| 4 | Cảnh: minh hoạ, nhãn, tiêu đề | theo cảnh | Dựng cảnh | Hoạ sĩ |
| 5 | Khung chương | theo chương | kênh | mã |
| 6 | Phụ đề | theo câu | kênh | mã |
| 7 | Vân hoàn thiện: hạt giấy, giấy WebGL (vẽ một lần ra PNG) | cả video | Đạo diễn | mã |
| 8 | Giọng đọc | theo chương | kênh | mã |
| 9 | Nhạc nền | cả video | Đạo diễn | Âm thanh |
| 10 | Tiếng động | theo mốc | Đạo diễn | Âm thanh |

Năm phép xử lý áp lên lớp 4, không phải lớp riêng: chuyển cảnh, chuyển động máy quay, hiệu ứng phủ, nhấn
chữ, nét vẽ hiện dần. Dựng cảnh chọn chữ nào được nhấn và nhấn kiểu gì; Đạo diễn chọn độ thô của nét và có vẽ
minh hoạ hiện dần hay không (chỉ minh hoạ SVG của Hoạ sĩ, không bao giờ là bản đồ của kênh: luật L-001).

## Cấu trúc chung, sáng tạo riêng

| Khoá ở kênh | Mỗi dự án tự quyết (`5-direction.json`) |
|---|---|
| Danh sách giọng đọc được dùng (mỗi miền một giọng), ngôn ngữ, giọng văn | Giọng đọc của video này (giọng miền của câu chuyện) |
| | Bảng màu |
| Khổ hình, vùng an toàn | Chất liệu nền, phông cảnh, không khí |
| Cấu trúc hook → các chương → CTA | Nét vẽ |
| Phụ đề, khung chương | Chuyển cảnh, máy quay, vân, kiểu hiện tiêu đề, chất chuyển động |
| Luật, quy tắc dẫn nguồn, mức âm lượng | Nhạc nền, chất tiếng động |

Chống lặp: Đạo diễn được xem định hướng của các dự án trước như danh sách cấm lặp, và máy từ chối bảng
màu quá gần một dự án đã có.

## Provider và router

Vedee giữ cái gì và có đạt không: phiếu giao việc, schema, luật, kiểm tra máy, file khoá, ba cổng duyệt. Provider
(Anthropic, Antigravity) và model của nó quyết làm thế nào. Provider registry
(`core/pipeline/providers/`) biết hai provider, tìm từng cách truy cập (subscription: CLI đã cài và đăng nhập; api:
khoá trong biến môi trường), và chỉ tính một capability khi capability-probe đã xác minh trên máy đó
(`vedee doctor --probe`). Router chọn provider cho từng request: capability, quota, người duyệt khác người làm (D11),
chất lượng, rồi subscription trước api; ảnh không ai vẽ được thì vẽ vector. Provider không vào dấu vân tay.
Hai cửa vào dự án: Vedee tự gọi provider (sync-call), hoặc việc làm ngoài nộp bằng `vedee submit` sau khi đọc phiếu
bằng `vedee next` (async-submission); ảnh raster qua cả hai cửa đều qua cùng kiểm tra máy (`core/pipeline/raster.mjs`).
Giọng đọc, dựng hình, bản đồ và kiểm tra máy không bao giờ giao cho model. Quyết định:
[ADR 0008](docs/adr/0008-provider-registry-and-router.md); chi tiết: [docs/plan/providers.md](docs/plan/providers.md).

## Luật và tái lập

- **Luật** là trí nhớ về các lỗi nghiêm trọng. Mỗi lỗi nghiêm trọng được báo phải dẫn tới ba việc cùng
  lúc: sửa video, thêm luật, và viết kiểm tra máy hoặc bảo đảm bằng cấu trúc.
- **Tái lập:** Claude, tìm kiếm web và giọng đọc không tất định, nên quy tắc là sinh một lần rồi đóng
  băng. `project.lock.json` giữ dấu vân tay của đầu vào từng pha và của nội dung đã duyệt. Dựng lại từ
  cùng dữ liệu cho cùng hình và tiếng.
- **Phiên bản core** là một đầu vào của dấu vân tay render, nhưng trong lúc thử và dựng (chưa sản xuất) nó được tạm
  tắt bằng một cờ, `core/production.json`: đổi renderer không bắt nâng `core/VERSION`, core mới không làm video đã
  render thành cũ, không có tag; studio ghim một commit của `main` ([ADR 0013](docs/adr/0013-vedee-lean.md)).

## Chưa có

Thứ tự xử lý các mục dưới đây nằm ở [docs/plan/roadmap.md](docs/plan/roadmap.md).

- Bố cục cảnh chọn từ 14 mẫu của core (thêm cảnh số liệu `stat`, `compare`, `units`, cảnh hành trình `journey`, cảnh
  biến hình `morph`, và từ đợt lean-2 cảnh `tableau`, trong đó đồ vật của đề tài biến đổi theo lời đọc;
  [docs/plan/animation.md](docs/plan/animation.md)). `tableau` là tên của core: kênh hay dự án không đặt cảnh riêng trùng tên. Từ đợt lean-3
  `tableau` có tiếng động theo bước, có trong mẫu thử e2e (G4), và `vedee check` kiểm thời gian các bước khi đã có giọng (G5).
  Cảnh `open-stage` ([ADR 0035](docs/adr/0035-open-stage.md)) không có bố cục sẵn: storyboard tự đặt vật, đường đi, nhịp và máy quay,
  trước một bối cảnh `place-…` vẽ kín cả khung dọc. Video mới chỉ được chào `open-stage`, `stat`, `compare`, `units`, `map`, chuyển cảnh
  `cut` và `fade`, không hiệu ứng, theo năm quy ước hình ảnh ([ADR 0036](docs/adr/0036-animation-picture-language.md)); các mẫu khác ở lại cho video cũ.
- Phần tiếng không tác nhân nào nghe được; chỉ có số đo và tai người ở cổng giọng đọc và cổng video.
- Chuyển động không tác nhân nào xem được liền mạch; Đạo diễn chỉ thấy ảnh tĩnh, kể cả khung giữa chuyển cảnh
  (P0b đã thêm khung dọc mỗi lần di chuyển và ảnh chồng mờ; vẫn chưa xem liền mạch).
- Chưa hỗ trợ khổ hình khác 9:16.
- Router chưa được nối vào các pha: các lần hỏi chữ vẫn đi tới Anthropic (hoặc host-provider), và ảnh raster đi qua công cụ
  tự khai trong `vedee.tools.json` (Antigravity CLI `agy`, mới thử với lệnh giả lập). H1, G, D, H2–H3 đã dừng ([ADR 0028](docs/adr/0028-stop-open-roadmap.md)).
- Async-submission mới nhận ảnh raster (`vedee submit`).
- Các tác nhân chưa nhận và nộp việc qua một phong bì chung: phiếu giao việc còn là văn xuôi trong prompt, bảng call và
  vai nằm ở sáu chỗ. Kế hoạch: `work-order`, `submission`, sổ `work/asks.json` ([ADR 0010](docs/adr/0010-agent-contracts.md),
  [docs/archive/contracts-plan.md](docs/archive/contracts-plan.md)).
- Chưa đóng gói để chạy theo lịch trên máy chủ.
- Chưa chạy trọn một video qua host-provider (H1): hiện Vedee tự gọi Claude, chưa để một phiên Claude Code điều khiển cả video.

## Dựng ở đâu

Video phát hành chỉ dựng trên Linux (Ubuntu, hoặc WSL2 trên máy Windows): Chrome trên Windows vẽ cùng một khung
khác nhau giữa hai lần dựng (quyết định O17). Windows chỉ để viết, xem thử, `vedee check` và `vedee lint`. Không có CI: `test:render` và `test:e2e` do phiên làm việc chạy trên Linux. Cách dựng máy WSL2 ở
[README.md](README.md).

## Cách làm việc

Video và nội dung làm thẳng trong workspace, không cần pull request. Chỉ thay đổi mã của Vedee mới đi qua một nhánh và một
pull request; không có CI ([ADR 0029](docs/adr/0029-no-ci.md)), nên phiên làm việc tự chạy kiểm tra trước khi gộp, và
pull request chạm luật hay quy tắc nền thì chờ chủ kênh. Chi tiết ở `CLAUDE.md` (mục Shipping).
