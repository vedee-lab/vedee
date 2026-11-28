# Hệ thống kỹ thuật hình động

Trạng thái: đề xuất (27/11/2026). Thí điểm P1 bắt đầu sau cổng Q ([roadmap.md](roadmap.md)).

Vedee sẽ thêm kiểu hình "đồ vật của đề tài biến đổi theo lời đọc": hạt gạo đổ vào đĩa rồi tách thành hai hàng, đồng
xu chồng thành cột. Cách làm là một loại cảnh mới, `tableau`. Thử trước trong một dự án; chỉ đưa vào core khi hai thí
điểm đạt cổng. Các quyết định nền: [ADR 0002](adr/0002-tableau-scene.md), [0003](adr/0003-animation-after-quality.md),
[0004](adr/0004-keep-l010-l011.md).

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
đặt hai con số chỉ trên màn hình mà không đọc. Cả hai vi phạm L-010.

## Ràng buộc

| Ràng buộc | Nguồn | Hệ quả cho `tableau` |
|---|---|---|
| Mọi con số trên màn có claim và được đọc, khớp nhau | L-010 `numbers-from-claims`, `numbers-in-text` | Số đếm có nghĩa (`tally`, `accent.count`, `tag.value`) khai báo trong `figures` của catalog; vật trang trí (`count`) không được trùng một số được đọc |
| Chuyển động nhẹ: không nghiêng, cắt dải, nhoè, lắc | L-011 `calm-motion` | Không `swing`, không xoay. Chủ kênh chốt thêm (27/11/2026): thí điểm không nảy |
| Mỗi thứ được gọi tên có hình riêng | L-003 `distinct-art-in-scene` | Hai vật trong `cast` không dùng chung một hình |
| Chữ trên màn chỉ dùng ký tự font kênh có | L-013 `font-glyphs` | Mọi chuỗi chữ trong `props` của `tableau` đều được đọc, như cảnh khác |
| Khung hình là hàm thuần của số khung; không biến đổi 3D; không `<g opacity>` lồng nhau | `CLAUDE.md` | Tư thế tính từ `props`, mốc lời và số khung; mờ bằng opacity CSS của từng vật |
| Dải phụ đề ở y 1250–1420; ô câu hỏi ở y 1470; nhãn chương ở góc trên trái | `core/renderer/chrome.tsx` | Mọi vật nằm trong vùng an toàn x 60–1020, y 200–1180 |
| Phóng (`focus`) tới 2 lần; máy quay trôi suốt cảnh | `core/renderer/vfx.tsx`, `focus.ts` | `tableau` không dùng `focus`, đặt `motion: none` |
| SVG không có `id`, `use`, `style`, `text`, `href` | `checkSvg` trong `core/pipeline/phases.mjs` | Vật chứa vẽ thành hai file thường (`x-back`, `x-front`), không tách lớp trong một file |
| `catalog.json` nằm trong `core/renderer/` | `core/pipeline/stamp.mjs` | Mỗi lần sửa catalog là đổi phần vẽ; gom thay đổi theo mốc |

## Danh mục kỹ thuật

Mã là giá trị dùng trong storyboard và tên module, viết tiếng Anh (quy ước đặt tên trong `glossary.md`).

| Mã | Tên | Nhóm | Trạng thái | Quyết định |
|---|---|---|---|---|
| `hero` | Tiêu bản | Bố cục | Chưa có | P1 |
| `row` | Hàng | Bố cục | Chưa có | P1 |
| `rows` | Hai hoặc ba hàng so sánh | Bố cục | Chưa có | P1 |
| `grid` | Lưới | Bố cục | Có một phần (cảnh `units`) | P1 |
| `pile` | Đống trong vật chứa | Bố cục | Có trong demo | P1 |
| `stack` | Cột xếp bằng vật | Bố cục | Chưa có | P1 |
| `ring`, `stairs`, `equation` | Vòng, bậc thang, phương trình | Bố cục | Chưa có | Để sau |
| `pop` | Bật ra | Di chuyển | Có sẵn (`pop` trong `timing.ts`) | Dùng lại |
| `slide` | Trượt theo cung, không xoay | Di chuyển | Có trong demo | P1 |
| `drop` | Rơi, không nảy | Di chuyển | Có trong demo (có nảy) | P1, bỏ nảy |
| `fade` | Hiện, mờ | Di chuyển | Có sẵn | Dùng lại |
| `recolor` | Đổi màu một phần vật | Di chuyển | Có trong demo | P1, màu theo bảng màu |
| `vanish` | Mất đi, để lại ô nét đứt | Di chuyển | Chưa có | P1 |
| `grow` | Mọc cột | Di chuyển | Có sẵn (cảnh `compare`) | Dùng lại |
| `odometer` | Số lăn | Di chuyển | Đã làm (nhánh `feat/odometer-ghost`) | Gộp ở giai đoạn 0, PR #16 |
| `converge`, `split`, `count-badge` | Thu về tâm, tách và chia, số bám đỉnh cột | Di chuyển | Chưa có | Để sau |
| `swing` | Đung đưa | Di chuyển | Có trong demo | Bỏ (L-011) |
| chuyển cảnh thường | `cut`, `fade`, `zoom`, `push-*`, `wipe`, `iris`, `paper-tear` | Chuyển cảnh | Có sẵn | Dùng lại |
| `carry` | Mang vật sang `tableau` kế tiếp | Chuyển cảnh | Chưa có | G6, có điều kiện |
| `role-change`, `color-bridge` | Vật thành tiêu đề, cầu nối màu | Chuyển cảnh | Chưa có | Để sau |
| kết vòng | Vật mở đầu trở lại ở cuối | Chuyển cảnh | Làm được bằng cảnh có sẵn | Qua prompt, không cần kiểm tra riêng |
| `compare` có bóng ma và nhãn % | Cột kỳ trước nét đứt, nhãn tăng/giảm | Biểu đồ | Đã làm (nhánh `feat/odometer-ghost`) | Gộp ở giai đoạn 0, PR #16 |
| `pile-ghost`, `object-bars`, `share-recolor`, `unit-rows` | Biểu đồ ghép sẵn | Biểu đồ | Chưa có | Để sau: khi có kịch bản cần |
| `check-grid`, `price-stairs`, `split-grid` | Biểu đồ ghép sẵn | Biểu đồ | Chưa có | Để sau |
| `spotlight` | Quầng sáng | Nhấn | Có sẵn (hiệu ứng phủ) | Dùng lại |
| `strike` | Gạch bỏ | Nhấn | Có sẵn (nhấn chữ) | Dùng lại |
| `badge`, `bracket` | Huy hiệu, ngoặc nhóm | Nhấn | Chưa có | Để sau |

## Thiết kế `tableau`

### Dữ liệu

Mọi thứ nằm trong `props` của cảnh. Vì vậy schema storyboard không đổi (`propsJson` đã chở được), và các bộ duyệt
`props` sẵn có vẫn chạy: mốc lời, tên hình, L-010, tiếng động, danh sách hình cho đạo diễn.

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
- Màu lấy từ `C` của theme (`core/renderer/theme.ts`); không viết mã màu cứng.
- Hạt giống ngẫu nhiên dùng `seedOf` (`core/renderer/marks.tsx`), tính từ mã cảnh, tên vật và số thứ tự.
- Mốc lấy bằng `useScene().cue` (`core/renderer/timing.ts`), không dùng bảng khung cố định.

### Hình

- Vật trong `cast` là SVG vector; hình raster không dùng được vì bị vẽ thành thẻ có viền.
- Vật chứa vẽ thành hai hình: `<tên>-back` (lòng và miệng sau) và `<tên>-front` (thân và miệng trước).
- `artUsage` trong `phases.mjs` thêm một dòng cho Họa sĩ: vật của `tableau`, rộng khoảng N điểm ảnh, tối đa K bản,
  canh giữa, đứng trên đường đáy, một khối rõ, không vẽ nền hay bóng.

### Tiếng động

Mỗi bước một tiếng, đặt ở khung vật dừng lại, chọn từ bộ có sẵn (`pop`, `tick`, `whoosh`, `stamp`, `ding`). Giữ giới hạn
hiện có trong `core/renderer/sound.tsx`: tối đa 8 tiếng mỗi cảnh, cách nhau ít nhất 5 khung, nằm trong độ dài cảnh.

### Kiểm tra

`checkTableau` chỉ chạy với cảnh `tableau`, nên 4 video cũ không bị ảnh hưởng. Nó nằm trong `checkStoryboard`
(`core/pipeline/phases.mjs`) và bắt các lỗi sau:

- `who` không có trong `cast`; hai vật dùng chung một hình (L-003);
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

`frames()` (`core/cli/vedee.mjs`) cắt thêm một khung cho mỗi bước của `tableau`: ở mốc lời, cộng số khung của kiểu di
chuyển, cộng 2. Prompt nghiệm thu của đạo diễn thêm một đoạn: vật có giữ nguyên qua các bước không, và từng bước có
đọc được không.

## Chạy thử

| # | Câu hỏi | Kết quả |
|---|---|---|
| S1 | 40–60 vật có độ mờ có làm Chrome tách lớp vẽ không? Đổi màu bằng sửa markup hay bằng filter? | Chưa chạy |
| S2 | Đưa `props` của `tableau` vào storyboard một dự án thế nào mà không phá file khoá? Hướng thử: Dựng cảnh viết sau pha `storyboard`, ghi lý do vào `work/`; `vedee check` ở chế độ không chặt nhận kiểu cảnh của dự án | Chưa chạy |
| S3 | Một cảnh `tableau` 600 khung render mất bao lâu ở 4 luồng? | Chưa chạy |

## Thí điểm (P1)

1. Đề tài lấy từ `plan/calendar.json`: cơm tấm hoặc nước mắm. Kịch bản đã duyệt phải có ít nhất 2 con số không phải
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
- Chủ kênh nói rõ chương `tableau` hay hơn các chương dùng mẫu cảnh.
- Sau khi đăng, giữ chân ở đoạn `tableau` không kém đoạn dùng mẫu cảnh ([metrics.md](metrics.md)). Chỉ áp khi 0b mở lại
  (0b hoãn từ 28/11/2026); trong lúc hoãn, cổng dựa vào các điều kiện còn lại.

**Luật dừng:** nếu hai thí điểm (P1, P2) không cải thiện được đánh giá của chủ kênh hay số giữ chân (khi đã có), dừng ở mức cảnh
riêng của dự án, không đưa vào core.

## Đưa vào core (G)

Mỗi bước một pull request có test riêng; mỗi bước đổi phần vẽ nâng `core/VERSION`; chỉ gắn một tag ở cuối.

| Bước | Việc | Xong khi |
|---|---|---|
| G1 | `core/renderer/schedule.mjs` thuần (`buildSchedule`, `findCue`, `norm`); CLI bỏ bản sao trong `vedee.mjs` | Test node cho lịch giống hệt trên fixtures và 4 timeline của studio |
| G2 | `core/renderer/actors/plan.mjs` thuần: `layoutSlots`, `planTableau`, `settledFrames`, `boxesAt`, `soundEvents` | Test node: kết quả không đổi khi chạy lại; mọi vị trí trong vùng an toàn với 1 đến 40 vật |
| G3 | `core/renderer/scenes/tableau.tsx`; catalog (`tableau`, `tableauLayouts`, `tableauMoves`) đi qua `loadCatalog`; `checkTableau`; bắt buộc hình vector; `artUsage`; một ý trong prompt storyboard | Ca phải hỏng và phải qua trong `checks.test.mjs`; ca `Tableau` và `TableauCrowd` (40 vật) trong `test:render` không tách lớp |
| G4 | Tiếng động theo bước; dải khung theo bước (nếu Q chưa làm); đoạn prompt nghiệm thu; một cảnh `tableau` trong fixture e2e | `test:e2e` xanh |
| G5 | Kiểm tra thời gian trong `vedee check` sau khi có giọng | Test trên timeline giả |
| G6 | `carry` giữa hai `tableau` liền nhau, ép `cut`, máy quay `none` (có điều kiện, xem roadmap.md) | Khung cuối cảnh trước trùng khung đầu cảnh sau (md5) |

Cùng pull request cuối: cập nhật bảng 10 lớp trong `blueprint.md`, `README.md` và `glossary.md`.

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
