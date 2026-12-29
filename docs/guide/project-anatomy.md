# Giải phẫu một dự án

Một video là một thư mục `projects/<id>/` trong workspace. Trang này đi qua từng file của một dự án, theo thứ tự
12 pha, và nói: pha nào ghi nó, ai làm, ai nghiệm thu, cổng duyệt nào của bạn đi sau. Ví dụ là
`2026-11-che-dau` trong workspace của chủ kênh, một video đi trọn 12 pha. Cấu trúc chung ở
[blueprint.md](../../blueprint.md), từ vựng ở [glossary.md](../../glossary.md); mọi chỗ dưới đây đều theo mã trong
`core/cli/vedee.mjs`, `core/pipeline/phases.mjs` và `core/schemas/`.

```
projects/2026-11-che-dau/
  project.json  project.lock.json  index.tsx
  1-brief.json  2-angles.json  3-research.json  3-verification.json  owner-notes.json
  4-script.json  5-direction.json  6-storyboard.json  6-art-brief.json
  art/          12 minh hoạ, 3 phông cảnh, background-tile.svg, manifest.json
  music.json  sfx.json  media/kit/
  timeline.json  media/audio/c01.wav … outro.wav
  media/paper-paper-810.png
  review.json  work/
  out/          video, bài đăng, phụ đề, ảnh bìa (không lưu trong git)
```

## Lúc tạo: `vedee new`

`vedee new "chè đậu"` đặt mã dự án là tháng hiện tại cộng từ khoá bỏ dấu (`2026-11-che-dau`), tạo các
thư mục `art/`, `scenes/`, `media/`, `out/`, và hai file:

- `project.json`: `id`, `title`, `keyword`, `channel` (kênh đầu tiên trong `channels/` nếu không ghi
  `--channel`), `core` (phiên bản Vedee lúc tạo), `created`, và `phases`: mười hai pha, pha nào cũng `pending`.
- `index.tsx`: chỗ dự án cắm minh hoạ và cảnh bằng mã của riêng nó (`scenes: {}, art: {}`). Cà phê trứng để trống:
  mọi hình của nó là file SVG trong `art/`.

Từ đây `vedee run <id>` chạy từng pha cho tới khi xong, một kiểm tra máy hỏng, hoặc một cổng chờ bạn.

## Nửa chữ: Biên tập trưởng giao và duyệt

| # | Pha | File | Ai làm | Ai nghiệm thu |
|---|---|---|---|---|
| 1 | `brief` | `1-brief.json` | Chiến lược | máy (schema) |
| 2 | `angle` | `2-angles.json` | Chiến lược | **bạn, cổng 1** |
| 3 | `research` | `3-research.json` | Nghiên cứu | Biên tập trưởng, ở pha 4 |
| 4 | `verify` | `3-verification.json` | Biên tập trưởng | máy |
| 5 | `script` | `4-script.json` | Biên kịch | Biên tập trưởng và máy (không có cổng riêng, ADR 0019) |

- **`1-brief.json`**: từ khoá thành ý định, người xem, mục tiêu, giọng, độ dài nhắm tới (`targetSeconds`), điều
  phải có, điều tránh, và các câu hỏi còn mở kèm câu trả lời tạm (`questions`). `vedee brief <id> --ask` hỏi bạn
  từng câu ngay trong terminal. Cà phê trứng: 4 câu hỏi, nhắm 70 giây.
- **`2-angles.json`**: phần khảo sát 5W1H (`scout`), 3–5 góc kể, mỗi góc có hook, câu hỏi lõi, mức bằng chứng, rủi
  ro, và góc được đề xuất (`recommended`). **Cổng 1:** `vedee show <id> angle`, rồi
  `vedee approve <id> angle --pick a1`. Lựa chọn được ghi vào `project.json` (`decisions.angle`). Cà phê trứng có
  năm góc `a1`–`a5`, đề xuất và được chọn là `a1`. Nếu kênh đặt `gates.angle: "auto"`, góc đề xuất được lấy luôn.
- **`3-research.json`**: góc đã chọn (`angleId`), câu hỏi, nguồn (có URL), dữ kiện (`claims`, mỗi cái gắn nguồn và
  mức `confidence`), khoảng trống, insight. Cà phê trứng: 9 câu hỏi, 14 nguồn, 22 dữ kiện, 8 khoảng trống,
  3 insight.
- **`3-verification.json`**: Biên tập trưởng mở từng nguồn và cho mỗi dữ kiện không ở mức `low` một phán quyết:
  `supported`, `partly`, `unsupported`, `unverified`. Còn dưới 6 dữ kiện dùng được thì nhà nghiên cứu bị trả lại
  một lần với danh sách dữ kiện bị loại, rồi đối chiếu lại; vẫn thiếu thì pha hỏng. Cà phê trứng: 16 dữ kiện được
  đối chiếu, 10 `supported`, 6 `partly`. Dữ kiện `unsupported` không được dùng trong kịch bản (`vedee check` từ chối).
- **`4-script.json`**: tiêu đề, bài đăng (`publish`: tiêu đề, mô tả, hashtag), từ điển phát âm, và các chương →
  beat. Mỗi beat có `id` (mã beat, xương sống của cả dự án), `text` (phụ đề), `say` (lời đọc khi khác phụ đề),
  `highlights`, `breath`, `claimIds`. Một chương có thể có `hold`: số giây hình chạy tiếp sau chữ cuối (ADR 0031). Biên kịch viết; Biên tập trưởng đọc từng beat với các dữ kiện nó dẫn và trả
  lại beat có lỗi chặn, tối đa hai lần. Không có cổng cho kịch bản: xong thì pha tự đánh dấu `done`. `vedee show <id> script` để đọc;
  `vedee approve <id> script` báo lỗi. Cổng video chạy lại các kiểm tra của kịch bản và từ chối nếu còn khẳng định chưa kiểm chứng.
- **`owner-notes.json`**: chỉ có khi bạn muốn video trả lời thêm điều gì và chạy `vedee research <id> --note "<chủ đề>"`. Mỗi
  ghi chú được đọc ở mọi vòng nghiên cứu sau; nghiên cứu và mọi pha sau nó được đặt lại. Cà phê trứng có ba ghi chú
  (vì sao không tanh, bản đầu tiên có tanh không, vì sao giống tiramisu).

## Nửa hình và tiếng: Đạo diễn giao và duyệt

| # | Pha | File | Ai làm | Ai nghiệm thu |
|---|---|---|---|---|
| 6 | `direction` | `5-direction.json` | Đạo diễn | máy (`checkDirection`) |
| 7 | `voice` | `timeline.json`, `media/audio/` | mã (VieNeu, căn chỉnh) | máy (điểm khớp chữ), rồi **bạn, cổng giọng đọc** |
| 8 | `storyboard` | `6-storyboard.json`, `6-art-brief.json` | Dựng cảnh | Đạo diễn, ở pha 12 |
| 9 | `art` | `art/` | Hoạ sĩ | Đạo diễn, xem bảng minh hoạ |
| 10 | `sound` | `music.json`, `sfx.json`, `media/kit/` | Âm thanh, rồi máy tổng hợp | số đo, và tai bạn ở cổng video |
| 11 | `render` | `out/`, `media/paper-*.png` | mã (Remotion) | máy (âm lượng, đỉnh) |
| 12 | `review` | `review.json`, `out/<id>.cover.png` | Đạo diễn | **bạn, cổng video** |

Sau `direction`, giọng đọc được thu trước và dừng ở **cổng giọng đọc**: nghe `out/voice-sheet.html`, sửa từ đọc sai bằng
`vedee voice <id> --say "<chữ viết>=<cách đọc>"`, rồi `vedee approve <id> voice` ([ADR 0037](../adr/0037-voice-gate.md)).
Sau đó hai nhánh chạy cùng lúc: `storyboard → art` và `sound`.

- **`5-direction.json`**: ý tưởng riêng của video (`concept`) và nó khác các video trước ra sao (`differs`); bảng
  tám màu; nền, không khí, tối đa ba phông cảnh gắn với chương; nét vẽ; chuyển động (`motion`: chuyển cảnh, máy
  quay, vân, độ thô nét nhấn, giấy, vẽ hiện dần, kiểu tiêu đề, chất chuyển động); đề bài nhạc và tiếng động; giọng
  đọc nếu kênh cho chọn (`voice`); và tiêu chí nghiệm thu riêng cho từng vai (`acceptance`). Đạo diễn được xem định
  hướng của các dự án khác trong kênh như danh sách không lặp lại; kiểm tra máy (độ tương phản, tên chuyển cảnh,
  bảng màu quá gần dự án cũ…) cho làm lại tối đa hai lần. Cà phê trứng không chọn giọng, nên đọc bằng giọng mặc
  định của kênh; giấy kiểu `paper`, vẽ hiện dần, tiêu đề `rise-words`, chất `soft`.
- **`6-storyboard.json`**: các cảnh, mỗi cảnh có `id`, kiểu cảnh (`type`, chỉ chọn trong danh mục cảnh của core và
  kênh), các beat nó phủ, `props` theo schema của kiểu đó, và các mốc `at` theo lời. Mỗi beat được phủ đúng một lần.
  Cà phê trứng: 14 cảnh (`spot`, `callouts`, `lineup`, `versus`, `journey`, `balance`, `poll`).
- **`6-art-brief.json`**: danh sách minh hoạ cần vẽ (`name`, `description`, `medium`: vector hoặc raster). Không
  ai được đặt vẽ bản đồ (luật L-001).
- **`art/`**: mỗi minh hoạ một file `<tên>.svg` (khung 400×400), cộng `background-tile.svg` và
  `backdrop-<tên>.svg` theo định hướng. Hoạ sĩ vẽ theo lô bốn hình, các lô chạy song song; hình không qua kiểm
  tra SVG nằm lại ở `work/rejected-art/`. `art/manifest.json` ghi dấu nét vẽ (`style`) và dấu vân tay đề bài của
  từng hình (nét vẽ cộng mô tả), nên lần chạy sau chỉ vẽ lại hình có đề bài hay nét vẽ đổi. Đạo diễn xem bảng minh hoạ (`out/art-sheet.png`)
  và trả lại hình hỏng, tối đa hai lần. Cà phê trứng: 16 hình trong `manifest.json`.
- **`music.json`, `sfx.json`**: một tác nhân viết nốt nhạc nền tám ô nhịp (nhịp độ, thang âm, nhạc cụ, hợp âm,
  giai điệu) và bốn thông số tiếng động (chất liệu, cao độ, độ sáng, độ ngân). `soundkit.py` tổng hợp chúng thành
  `media/kit/music/bed.wav` và `media/kit/sfx/{pop,tick,whoosh,stamp,ding}.wav`. Không tác nhân nào nghe được.
- **`timeline.json`** và **`media/audio/<chương>.wav`**: VieNeu đọc mỗi chương một take, Whisper nghe lại để lấy
  mốc từng từ. `clips` có, cho mỗi chương, file, `hash` (giọng + lời), độ dài, điểm khớp (`match`) và các từ đã
  đọc; `beats` có chương, mốc bắt đầu, kết thúc và từng từ phụ đề của mỗi beat. Chương có `hash` không đổi thì
  không đọc lại. `vedee check` từ chối chương khớp dưới 90%.
- **`out/`**: `vedee render` chạy `vedee check` trước, rồi dựng `out/<id>.mp4`, ghi `out/<id>.publish.txt` (bài
  đăng, kèm nguồn của những dữ kiện kịch bản dùng) và `out/<id>.srt`, rồi in âm lượng và đỉnh của bản phối. Nếu
  định hướng có giấy, shader vẽ một lần ra `media/paper-<kiểu>-<seed>.png` (chè đậu: `paper-paper-810.png`)
  và từ đó ảnh này đi cùng dự án.
- **`review.json`**: Đạo diễn xem mỗi cảnh một khung hình (và một khung giữa mỗi chuyển cảnh có chuyển động), trả
  lỗi chặn về Dựng cảnh (`fix: "storyboard"`) hoặc Hoạ sĩ (`fix: "art"`), dựng lại, xem lần nữa. File giữ các lần
  xem (`rounds`), các ghi chú còn mở (`open`) và cảnh được chọn làm bìa (`cover`); ảnh bìa ra
  `out/<id>.cover.png`. Cà phê trứng: hai lần xem, bìa là cảnh `outro-s2`. **Cổng video:** xem video và
  `vedee show <id> review`, rồi `vedee approve <id> video`. Cổng này chỉ mở khi đạo diễn đã chấp nhận đúng bản render
  đó; hết hai lần xem mà còn lỗi chặn thì `review` dừng ở `failed`, không tới cổng.
- **`work/`**: nhật ký của hai người giao và duyệt: `verify.json`, `review-script.json`, `review-art.json`,
  `review-video.json`, mỗi lần đối chiếu hay nghiệm thu thêm một mục có giờ. Đây là chỗ giữ những ghi chú còn mở
  sau hai lần trả lại.

## `project.json`: trạng thái

Mỗi pha có `status` (`pending`, `awaiting_approval`, `done`, `failed`, `skipped`), thời điểm `at`, `note` khi
hỏng hoặc duyệt kèm lỗi đã biết, và `usage` (lượt token và lượt tìm kiếm) cho pha gọi Claude. `decisions.angle` là
góc bạn chọn. `core` là phiên bản Vedee lúc tạo dự án và không đổi khi nâng cấp: `vedee check` chỉ báo khi khác
số chính hoặc số phụ (chè đậu ghi `0.2.11`, vẫn qua với Vedee 0.2.16). `vedee status` đọc file này và in
`~` cho pha đã xong mà đầu vào đã đổi.

## `project.lock.json`: dấu vân tay

Claude, tìm kiếm web và giọng đọc không tất định, nên Vedee sinh một lần rồi đóng băng. File khoá có bốn phần:

- `phases.<pha>`: dấu vân tay (12 ký tự đầu của SHA-1) của **từng đầu vào** pha đã đọc và của **file nó ghi**,
  cùng thời điểm ghi. Đầu vào là file của pha trước (`4-script.json`…), phần cài đặt kênh liên quan
  (`channel.editorial`, `channel.voice`…), danh mục cảnh, và với `render`: kịch bản, storyboard, timeline, định
  hướng, `media/`, `art/`, mã của dự án và kênh, `channel.json` và **phiên bản core**; với `review`: chính video
  `out/<id>.mp4`. File không có thì ghi `missing`.
- `approvals.<cổng>` (`angle`, `video`; `script` còn trong file khoá cũ thì vô hại): dấu vân tay của đúng thứ bạn đã duyệt (`angle` → `2-angles.json` kèm `pick`, `video` → `review.json`) và lúc duyệt.
- `art`: dấu vân tay đề bài của từng minh hoạ, như trong `art/manifest.json`.
- `core`: phiên bản Vedee đã ghi file khoá lần cuối.

`vedee run` so dấu vân tay hiện tại với file khoá. File của pha trước đổi thì pha được làm lại, rồi tới các pha
đọc file nó vừa ghi; chỉ cài đặt kênh hay danh mục cảnh đổi thì pha gọi Claude chỉ được báo (`vedee redo` để áp dụng). Nếu thứ đã
lỗi thời đã được bạn duyệt, không gì được sinh lại: Vedee nói cái gì đã đổi và bạn chọn `vedee redo <id> <pha>`
hoặc `vedee approve` (giữ).

**Vì sao không sửa tay `timeline.json`.** Nó là lớp số đo: mốc từng từ được đo từ chính file âm thanh trong
`media/audio/`. Sửa tay thì phụ đề, cảnh và tiếng động lệch khỏi giọng đọc, còn lần dựng sau lấy file đã sửa làm
đầu vào. Muốn đổi lời thì sửa `4-script.json` (phải duyệt kịch bản lại); `vedee voice` chỉ đọc lại chương có lời
đổi và đo lại.

## Sau khi nâng cấp Vedee: `vedee lock` hay dựng lại

Phiên bản core là một đầu vào của `render`, và nó tăng mỗi khi thứ bộ dựng vẽ ra có thể đổi. Sau khi nâng cấp,
`vedee run` thấy `render` lỗi thời và dựng lại video (pha này không có cổng). Video mới đổi đầu vào của `review`,
mà video cũ đã được bạn duyệt, nên `vedee run` dừng ở đó và chỉ cho bạn `vedee redo <id> review`: Đạo diễn xem
lại rồi cổng video hỏi bạn. `vedee approve <id> video` không duyệt được video mà đạo diễn chưa xem (D6, từ
28/11/2026). Vì vậy, với mỗi video đã xong, nên chọn trước khi chạy:

- **Giữ như đã duyệt:** `vedee lock <id>` ghi lại dấu vân tay của mọi pha đã xong theo file hiện có và phiên bản
  mới; các lần duyệt giữ nguyên. `vedee lock` lấy dấu vân tay của `out/<id>.mp4` (đầu ra của `render`, đầu vào
  của `review`), nên phải chạy trên máy có video đã duyệt trong `out/`. Chạy ở máy khác (thư mục `out/` không lưu
  trong git), nó ghi `missing`, và khi video trở lại, cổng video mở lại.
- **Dựng lại:** `vedee redo <id> render`, rồi `vedee run <id>`: dựng lại, Đạo diễn xem lại, rồi bạn xem và duyệt
  video mới. Giữ `media/` và `art/` thì dựng lại ra đúng giọng và hình đã có; giọng đọc không tổng hợp lại y hệt
  được.

Sau đó chạy `vedee check` trên mọi dự án: một kiểm tra máy mới thường tìm ra lỗi cũ ở nơi khác.
