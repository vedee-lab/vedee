# Pipeline: vai, vòng làm việc, dữ liệu

Chi tiết của 12 pha (bảng ở [README.md](../../README.md)), hai người dẫn, cách kênh và dự án chia nhau quyết định, và bốn lớp dữ liệu. Cấu trúc trên một trang: [blueprint.md](../../blueprint.md).

## Hai người dẫn, một vòng làm việc

Tám vai tác nhân, chia hai nửa đối xứng. Mỗi nửa có một người dẫn vừa giao việc vừa nghiệm thu, nên người viết tiêu chí
cũng là người chấm theo tiêu chí đó:

| Nửa | Người dẫn (giao và nghiệm thu) | Người làm |
|---|---|---|
| Chữ | **Biên tập trưởng** (editor): đối chiếu dữ kiện với nguồn, nghiệm thu kịch bản | chiến lược (strategist), nghiên cứu (researcher), biên kịch (writer) |
| Hình và tiếng | **Đạo diễn** (director): đặt định hướng và tiêu chí, nghiệm thu minh hoạ và video | dựng cảnh (scene designer), hoạ sĩ (illustrators), âm thanh (sound) |

Một tác nhân không bao giờ tự nghiệm thu việc của mình. Dữ kiện mà biên tập trưởng thấy không có nguồn đỡ thì không được
dùng trong kịch bản (`vedee check` từ chối); phán quyết "partly" và "unverified" đi cùng dữ kiện tới người viết.

Mọi hạng mục sáng tạo đi qua cùng một vòng:

1. **Giao việc**: một phiếu giao việc nêu vai, sản phẩm phải nộp, vì sao cần, và sẽ bị chấm theo gì (tiêu chí cố định
   của vai cộng tiêu chí riêng của đạo diễn cho video này, `acceptance` trong `5-direction.json`).
2. **Làm**: một chuyên gia, một việc, chỉ với ngữ cảnh việc đó cần.
3. **Kiểm tra máy**: schema, luật, độ tương phản, cue.
4. **Người dẫn xem**: biên tập trưởng mở nguồn và đọc kịch bản; đạo diễn xem tờ minh hoạ đã dựng sau pha `art` và một
   khung hình mỗi cảnh của video đã dựng ở pha `review`. Chỉ trả lại lỗi, kèm ghi chú để người làm sửa được; khẩu vị thì
   không.

Việc bị trả tối đa hai lần; sau đó người dẫn nhận bản đang có và các ghi chú còn mở được giữ lại (`work/*.json`,
`review.json`). **Không có gì trong vòng này chờ một người.** Bạn duyệt ba cổng: góc kể, giọng đọc ([ADR 0037](../adr/0037-voice-gate.md)) và video cuối ([ADR 0019](../adr/0019-two-gates.md)); kịch bản không còn cổng, biên tập trưởng và máy giữ, và cổng video từ chối một kịch bản còn lỗi hay còn dựa vào khẳng định chưa kiểm chứng. Ở cổng video,
`vedee show <project> review` in ghi chú của đạo diễn.

Đạo diễn không nhận một video còn lỗi chặn, dù ai phải sửa. Lỗi chặn mà không người làm nào với tới (mã của bộ dựng tự
vẽ sai) được đánh dấu `fix: "code"`: không trả lại, nhưng vẫn mở, pha review ghi nhận, và cổng video nói rõ rằng đạo diễn
chưa nhận video. Với `gates.video: "auto"` không có người quyết, nên video như vậy trượt ở pha review thay vì qua.
`vedee run` thoát với lỗi khi một pha nó chạy thất bại, để bộ lập lịch không nhầm một lần chạy hỏng với một lần đang chờ
ở cổng; lỗi còn sót từ lần chạy trước, ở phía sau cổng nơi lần này dừng, không báo lại.

`vedee metrics <project>` báo, không chặn, hình thay đổi nhiều đến đâu: đoạn dài nhất không có sự kiện hình ảnh (cảnh
mới, thứ gì đó bắt đầu hiện hoặc chuyển động), số sự kiện mỗi phút, số chuyển động và tỉ lệ mỗi kiểu cảnh, từ số đo bố
cục (`work/metrics.json`, Q+3).
Đạo diễn xem video qua các tờ khung hình (`vedee frames <project>` làm ra): mỗi cảnh một khung rộng 720 px, chuyển cảnh
chuyển động ở nửa chừng, và với mỗi cảnh có từ ba điểm kiểm trở lên (Q1) là một dải khung hình ở từng bước, để lỗi chỉ
kéo dài một khoảnh khắc cũng bị thấy (Q+2).

Lỗi trong chính mã của Vedee tìm được đường quay về (Q4). Pha review ghi các ghi chú `fix: "code"` còn mở của mỗi video
vào `work/core-issues.json`, mỗi ghi chú kèm loại lỗi (`codeKind`, do đạo diễn đặt, hoặc đọc từ ghi chú với các lần
review cũ: `backdrop-over-text`, `art-over-text`, `text-clipped`, `text-size`, `contrast`, `map-label`, `transition`,
`other`) và khung hình của cảnh đó từ video đã dựng (`work/core-issues/<scene>.png`). `vedee status` cho biết mỗi video
có bao nhiêu; `vedee issues` liệt kê tất cả và nêu thành việc cho Vedee mọi loại lỗi đang mở ở hai video trở lên
(`--write` ghi lại các file từ mỗi lần review).

Âm thanh là ngoại lệ: không tác nhân nào nghe được, nên nhạc và hiệu ứng chỉ được chấm bằng số đo, và bằng tai bạn ở cổng
video.

## Cùng cấu trúc, mỗi video một khác

Kênh khoá **thương hiệu**: người đọc, ngôn ngữ và giọng điệu, khổ hình, cấu trúc câu mở → các chương → câu hỏi kết, độ
dễ đọc của phụ đề, nhãn chương và ô câu hỏi, quy tắc nguồn, và luật của kênh (`laws.json`). Mọi thứ còn lại do đạo diễn
nghệ thuật quyết **theo từng dự án**, từ chính chủ đề:

| Kênh khoá | Quyết theo từng dự án (`5-direction.json`) |
|---|---|
| các người đọc để chọn (`voices`, mỗi vùng một người), nhịp, phụ đề | video này do người đọc nào đọc (`voice`): giọng của vùng nơi câu chuyện diễn ra |
| | bảng màu (8 màu theo vai) |
| khổ hình và vùng an toàn | chất liệu nền, phông cảnh, không khí |
| cấu trúc và cổng | phong cách minh hoạ |
| luật, độ to | chuyển cảnh, máy quay, hạt giấy |
| thư viện cảnh | nhạc (nhà soạn nhạc viết từng nốt) và chất liệu của hiệu ứng âm thanh |

- Mỗi chuyên gia chỉ nhận các luật áp dụng cho mình, định hướng và phần việc của mình. Không tác nhân nào đọc kết quả
  của dự án khác.
- Đạo diễn nghệ thuật là ngoại lệ duy nhất, và theo chiều ngược: nó được xem các định hướng đã dùng trên kênh như danh
  sách những gì **không lặp lại**, và một kiểm tra máy từ chối bảng màu quá gần bảng màu trước.
- Giới hạn thương hiệu do máy kiểm, không để theo khẩu vị: độ tương phản của chữ trên mọi bề mặt nó nằm lên, tên chuyển
  cảnh và chuyển động hợp lệ, khoảng hạt giấy.
- Theme, bộ âm thanh và thiết lập `vfx` riêng của kênh nay chỉ là phương án dự phòng cho dự án không có định hướng
  (dự án mà file do tay viết thay vì do pipeline tạo).

## Bốn lớp dữ liệu, một trục

| Lớp | File | Giữ | Ai ghi |
|---|---|---|---|
| Hằng số | `core/channel-defaults.json`, dưới `channels/<id>/channel.json` | khổ hình, giọng mặc định và các `voices` cho phép, quãng nghỉ, chế độ phụ đề, cách phát âm, theme, cổng: nền của Vedee, rồi phần kênh đổi | Vedee, rồi bạn |
| Biên tập | `4-script.json` | chương → beat: `text` (phụ đề), `say` (giọng đọc, khi khác), `highlights`, `breath`, `claimIds`; `publish`; `pronunciations` | pha script, biên tập trưởng nghiệm thu (bạn xem lại ở cổng video) |
| Trình bày | `6-storyboard.json` | cảnh: mỗi cảnh phủ những beat id nào, `type` + `props` của cảnh, cue | pha storyboard |
| Đo được | `timeline.json` | một lần đọc cho mỗi chương; thời điểm từng từ phụ đề cho mỗi beat | bước voice, không bao giờ bằng tay |

**Beat id** là trục: dữ kiện, phụ đề, cảnh, cue và thời điểm đều trỏ vào beat, và không có gì được nối bằng cách chép
chữ.

- Chương, thứ tự, nhãn và câu hỏi của chương đến từ kịch bản. Một cảnh của storyboard phủ các beat liên tiếp của một
  chương; mỗi beat được phủ đúng một lần.
- Bất kỳ thứ gì trong `props` của cảnh có `"at": "some words"` sẽ hiện khi những từ đó của chữ phụ đề được đọc
  (`"tô#2"` = lần xuất hiện thứ hai). Một cue không nằm trong các beat của cảnh thì kiểm tra thất bại.
- Giọng đọc đọc `say` (hoặc `text`), đã áp từ điển phát âm của kênh rồi của kịch bản; phụ đề hiện `text`. Vì thế "năm 1913" hiện trên màn hình
  trong khi "năm một chín một ba" được đọc, và "1913" sáng suốt khoảng đó.
- Độ dài video là tổng các lần đọc cộng lại; không có gì căn thời gian bằng tay.
