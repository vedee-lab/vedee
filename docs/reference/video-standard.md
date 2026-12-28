# Bộ quy chuẩn video

Trạng thái: bản đầu (08/12/2026), **mức trung bình**. Các hệ số ở mục 5 đã đo trên 7 video studio (trừ hai hệ số ghi "chưa đo");
chủ kênh quyết định (08/12/2026) điều chỉnh chúng trong lúc làm và sản xuất. Quy chuẩn không thay luật: luật nền
(`core/laws.json`) luôn thắng, và một tiêu chí chỉ thành máy kiểm khi đã chạy thử trên video thật và không báo sai
video đã duyệt (xem [laws.md](laws.md)).

Bộ này xếp tiêu chí theo công đoạn sản xuất, khớp 12 pha và 2 cổng duyệt của [pipeline](pipeline.md). Không thêm vai,
không thêm cổng, không đổi hợp đồng tác nhân.

## 1. Năm lớp và pha

| Lớp | Pha | Vai làm | Nghiệm thu | Cổng của người |
|---|---|---|---|---|
| 0. Ý tưởng | 1 `brief`, 2 `angle`, 3 `research`, 4 `verify`, 5 `script` | Chiến lược, Nghiên cứu, Biên kịch | Biên tập trưởng, máy | 1 (góc kể), 2 (kịch bản) |
| 1. Bối cảnh | 6 `direction` | Đạo diễn | máy | không |
| 2. Tiền kỳ | 7 `storyboard`, 8 `art` (ảnh chuẩn) | Dựng cảnh, Hoạ sĩ | Đạo diễn | không |
| 3. Trung kỳ | 8 `art`, 9 `sound`, 10 `voice` (song song) | Hoạ sĩ, Âm thanh, mã | Đạo diễn, máy | không |
| 4. Hậu kỳ | 11 `render`, 12 `review` | mã, Đạo diễn | máy, Đạo diễn | 3 (video) |

Khung hình, nghe thử giọng và bảng kiểm do Đạo diễn và máy nghiệm thu; người chỉ duyệt hai cổng.

## 2. Tiêu chí theo lớp

**Lớp 0, Ý tưởng.** Một câu hỏi, một thông điệp, một ẩn dụ xuyên suốt, chọn trước khi viết. Pha 2 đưa 3 góc kể kèm
hook và ẩn dụ. Hook 3 giây đầu có xung đột hoặc điều lạ. Cú chốt ở khoảng 70 đến 85% thời lượng và có lời kêu gọi cuối.
Câu ngắn, số viết bằng chữ. Mọi số liệu có nguồn đã mở đọc, ghi cả giới hạn (ví dụ "thí nghiệm trên chuột").

**Lớp 1, Bối cảnh.** Khoá một lần cho cả video: `[Địa điểm] + [Thời gian] + [Phong cách màu] + [Nhân vật chuẩn]`,
ghi vào `5-direction.json`. Bảng màu bằng mã hex; nhân vật chuẩn có ngoại hình cố định, dạng hình đơn giản, không rõ
mặt (L-003).

**Lớp 2, Tiền kỳ.** Cảnh ngắn; mỗi câu lời một hình chính, hiện đúng lúc lời nhắc tới. Chữ trên hình tối đa 4 từ,
trong vùng an toàn. Ảnh chuẩn cho mỗi nhân vật hay vật chính là một bộ (chính diện, 3/4, nghiêng, vài biểu cảm), cảnh
nào cũng dùng lại. Hình không chứa chữ, số, biển hiệu, logo (L-009). Số liệu vẽ đúng tỉ lệ.

**Lớp 3, Trung kỳ.** Mỗi cảnh một hành động đơn giản kèm một chuyển động máy quay. Giọng đọc đúng tốc độ và đúng tần
số mẫu; nhạc thấp hơn giọng đủ mức L-007; mỗi tiếng động ngắn, gắn một sự kiện hình, không đè lên lời. Chữ, số liệu,
biểu đồ luôn dựng bằng code, không do model sinh trong hình.

**Lớp 4, Hậu kỳ.** Khung hình là hàm của số khung. Phụ đề chạy theo câu (theo từng từ khi bật). Âm lượng và đỉnh theo
mức kênh đã khoá. Đạo diễn xem mỗi cảnh một khung cộng một khung giữa mỗi chuyển cảnh và ghi kết quả đạt hoặc không đạt
kèm số đo vào `review.json`; điều chưa chắc ghi ⚠.

## 3. Kiểm kê: tiêu chí và máy kiểm (đối chiếu với core 0.2.57)

| Tiêu chí | Máy kiểm đã có | Còn thiếu |
|---|---|---|
| Nguồn, không nói chắc điều chưa chắc | L-002: `numbers-from-claims`, `numbers-in-text`, `spot-numbers`, `certainty-from-verdict`, `text-claims`, `claim-hedge` | không |
| Một thông điệp, một ẩn dụ | không (lời dặn cho tác nhân) | máy không đo được; Biên tập trưởng nghiệm thu |
| Hook ngắn, không mở bằng `spot`; trong 1,5 giây đầu đã có chữ hook đủ và hình chính | `hook-short` (12 từ), `hook-not-spot`, `hook-first-frame` (ADR 0021) | "có xung đột" không đo được bằng máy |
| Tiêu đề có trong lời | `title-in-narration` | không |
| Cú chốt đúng chỗ, lời kêu gọi | không | vị trí cú chốt khó đo; đạo diễn nghiệm thu |
| Số từ mỗi câu, số viết bằng chữ, độ dài video | `caption-split`, `numbers-in-text` (một phần) | số từ mỗi câu, độ dài tổng |
| Tốc độ đọc, tần số mẫu | căn chỉnh và điểm khớp chữ ở pha `voice` | tốc độ âm tiết mỗi giây, tần số mẫu |
| Bảng màu, tương phản | `checkDirection`, `contrast` (L-004) | khoá "nhân vật chuẩn" |
| Cảnh ngắn, hình đều | `cue-gap` (3,5 giây không có gì mới), `spot-share`, `art-reuse`; mỗi chương mở bằng hình vẽ (`chapter-opens-drawn`), thẻ chữ tối đa 20% số cảnh (`stamp-share`) | độ dài tối đa của một cảnh |
| Chữ đọc được, an toàn, không chồng | `contrast`, `caption-zone-mask`, `layout` (L-005, L-006), `font-glyphs` | giới hạn 4 từ trên hình |
| Hình không chứa chữ, một hình tối đa 3 cảnh | `art-parts-named`, `distinct-art-in-scene`, `art-reuse` (L-009) | không |
| Chuyển động | `calm-motion` (L-008) | hồ sơ Viral, chờ quyết định về L-008 |
| Âm lượng, đỉnh, nhạc thấp hơn giọng | `voice-over-music` (L-007), đo LUFS và đỉnh sau render; `loudness-target`: cả bản trộn về -14 LUFS (±1 dB để nguyên), rồi giới hạn đỉnh -1 dBFS | không |
| Độ dài tiếng động | không | độ dài SFX |
| An toàn nội dung | L-002 có kiểm tra; L-003 chỉ nói với tác nhân (`"check": null`) | không |

## 4. Hai hồ sơ và L-008

- **Hướng dẫn** (hiện hành): tăng cường hình trong giới hạn L-008 (chuyển động nhẹ, tối đa 1 chuyển cảnh đặc biệt,
  2 nhấn, 1 morph mỗi video): SVG chuyển động, nét vẽ hiện dần (không 3D, [ADR 0034](../adr/0034-one-drawn-flow.md)).
- **Viral** (đề xuất, **chưa quyết định**): camera zoom mạnh, rung, speed ramp, chuyển cảnh nối hình, glitch,
  video ngắn hơn, đổi hướng nhanh hơn. Mâu thuẫn L-008, nên chưa làm trong core; cần ADR mới và quyết định của chủ kênh
  (sửa `core/laws.json` là việc "cần chủ kênh").
- Đường clip AI cho lớp 3 chưa có trong pipeline (ảnh raster có cửa `vedee submit`, video clip chưa); cần ADR và chọn
  công cụ.

## 5. Hệ số mức trung bình

Đo ngày 08/12/2026 trên 7 video studio đã dựng (chỉ số tổng hợp, không kèm dữ liệu dự án). "Từ" tính theo chữ trong
lời đọc; trong tiếng Việt gần như mỗi chữ là một âm tiết. Chủ kênh quyết định (08/12/2026) giữ mức trung bình và chỉnh
tiếp trong lúc sản xuất.

| Hệ số | Số đo trên 7 video | Mức trung bình đặt ra | Trạng thái |
|---|---|---|---|
| Tốc độ đọc | 3,9 đến 4,1 từ mỗi giây tính cả quãng nghỉ; 4,1 đến 4,5 chỉ lúc nói | 3,2 đến 5,0 từ mỗi giây tính cả nghỉ | máy kiểm `voice-pace` (đợt 2b) |
| Từ mỗi câu | trung bình 12 đến 18; câu dài nhất 21 đến 26 | Hướng dẫn: câu dài nhất tối đa 28. Viral: tối đa 15 | chưa có máy kiểm; Biên tập trưởng nghiệm thu |
| Độ dài video | 230 đến 320 từ, khoảng 58 đến 78 giây | theo `format.durationSec` của kênh (mặc định 45 đến 90 giây); không đặt số mới | đã có (pha 1 `brief`) |
| Độ dài một cảnh | trung bình 3,6 đến 5,6 giây; dài nhất 5,3 đến 10,2 giây | Hướng dẫn: trung bình tối đa 6, mỗi cảnh tối đa 10. Viral: 3 đến 5, tối đa 5 | chưa có máy kiểm; `cue-gap` (3,5 giây không có gì mới) đang giữ nhịp |
| Chữ trên hình | chưa đo | tối đa 4 từ cho nhãn và chữ nhấn | đề xuất |
| Tiếng động | chưa đo | 0,2 đến 0,35 giây | đề xuất |
| Nhạc thấp hơn giọng | đã là `tolerance` của L-007 | 12 dB | đã có (`voice-over-music`) |
| Âm lượng tổng, đỉnh | -14 LUFS (L-007 `targetLufs`), đỉnh -1 dBFS | mọi video về cùng một mức khi dựng xong (ADR 0021) | đã có |

Số đo đổi hai đề xuất đầu: ban đầu ước 110 đến 130 từ và cảnh 3 đến 5 giây cho phim Hướng dẫn; video thật dài hơn
(230 đến 320 từ, cảnh tới 10 giây), nên mức trung bình theo số đo. Hồ sơ Viral giữ số ngắn hơn (xem mục 4).

Khi điều chỉnh một hệ số đã là máy kiểm, đổi số trong `tolerance` của luật (không gõ cứng trong kiểm tra) và thêm ca
đúng, ca sai vào `core/tests/checks.test.mjs`.
