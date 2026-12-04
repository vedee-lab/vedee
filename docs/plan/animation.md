# Hệ thống kỹ thuật hình động

Trạng thái: đã duyệt (28/11/2026, chủ kênh, cùng [ADR 0002](../adr/0002-tableau-scene.md)). Thí điểm P1 bắt đầu sau cổng Q
([roadmap.md](roadmap.md)).

Vedee sẽ thêm kiểu hình "đồ vật của đề tài biến đổi theo lời đọc": hạt gạo đổ vào đĩa rồi tách thành hai hàng, đồng
xu chồng thành cột. Cách làm là một loại cảnh mới, `tableau`. Thử trước trong một dự án; chỉ đưa vào core khi hai thí
điểm đạt cổng. Các quyết định nền: [ADR 0002](../adr/0002-tableau-scene.md), [0003](../adr/0003-animation-after-quality.md),
[0004](../adr/0004-keep-l010-l011.md).

## Nguồn

Phân tích ngày 27/11/2026 một video giải thích số liệu trên TikTok (GoSeller, chi tiêu cho thú cưng, 72,5 giây). Năm
điều đáng học:

1. **Biểu đồ làm bằng đồ vật của đề tài**: hạt thức ăn, đồng xu, thùng hàng thay cho trục và cột trơn.
2. **Vật sống qua nhiều bước**: bát và hạt đổi bố cục theo lời đọc thay vì cắt sang cảnh mới; cả video chỉ có 1 điểm
   cắt cảnh.
3. **Một quy ước màu dùng suốt video**: xám hoặc nét đứt là kỳ trước, xanh là tăng, đỏ là giảm, vàng là tiền.
4. **Nhịp dày**: khoảng 43 lần đổi hình trong 72,5 giây.
5. **Mỗi lúc một điểm nhìn**: quầng sáng sau vật chính, mọi thứ khác mờ đi.

Video mẫu cũng làm hai điều Vedee không làm: đọc số đã làm tròn ("gần 45%") trong khi màn hình ghi số chính xác, và
đặt hai con số chỉ trên màn hình mà không đọc. Cả hai vi phạm L-002.

## Ràng buộc

| Ràng buộc | Nguồn | Hệ quả cho `tableau` |
|---|---|---|
| Mọi con số trên màn có claim và được đọc, khớp nhau | L-002 `numbers-from-claims`, `numbers-in-text` | Số đếm có nghĩa (`tally`, `accent.count`, `tag.value`) khai báo trong `figures` của catalog; vật trang trí (`count`) không được trùng một số được đọc |
| Chuyển động nhẹ: không nghiêng, cắt dải, nhoè, lắc | L-008 `calm-motion` | Không `swing`, không xoay. Chủ kênh chốt thêm (27/11/2026): thí điểm không nảy. Từ giai đoạn D cho đà theo nhẹ (`follow-through`, mục "Sau G") |
| Mỗi thứ được gọi tên có hình riêng | L-009 `distinct-art-in-scene` | Hai vật trong `cast` không dùng chung một hình |
| Chữ trên màn chỉ dùng ký tự font kênh có | L-004 `font-glyphs` | Mọi chuỗi chữ trong `props` của `tableau` đều được đọc, như cảnh khác |
| Khung hình là hàm thuần của số khung; không biến đổi 3D; không `<g opacity>` lồng nhau | `CLAUDE.md` | Tư thế tính từ `props`, mốc lời và số khung; mờ bằng opacity CSS của từng vật |
| Dải phụ đề ở y 1250–1420; ô câu hỏi ở y 1470; nhãn chương ở góc trên trái | `core/renderer/chrome.tsx` | Mọi vật nằm trong vùng an toàn x 60–1020, y 200–1180 |
| Phóng (`focus`) tới 2 lần; máy quay trôi suốt cảnh | `core/renderer/vfx.tsx`, `focus.ts` | `tableau` không dùng `focus`, đặt `motion: none` |
| SVG không có `id`, `use`, `style`, `text`, `href` | `checkSvg` trong `core/pipeline/phases.mjs` | Vật chứa vẽ thành hai file thường (`x-back`, `x-front`), không tách lớp trong một file |
| Mô tả cảnh cho prompt ở `core/pipeline/scene-catalog.json`; renderer chỉ giữ `transitionFrames` và `paperShade` (`core/renderer/shared.json`) (O6) | `core/pipeline/stamp.mjs`, `version.test.mjs` | Sửa mô tả hay schema của cảnh không đổi phần vẽ; đổi số khung chuyển cảnh hay màu giấy thì vẫn nâng `core/VERSION` |

## Danh mục kỹ thuật

Mã là giá trị dùng trong storyboard và tên module, viết tiếng Anh (quy ước đặt tên trong `glossary.md`).

Chỉ ghi kỹ thuật có sẵn hoặc làm ở P1. Các kỹ thuật khác (vòng, bậc thang, biểu đồ ghép sẵn, huy hiệu, mang vật qua
ranh giới cảnh `carry`, đung đưa) đã bỏ (chủ kênh, 28/11/2026): làm lại từ đầu khi một kịch bản đã duyệt thật sự cần.

| Mã | Tên | Nhóm | Trạng thái | Quyết định |
|---|---|---|---|---|
| `hero` | Tiêu bản | Bố cục | Chưa có | P1 |
| `row` | Hàng | Bố cục | Chưa có | P1 |
| `rows` | Hai hoặc ba hàng so sánh | Bố cục | Chưa có | P1 |
| `grid` | Lưới | Bố cục | Có một phần (cảnh `units`) | P1 |
| `pile` | Đống trong vật chứa | Bố cục | Có trong demo | P1 |
| `stack` | Cột xếp bằng vật | Bố cục | Chưa có | P1 |
| `pop` | Bật ra | Di chuyển | Có sẵn (`pop` trong `timing.ts`) | Dùng lại |
| `slide` | Trượt theo cung, không xoay | Di chuyển | Có trong demo | P1 |
| `drop` | Rơi, không nảy | Di chuyển | Có trong demo (có nảy) | P1, bỏ nảy |
| `fade` | Hiện, mờ | Di chuyển | Có sẵn | Dùng lại |
| `recolor` | Đổi màu một phần vật | Di chuyển | Có trong demo | P1, màu theo bảng màu |
| `vanish` | Mất đi, để lại ô nét đứt | Di chuyển | Chưa có | P1 |
| `grow` | Mọc cột | Di chuyển | Có sẵn (cảnh `compare`) | Dùng lại |
| `odometer` | Số lăn | Di chuyển | Có sẵn (PR #16) | Dùng lại |
| chuyển cảnh thường | `cut`, `fade`, `zoom`, `push-*`, `wipe`, `iris`, `paper-tear` | Chuyển cảnh | Có sẵn | Dùng lại |
| kết vòng | Vật mở đầu trở lại ở cuối | Chuyển cảnh | Làm được bằng cảnh có sẵn | Qua prompt, không cần kiểm tra riêng |
| `compare` có bóng ma và nhãn % | Cột kỳ trước nét đứt, nhãn tăng/giảm | Biểu đồ | Có sẵn (PR #16) | Dùng lại |
| `spotlight` | Quầng sáng | Nhấn | Có sẵn (hiệu ứng phủ) | Dùng lại |
| `strike` | Gạch bỏ | Nhấn | Có sẵn (nhấn chữ) | Dùng lại |

## Thiết kế `tableau`

### Dữ liệu

Mọi thứ nằm trong `props` của cảnh. Vì vậy schema storyboard không đổi (`propsJson` đã chở được), và các bộ duyệt
`props` sẵn có vẫn chạy: mốc lời, tên hình, L-002, tiếng động, danh sách hình cho đạo diễn.

```json
{
  "id": "c03-s1",
  "type": "tableau",
  "beats": ["c03-b1", "c03-b2", "c03-b3"],
  "props": {
    "title": "Một đĩa cơm tấm",
    "cast": [
      { "name": "plate", "art": "com-tam-plate" },
      { "name": "grain", "token": "pellet", "count": 24 },
      { "name": "broken", "token": "pellet", "tally": 40, "claim": "c5" }
    ],
    "steps": [
      { "at": "mỗi đĩa", "who": ["plate"], "layout": "hero", "move": "pop" },
      { "at": "hạt gạo", "who": ["grain"], "layout": "pile", "in": "plate", "move": "drop" },
      { "at": "gạo tấm", "who": ["grain"], "layout": "rows", "split": 10, "move": "slide",
        "accent": { "count": 14, "claim": "c5" }, "labels": ["Hạt nguyên", "Hạt vỡ"] }
    ]
  }
}
```

- **`cast`**: các vật trong cảnh. `art` là tên hình do Họa sĩ vẽ. `token` là hình vẽ bằng code (`pellet`, `coin`,
  `block`, `person`, `dot`). `count` là số vật để trang trí; `tally` là một con số đếm có nghĩa, kèm `claim`.
- **`steps`**: mỗi bước gắn với một cụm từ trong lời đọc (`at`); `who` là vật nào; `layout` và `move` lấy từ danh mục.
- Cảnh `tableau` nằm trong một chương, như mọi cảnh khác.

### Bố cục và di chuyển của thí điểm

| Bố cục | Vật tối đa (đề xuất, chốt sau S1) |
|---|---|
| `hero` | 3 |
| `row` | 14 |
| `rows` | 2–3 hàng, 14 mỗi hàng |
| `grid` | 40 |
| `pile` | 24 |
| `stack` | 20 |

Di chuyển: `pop`, `slide`, `drop` (không nảy), `fade`, `recolor`, `vanish`. Mọi di chuyển dùng đường cong của chất
chuyển động (`feel`) của dự án, ngoại trừ `drop` luôn dừng không nảy.

### Vẽ

- Mỗi vật là một `div` tự định vị: dịch và co giãn 2D, không xoay; opacity CSS trên chính vật đó.
- Thứ tự lớp: phần sau vật chứa → vật nằm trong → phần trước vật chứa → vật tự do → nhãn → tiêu đề. Vật đổi lớp khi
  nó qua miệng vật chứa, không phải lúc bắt đầu di chuyển.
- Mọi vị trí kẹp trong vùng an toàn; bố cục quá chật thì thu nhỏ vật.
- Màu lấy từ `C` của theme (`core/renderer/theme.ts`); không viết mã màu cứng. Hai vai màu "kỳ trước" và "tiền" khai
  báo trong `5-direction.json` của dự án thí điểm; chỉ vào `channel-defaults` ở G nếu thí điểm đạt (O5, chủ kênh,
  28/11/2026).
- Hạt giống ngẫu nhiên dùng `seedOf` (`core/renderer/marks.tsx`), tính từ mã cảnh, tên vật và số thứ tự.
- Mốc lấy bằng `useScene().cue` (`core/renderer/timing.ts`), không dùng bảng khung cố định.

### Hợp đồng `data-box`

Mọi chữ, hình và trang trí một cảnh vẽ đều mang `data-box`, để cảnh dự án (chỉ import `@vedee/core`) vẫn vào được kiểm
tra bố cục: `Layout` (`core/renderer/layout.tsx`) dựng cảnh một mình ở một khung và báo hộp của từng phần tử có
`data-box`. Không cần export gì thêm; đây là thuộc tính trên phần tử. Chốt 28/11/2026 (điều phối, sau rà `kit.ts`,
[kit-audit.md](../archive/kit-audit.md)).

| `data-box` | Phần tử | Tên đi kèm | Kiểm tra |
|---|---|---|---|
| `text` | Chữ: tiêu đề, nhãn, con dấu, số | `data-role` (`title`, `label`, `stamp`, `figure`); `data-path` = đường dẫn của chữ trong `props` của cảnh (`title`, `chips.1.text`), bắt buộc khi chữ có nét nhấn | Trong khung và vùng an toàn, không bị cắt, cỡ chữ, tương phản, không bị hình hay phông cảnh đè |
| `art` | Một minh hoạ | `data-name` = tên hình đã đăng ký | Trong khung, không đè chữ |
| `decor` | Trang trí (lấp lánh, tia): nhiều mảnh thì mỗi mảnh con được đo riêng | `data-name` | Trong khung |
| `mark` | Nét nhấn trên chữ (`vòng`, gạch chân...) | `data-name` = `circle`, `underline`, `highlight`, `strike` hoặc `box`; `data-for` = đường dẫn của chữ được nhấn | Chỉ kiểm mép khung và không được đè chữ khác (L-005); bỏ qua chữ của chính nó |

Trạng thái code: cả bốn loại đã chạy (#61): `layout.tsx` đọc `data-for` của `mark` và `data-path` của chữ, và `Marked`
(`core/renderer/marks.tsx`) tự gắn `data-box="mark"` cho nét nhấn do renderer vẽ. Tên gọi trong cột "Tên đi kèm" lấy theo
`layout.tsx`.

### Hình

- Vật trong `cast` là SVG vector; hình raster không dùng được vì bị vẽ thành thẻ có viền.
- Vật chứa vẽ thành hai hình: `<tên>-back` (lòng và miệng sau) và `<tên>-front` (thân và miệng trước).
- **Hợp đồng vật chứa (B5p, kiểm `container-pair`)**: một mục của `cast` đánh dấu `container: true` có `art` là tên
  gốc (ví dụ `jar`); Họa sĩ phải vẽ cả `jar-back` lẫn `jar-front` (trong `newArt` hoặc hình dùng chung). Thiếu một nửa,
  hoặc mục không có `art`, thì `checkStoryboard` báo lỗi `[check container-pair]`. Tên gốc `jar` tự nó không cần có hình.
  Hai nửa cùng khung 400×400, cùng vị trí và độ rộng để khớp nhau. Check có trong `CHECK_SINCE`, nên dự án làm trước
  ngày 28/11/2026 chỉ bị cảnh báo.
- `artUsage` trong `phases.mjs` thêm cho Họa sĩ: vật của `tableau` rộng khoảng 260 điểm ảnh, canh giữa, đứng trên
  đường đáy, một khối rõ, không vẽ nền hay bóng; với vật chứa, hình nào là `-back` (chỉ lòng và miệng sau, để trống)
  và hình nào là `-front` (chỉ thân và miệng trước, che phần dưới của vật bên trong). Đây là văn bản `usedIn` của từng
  hình, không vào vân tay (I3).

### Tiếng động

Mỗi bước một tiếng, đặt ở khung vật dừng lại, chọn từ bộ có sẵn (`pop`, `tick`, `whoosh`, `stamp`, `ding`). Giữ giới hạn
hiện có trong `core/renderer/sound.tsx`: tối đa 8 tiếng mỗi cảnh, cách nhau ít nhất 5 khung, nằm trong độ dài cảnh.

### Kiểm tra

`checkTableau` chỉ chạy với cảnh `tableau`, nên 4 video cũ không bị ảnh hưởng. Nó nằm trong `checkStoryboard`
(`core/pipeline/phases.mjs`) và bắt các lỗi sau:

- `who` không có trong `cast`; hai vật dùng chung một hình (L-009);
- vượt số vật tối đa của bố cục, hoặc quá 40 vật trên màn cùng lúc;
- một vật có cả `count` lẫn `tally`; `count` trùng một số được đọc trong cảnh;
- `accent.count` lớn hơn số vật đang hiện;
- nhãn chữ có chữ số (số phải đi qua `tally` hoặc `tag`);
- mốc các bước không theo thứ tự lời đọc, hoặc hai bước cách nhau dưới 3 từ;
- cảnh có `focus`, hoặc `motion` khác `none`;
- vật nằm ngoài vùng an toàn.

Sau khi có giọng đọc, `vedee check` kiểm thêm hai điều: mỗi bước dừng xong trước mốc kế tiếp, và cảnh đủ dài cho mọi
bước.

### Duyệt chuyển động

Đạo diễn là mô hình chỉ đọc ảnh, nên chuyển động phải hiện ra trong ảnh tĩnh. Dải khung của Q+2 chỉ có các khung
đã dừng; P0b (làm trước P1, không đụng renderer) thêm vào `frames()` (`core/cli/vedee.mjs`):

- 4 khung đều nhau dọc theo mỗi lần di chuyển mà bộ đo bố cục ghi (`work/layout.json`), cắt từ MP4;
- một ảnh chồng mờ (onion skin) cho mỗi lần di chuyển: các khung đó ghép bằng ffmpeg, khung sau đậm hơn, để thấy
  đường đi và nhịp trong một ảnh.

Prompt nghiệm thu của đạo diễn thêm một đoạn: vật có giữ nguyên qua các bước không, đường đi có êm không, và từng
bước có đọc được không.

## Chạy thử

| # | Câu hỏi | Kết quả |
|---|---|---|
| S1 | 40–60 vật có độ mờ có làm Chrome tách lớp vẽ không? Đổi màu bằng sửa markup hay bằng filter? | Xong (28/11/2026). 40 và 60 vật, mỗi vật một `div` có opacity CSS và phép co giãn 2D, bên trong là SVG có `fill-opacity`: 0 lớp vẽ thừa ở 7 khung, mỗi khung ra giống hệt khi render lại và khi render song song 4 luồng. Đổi màu bằng sửa markup (`interpolateColors` trên `fill`) và bằng `filter: grayscale() brightness()` đều đạt. Chọn sửa markup: màu lấy thẳng từ bảng màu, filter chỉ làm xám và sáng lên chứ không ra đúng màu "kỳ trước" của dự án |
| S2 | Đưa `props` của `tableau` vào storyboard một dự án thế nào mà không phá file khoá? | Xong (28/11/2026), thử trên bản sao bánh mì. Sửa tay `6-storyboard.json` thì `vedee check` qua (chế độ không chặt bỏ qua kiểu cảnh lạ), file khoá không đổi, render bị coi là cũ vì "6-storyboard.json, project code". Ba chỗ hỏng: (1) `props` của `tableau` không được kiểm (không có schema, `checkFigures` không thấy số đếm, tên hình sai lọt qua); (2) đạo diễn trả cảnh thì pha storyboard chạy lại ở chế độ chặt và từ chối `tableau`; (3) đổi kịch bản hay định hướng thì storyboard làm lại, mất cảnh `tableau` mà không báo. Cách chữa tối thiểu, không đụng renderer: `loadCatalog` đọc thêm `projects/<id>/catalog.json` (chỉ nhận tên core và kênh chưa dùng, `map` vẫn của core). Đã thử: check bắt được props sai và số đếm không có claim (L-002), chế độ chặt nhận `tableau`. `vedee lock` không phải đường cho việc này. Sau P1 cơm tấm (28/11) điểm (2) lộ thêm lỗi: pha storyboard viết lại cả storyboard, nên cảnh không bị trả (c01-s1, c03-s2, c06-s1, c02-s1) cũng bị đổi. Nay (P-SCOPED-REDO) pha giữ nguyên từng byte mọi cảnh không bị trả, kể cả cảnh `tableau` làm tay; chỉ cảnh bị trả (và cảnh tách ra từ chúng) lấy từ mô hình |
| S3 | Một cảnh `tableau` 600 khung render mất bao lâu ở 4 luồng? | Xong (28/11/2026), máy 4 nhân. 60 vật, 600 khung: khoảng 19 ms mỗi khung (11,4 giây, không tính 1,6 giây khởi động). Cảnh có sẵn trên cùng máy: `Journey` 16 ms, `Units` 18 ms mỗi khung. Một chương `tableau` chừng 20 giây làm cả video chậm thêm dưới 5%, trong ngưỡng 20% của cổng P1 |

## Thí điểm (P1)

1. Đề tài do Chiến lược đề xuất từ `plan/calendar.json` (chủ kênh, 28/11/2026); chủ kênh chọn góc kể ở cổng 1. Kịch bản đã duyệt phải có ít nhất 2 con số không phải
   năm, có nguồn.
2. Cảnh nằm trong dự án: `projects/<id>/scenes/tableau.tsx`, đăng ký trong `projects/<id>/index.tsx`. Chỉ dùng API
   công khai `@vedee/core` (`core/renderer/kit.ts`). Chỉ dấu vân tay "project code" của dự án đó đổi; core không đổi
   phiên bản.
3. Code chuyển từ `core/tests/demo-actors.tsx` (nhánh `spike/actors-demo`), kèm sửa các lỗi đã biết: đè phụ đề, đung
   đưa, nảy, đổi lớp sai lúc, màu viết cứng, bảng khung cố định.
4. Một chương dùng `tableau`, tối đa 6 kỹ thuật; phần mở đầu và kết thúc dùng các cảnh sẵn có.

### Cổng thí điểm

P1 đạt khi đủ tất cả:

- Đạo diễn nhận trong tối đa 2 lượt, 0 lỗi chặn và 0 lỗi `code` trong cảnh `tableau`.
- Kiểm tra bố cục của Q1 phủ mọi bước, 0 chỗ chồng lấn.
- Render hai lần ra cùng file.
- Thời gian render tăng không quá 20%.
- Chủ kênh chọn chương `tableau` trong so sánh mù: hai đoạn khoảng 20 giây không ghi tên (chương `tableau` và một
  chương dùng mẫu cảnh của cùng video), chấm 1–5 theo năm câu: xem một lần có nói lại được con số hay phép so sánh;
  hình có nói đúng điều lời nói; có muốn xem tiếp; có chỗ nào trông hỏng; tắt tiếng có đoán được đề tài. Đạt khi
  thắng từ 4/5 câu hoặc tổng hơn từ 3 điểm. Làm ngay trong cổng video, ghi vào `work/p1-verdict.json`.

**Luật dừng:** nếu hai thí điểm (P1, P2) không cải thiện được đánh giá của chủ kênh, dừng ở mức cảnh
riêng của dự án, không đưa vào core.

## Đưa vào core (G)

Mỗi bước một pull request có test riêng; mỗi bước đổi phần vẽ nâng `core/VERSION`; chỉ gắn một tag ở cuối.

| Bước | Việc | Xong khi |
|---|---|---|
| G1 | `core/renderer/schedule.mjs` thuần (phần O6 đã làm ở làn R trước tag mốc Q) (`buildSchedule`, `findCue`, `norm`); CLI bỏ bản sao trong `vedee.mjs` | Test node cho lịch giống hệt trên fixtures và 4 timeline của studio |
| G2 | `core/renderer/actors/plan.mjs` thuần: `layoutSlots`, `planTableau`, `settledFrames`, `boxesAt`, `soundEvents` | Test node: kết quả không đổi khi chạy lại; mọi vị trí trong vùng an toàn với 1 đến 40 vật |
| G3 | `core/renderer/scenes/tableau.tsx`; catalog (`tableau`, `tableauLayouts`, `tableauMoves`) đi qua `loadCatalog`; `checkTableau`; bắt buộc hình vector; `artUsage`; một ý trong prompt storyboard | Ca phải hỏng và phải qua trong `checks.test.mjs`; ca `Tableau` và `TableauCrowd` (40 vật) trong `test:render` không tách lớp |
| G4 | Tiếng động theo bước; dải khung theo bước (nếu Q chưa làm); đoạn prompt nghiệm thu; một cảnh `tableau` trong fixture e2e | `test:e2e` xanh. Xong (đợt lean-3): `stepSounds`, cảnh `c06-s1` của mẫu thử, đoạn trong prompt nghiệm thu; dải khung theo bước đã có từ Q+2 |
| G5 | Kiểm tra thời gian trong `vedee check` sau khi có giọng | Test trên timeline giả. Xong (đợt lean-3): `checkTableauTiming`, `core/tests/tableau-timing.test.mjs` |

Cùng pull request cuối: cập nhật bảng 10 lớp trong `blueprint.md`, `README.md` và `glossary.md`.

## Sau G: chiều sâu và hoạt hình

Gói này làm ở giai đoạn D ([roadmap.md](roadmap.md)), sau khi `tableau` vào core. Nó cho hình có chiều sâu và chuyển
động có sức sống mà không phá các ràng buộc ở trên. Không thuộc gói: hoạt hình có nhân vật (ADR riêng, sau G); biến hình trong `tableau` (`tableau-morph`, đã bỏ 28/11/2026); các
kỹ thuật đã bỏ ở mục "Danh mục kỹ thuật". Chồng lấn theo lớp (`x-back`, `x-front`), lệch nhịp đám đông và tiếng
động theo bước đã nằm trong P1, G2 và G4, không lặp lại ở đây.

Ràng buộc chung cho cả gói: chỉ dịch và co giãn 2D (không `translateZ`, không `perspective`), không xoay, không blur,
không `opacity` trên `<g>` lồng nhau, màu lấy từ `C` của theme, mọi giá trị là hàm thuần của số khung. Mỗi mục thêm
một ca vào `test:render` (ra cùng khung, không tách lớp vẽ) và đi qua kiểm tra bố cục L-005.

| Mã | Tên | Cách làm | Ràng buộc chạm tới | Kiểm bằng | Độ khó |
|---|---|---|---|---|---|
| `parallax` | Thị sai | 2–3 lớp (phông cảnh, cảnh, tiền cảnh), mỗi lớp dịch 2D theo hệ số riêng của máy quay trôi (`vfx.tsx`). Chỉ ở cảnh có máy quay; `tableau` vẫn `motion: none` | L-008 (biên độ nhỏ), vùng an toàn, đổi hình mọi video có máy quay | `test:render`; kiểm tra bố cục ở đầu và cuối cảnh | 3 |
| `depth-tint` | Phối cảnh bằng tỉ lệ và màu | Vật xa nhỏ hơn và pha về màu nền; mức pha tính từ `C`, không viết mã màu cứng | L-004 không chạm; tương phản chữ vẫn đạt | Kiểm tra tương phản có sẵn; ca thử màu pha nằm trong bảng màu | 2 |
| `cast-shadow` | Bóng và ánh sáng | Bóng và vùng sáng là hình SVG phẳng (elip, đa giác, gradient), không `box-shadow` CSS, không blur. Cách vẽ theo kết quả Q+4 khi gộp | Tất định (Q+4), không `<g opacity>` lồng | `test:render` trên Ubuntu và Windows | 3 |
| `follow-through` | Đà theo | Khi vật dừng, easing vượt tối đa 3% quãng đường một lần rồi về, không lặp. Chủ kênh chốt không tính là nảy (28/11/2026) | L-008 `calm-motion`: kiểm tra mới chặn vượt quá 3% hay vượt hơn một lần | Ca phải qua và phải hỏng trong `checks.test.mjs` | 2 |
| `ambient` | Chuyển động phụ | Hơi nước, khói, ánh lấp lánh: đổi hình dạng, vị trí hay độ mờ CSS theo chu kỳ, tính từ `seedOf`. Không xoay, không lăn | L-008 (nhỏ, chậm); L-005 (đồ trang trí không chạm chữ) | Kiểm tra bố cục; `vedee metrics` đếm | 3 |

Duyệt cả gói cần Đạo diễn thấy được chuyển động; công cụ đó làm trước P1 (P0b ở roadmap.md, mục "Duyệt chuyển
động" ở trên).

## Thư viện chuyển động (D)

Chủ kênh duyệt tám hiệu ứng ngày 29/11/2026; mã nằm ở `core/renderer/fx/` (toán thuần ở `motion.ts`, thành phần vẽ ở các
file cạnh nó) và xuất qua `@vedee/core` (`core/renderer/kit.ts`). Bảng `MOTION_PRESETS` liệt kê từng preset kèm mô tả.
Mọi giá trị là hàm thuần của số khung (hoặc của hạt giống `seedOf`), chỉ dịch và co giãn 2D, không `opacity` trên `<g>`.
Con số do luật đặt đọc từ `tolerance` của L-008 (`core/laws.json`), thiếu trường thì báo lỗi, không có giá trị dự phòng;
các số còn lại là hằng số vẽ, đặt tên trong `motion.ts`.

| Preset | Tên trong kit | Đọc từ `tolerance` L-008 |
|---|---|---|
| `follow-through` đà theo | `followThrough`, `followThroughTo` | `overshoot` (0,03): vượt tối đa một lần, về chỗ nghỉ ở cuối |
| `depth-tint` chiều sâu | `DepthTint`, `useDepthTint`, `depthTint`, `depthScale` | không |
| `ambient` chuyển động phụ | `Steam`, `Smoke`, `Sparkle`, `breathe` | không (nhỏ, chậm, theo hạt giống) |
| `cast-shadow` bóng | `CastShadow`, `LongShadow`, `sunLean` | không (hình phẳng, không blur) |
| `parallax` thị sai | `ParallaxLayer`, `parallaxCamera`, `parallaxView` | `cameraScale` (0,05): không lớp nào dịch hay phóng quá mức này của khung; chủ kênh nhận thị sai với điều kiện đó |
| `anticipation-squash` chuẩn bị, co giãn | `anticipate`, `dropAndLand`, `SquashStretch` | không (lùi 2%, giãn 6%, ép 4%, không nảy) |
| `impact-puff` bụi chạm đất | `Puff`, `impactPuff` | không |
| `trail-follow` chuỗi bám theo | `Trail`, `trailBeads`, `trailPath` | không |
| `water-reflection` bóng nước | `Reflection`, `mirrorTransform`, `rippleShift` | không |

Kiểm: `core/tests/motion.test.mjs` (toán thuần: không vượt `overshoot`, thị sai không vượt `cameraScale`, hạt giống lặp lại
đúng, tint 0 là màu và 1 là màu giấy) và tám ca `Fx*` trong `test:render` (`core/tests/fx-*.tsx`).

## Mã liên quan

| Chỗ | Vai trò |
|---|---|
| `core/renderer/Video.tsx` | Ghép cảnh, chuyển cảnh, máy quay theo từng cảnh |
| `core/renderer/timing.ts` | `buildSchedule`, `findCue`, `pop`, `ease` |
| `core/renderer/gsap/units.tsx` | Lưới vật vẽ bằng code, gần nhất với `grid` |
| `core/renderer/registry.tsx` | Đăng ký và vẽ hình theo tên |
| `core/renderer/sound.tsx` | Tiếng động theo mốc |
| `core/renderer/chrome.tsx` | Phụ đề, ô câu hỏi, nhãn chương (vùng cấm) |
| `core/pipeline/phases.mjs` | `checkStoryboard`, `checkFigures`, `loadCatalog`, prompt storyboard, `artUsage` |
| `core/cli/vedee.mjs` | `frames()`, `check()`, dấu vân tay dự án |
| `core/tests/render-determinism.mjs` | Kiểm render lặp lại và lớp vẽ |
