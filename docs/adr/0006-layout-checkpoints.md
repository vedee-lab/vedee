# 0006. Điểm kiểm tra bố cục suy từ các hàm thời gian của renderer

Trạng thái: đã duyệt (28/11/2026, chủ kênh)
Ngày: 28/11/2026

## Bối cảnh

Q1 ([host-mode.md](../plan/host-mode.md) mục 5) cho renderer xuất hộp bao của chữ, hình và đồ trang trí, rồi kiểm tra
tất định: chữ không bị đè, không chạm mép, tiêu đề không ngắt dòng ngoài ý. Q+1 ([roadmap.md](../plan/roadmap.md)) đòi
chốt trước: đo ở **những khung nào** của mỗi cảnh. Một khung "đã dừng" ở cuối cảnh là không đủ:

- Thành phần hiện theo mốc lời nối tiếp nhau. Một nhãn có thể bị một hình đè lúc hình vừa hiện, rồi hình dời đi; hoặc
  nhãn hiện sát lúc cắt cảnh và không bao giờ đứng yên.
- Có thành phần đi ngang khung: người đi trong `journey`, đường đi trong `map`, hình biến trong `morph`, nhãn
  `from.label` của `morph` mờ dần. Ở khung cuối chúng đã ở chỗ khác.
- Thí điểm `tableau` (cổng P1, [animation.md](../plan/animation.md)) đòi "kiểm tra bố cục của Q1 phủ mọi bước".

Ràng buộc:

- Mọi thời điểm trong cảnh đã là hàm thuần của mốc lời và hằng số. Có hai loại:
  - thời điểm bắt đầu: `cue(at, fallback)` trong `core/renderer/timing.ts`;
  - độ dài: `pop` mặc định 12 khung, co giãn theo `feel`; `ease` mặc định 14; `drawIn` 24; `COUNT_FRAMES` 36
    (`scenes/data.tsx`); `SPREAD` 30 (`gsap/units.tsx`); `MORPH_FRAMES` 42 (`gsap/morph.tsx`); `DRAW_FRAMES` 18
    của dấu tay (`marks.tsx`); `FOCUS_FRAMES` 36 (`gsap/focus.ts`).
- Cảnh chồng lên cảnh trước và sau trong lúc chuyển cảnh: 10 khung, `iris` và `paper-tear` 18 khung
  (`catalog.json`, `transitionFrames`). Kiểm tra lúc hai cảnh chồng nhau thuộc Q+4, không thuộc Q1.
- Một video khoảng 16 cảnh. Đo mọi khung (khoảng 2.000) thì chậm và thừa. Q1 chạy trước mỗi lần render, nên phải
  xong trong vài chục giây.

## Các phương án

| Phương án | Được | Mất |
|---|---|---|
| Một khung đã dừng mỗi cảnh | Đơn giản | Bỏ sót lỗi giữa chừng, vật di chuyển, nhãn hiện muộn; không đạt cổng P1 |
| Bảng điểm kiểm tra viết tay cho từng loại cảnh trong `catalog.json` | Dễ đọc | Lặp lại hằng số thời gian của code. Sửa một cảnh mà quên bảng thì kiểm tra đo sai khung mà không ai biết. Cảnh của kênh hay dự án (`tableau`) phải tự viết bảng |
| Đo mọi khung, hoặc mỗi N khung | Không sót | Chậm; N cố định vẫn trượt qua lỗi ngắn hơn N |
| **Suy ra từ chính các hàm thời gian lúc dựng cảnh** | Một nguồn sự thật; cảnh mới, kể cả của kênh và dự án, tự có điểm kiểm tra; đo đúng lúc mỗi bước xong | Phải đưa mọi chuyển động qua hàm thời gian chung (bỏ `interpolate` trần trong cảnh) |

## Quyết định

Điểm kiểm tra của một cảnh **suy ra lúc dựng cảnh**, từ chính các hàm thời gian mà cảnh dùng để chuyển động.

1. **Ghi khoảng.** `pop`, `ease`, `drawIn` và một hàm mới `tween(frame, start, end)` báo khoảng
   `[bắt đầu, kết thúc]` của mình cho bộ ghi của cảnh (một context của `SceneContext`). `tween` thay cho mọi
   `interpolate` trần trong `core/renderer/scenes/`, `gsap/`, `vietnam/MapScene.tsx`, `marks.tsx` và `gsap/focus.ts`.
   Khi render bình thường, bộ ghi không làm gì, nên hình ra từng điểm ảnh như cũ. Một luật eslint cấm `interpolate`
   trần trong cảnh, để cảnh mới không lọt.
2. **Hai loại khoảng.**
   - Khoảng *xuất hiện* (pop, ease, drawIn, số đếm lên, thanh mọc, dấu tay): điểm kiểm tra ở **khung kết thúc**, lúc
     thành phần đã đứng yên.
   - Khoảng *di chuyển* (`tween(..., { motion: true })`: người đi trong `journey`, đường đi trong `map`, hình biến
     trong `morph`, máy quay `focus`): điểm kiểm tra ở **khung đầu, ¼, ½, ¾ và khung cuối**.
3. **Khung đã dừng** là điểm kiểm tra cuối cùng: khung kết thúc muộn nhất trong mọi khoảng của cảnh.
4. **Gom và giới hạn.**
   - Các điểm cách nhau dưới 3 khung gộp thành điểm muộn hơn. Mỗi cảnh tối đa 12 điểm; vượt thì bỏ dần điểm gần
     điểm kế bên nhất, nhưng luôn giữ khung đã dừng và hai đầu của mỗi khoảng di chuyển.
   - Mọi điểm nằm trong vùng chỉ có một cảnh: từ hết chuyển cảnh vào tới trước chuyển cảnh ra.
5. **Lỗi riêng: "không kịp đứng yên".** Một khoảng xuất hiện kết thúc sau khi cảnh đã bắt đầu chuyển ra thì
   thành phần đó chưa đứng yên đã bị cắt. Đây là lỗi bố cục, nêu tên thành phần và mốc lời của nó.
6. **Chuyển động lặp không có điểm riêng:**
   - nhịp nhấp nhô của hình trong `callouts` (±6 điểm ảnh) và nhịp phồng của `poll`: hộp bao được nới thêm biên độ
     khai báo;
   - không khí (`ambience`) và `steam`: được đo ở mọi điểm kiểm tra, như đồ trang trí.
7. **Đầu ra.** Hộp bao được đo bằng `getBoundingClientRect` trên các phần tử gắn `data-box` (loại `text`, `art`,
   `decor`, `mark`, kèm đường dẫn prop, ví dụ `callouts.0.text`). Mỗi điểm kiểm tra ghi khung, các hộp bao, và số
   dòng của mỗi chữ. Kết quả ghi vào `work/layout.json` của dự án, kèm dấu vân tay của lịch khung, để hai lần
   chạy trên cùng dự án ra cùng file.

### Điểm kiểm tra theo loại cảnh hiện có

Cột thời điểm tính bằng khung, kể từ đầu cảnh, với `feel` "smooth" và không có mốc lời. `cue(x)` là lúc mốc lời
`x` bắt đầu; `+n` là độ dài. Bảng này là kỳ vọng để kiểm thử Q1, không phải nguồn sự thật: nguồn là code.

| Cảnh | Bước (điểm kiểm tra ở cuối mỗi bước) | Di chuyển (đầu, ¼, ½, ¾, cuối) | Khung đã dừng (khi không có mốc) |
|---|---|---|---|
| `versus` | tiêu đề 0+12; phụ đề 6+14; tagline 10+14; hình trái 14+24, phải 20+24; nhãn tag 18+12, 24+12; VS 26+12; ghi chú `cue(left.at)`+12, `cue(right.at)`+12 | — | 44 |
| `stamp` | thẻ 0+12; dấu `cue(at, 8)`, mỗi dòng chữ trễ 5 khung, dài 16; mỗi chip `cue(chips[i].at)`+12 | — | theo dấu và chip cuối |
| `spot` | hình 0+24; chữ `cue(at)`+12 | — | 24 |
| `balance` | khay 0+12; hình 0+24; tiêu đề `cue(titleAt, 4)`+12; ghi chú `cue(left.at)`, `cue(right.at)`+12 | cân dao động tắt dần (`exp(−frame/28)`): khai báo là khoảng di chuyển 0 → 84, lúc biên độ còn dưới 0,4° | 84 |
| `poll` | tiêu đề 2+12; huy hiệu 0+24; hai bên 6+24, 11+24; nhãn 14+12, 18+12 | — (nhịp phồng: nới hộp) | 35 |
| `callouts` | hình 0+24; mỗi nhãn `cue(at, 10+6i)`+12 | — (nhấp nhô ±6: nới hộp) | 10+6(n−1)+12 |
| `lineup` | tiêu đề 2+12; mỗi mục `cue(at, 8+8i)`+24; mũi tên `cue(items[i+1].at, 16+8i)`+24; nhãn +3+12 | — | 8+8(n−1)+24 |
| `stat` | số `cue(at, 6)`+36; nhãn `at`+10+12 | — | 42 |
| `compare` | tiêu đề 2+14; mỗi thanh `cue(at, 10+8i)`+24; số trên thanh `at`+10+8 | — | 10+8(n−1)+24 |
| `journey` | tiêu đề 2+12; đường 0+10; nhãn đi `cue(from.at, 6)`+12; chấm đích `end`−4+12; nhãn đến `cue(to.at, end)`+12 | người đi: `cue(at, 12)` → `end` | `end`+12 |
| `units` | các đơn vị trong 30 khung từ `cue(at, 6)`; đếm `start`+38+10; nhãn | — | 54 |
| `morph` | tiêu đề 2+12; nền 0+10; nhãn trước `cue(from.at, 8)`+12; nhãn sau `cue(to.at, start+42)`+12 | hình biến: `cue(at, 20)` → +42 (nhãn trước mờ dần theo) | 74 |
| `map` | đất 0+14; sông `cue(river.at)`−8+30; biểu tượng `cue(icons[i].at)`+3(i mod 3)+12; điểm và nhãn `cue(markers[i].at, 10)`+3+12 | đường đi: `route.at` → `route.until` | theo mốc cuối |
| dấu tay (mọi cảnh) | `mark.at`+18 | — | — |
| `focus` (mọi cảnh) | — | `focus.at` → +36 | — |
| tiêu đề `rise-words` | từng từ hiện 0,45 giây, cách nhau 0,09 giây: khoảng xuất hiện kéo tới từ cuối | — | — |

Cảnh của kênh hay dự án (kể cả `tableau`) không cần thêm gì: dùng `pop`, `ease`, `drawIn`, `tween` là tự có điểm
kiểm tra. Cảnh không qua các hàm này thì luật eslint của bước 1 không cho qua.

## Hệ quả

- **Q1 làm theo thứ tự:**
  1. thêm `tween` và bộ ghi khoảng, chuyển các `interpolate` trần (nâng phiên bản core, chạy `test:render` để
     chứng minh hình không đổi);
  2. gắn `data-box` và đo;
  3. thêm các kiểm tra chồng lấn, chạm mép, ngắt dòng, "không kịp đứng yên".
- `test:render` thêm một ca: lịch khung của mỗi cảnh thử trùng với bảng trên.
- PR #16 (số lăn và bóng ma) gộp ngay trước bước 1 (core 0.2.24); bước 1 lấy 0.2.25, và tag ra sau bước 1 (O11).
- Nếu một cảnh cần điểm kiểm tra mà các hàm thời gian không cho thấy (ví dụ vật đứng yên nhưng đổi lớp), cảnh đó
  báo thêm một khoảng bằng `tween`. Không thêm bảng viết tay.
