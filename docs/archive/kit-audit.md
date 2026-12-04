# Rà API công khai cho P1 (`core/renderer/kit.ts`)

> **Lưu trữ (04/12/2026).** Rà xong từ 28/11/2026; thiết kế hiện tại ở [../plan/animation.md](../plan/animation.md). Giữ để đọc lịch sử, không cập nhật.

Trạng thái: xong (28/11/2026, làn N, chỉ đọc; chưa sửa `kit.ts`)

Cảnh `tableau` của dự án thí điểm (P1) chỉ được import `@vedee/core`, `react`, `remotion` và file của chính nó
([animation.md](../plan/animation.md#thí-điểm-p1), mục 2). Tài liệu này đối chiếu thiết kế
[`tableau`](../plan/animation.md#thiết-kế-tableau) với những gì `core/renderer/kit.ts` đang export, và liệt kê chỗ thiếu.
Sửa `kit.ts` là đổi renderer, nên phần thiếu là việc của làn R, không phải của làn N.

## `kit.ts` đang export

| Export | Nguồn | Dùng cho `tableau` |
|---|---|---|
| `C`, `fontFamily` | `theme.ts` | Màu theo theme, không viết mã màu cứng. Chỉ có 8 màu (`paper`, `paperDark`, `card`, `ink`, `red`, `green`, `blue`, `tan`) |
| `tween` | `timing.ts` | Nội suy theo khung của cảnh, tự báo khoảng khung (`span`) cho kiểm tra bố cục; `motion: true` cho đường đi |
| `pop`, `ease`, `drawIn` | `timing.ts` | Hiện dần theo đường cong của chất chuyển động (`pop`) hoặc đường ra êm (`ease`); `ease` cũng là đường không nảy cho `drop` |
| `span` | `timing.ts` | Tự khai khoảng khung khi animation đi qua GSAP |
| `useScene` | `timing.ts` | `cue(at, fallback)` ra khung của một cụm lời đọc; `slot` (`spec`, `from`, `duration`, `words`) |
| `Chip` | `chrome.tsx` | Chip chương; không cần cho `tableau` |
| `Art` | `registry.tsx` | Đặt một hình SVG đã đăng ký theo tên: `x`, `y`, `scale`, `draw` |
| `Stamp`, `Svg`, `Title` | `scenes/parts.tsx` | `Svg` là khung `<svg>` phủ cả khung hình, mờ bằng CSS opacity (đúng quy tắc một lớp vẽ); `Title` là tiêu đề có viền màu giấy (L-005) |
| `ArtComponent`, `Extension` (kiểu) | `types.ts` | Đăng ký hình bằng code và cảnh trong `projects/<id>/index.tsx` |

Hình `.svg` trong `projects/<id>/art/` được đăng ký tự động theo tên file, nên vật của `tableau` không cần export gì
thêm để tới được `Art`.

## Đối chiếu với thiết kế

| Thiết kế cần | Trạng thái | Ghi chú |
|---|---|---|
| Mốc lời bằng `useScene().cue`, không dùng bảng khung | Có | `cue(at)` ném lỗi nếu cụm không có trong phụ đề: đây là cách bắt `at` sai |
| Chuyển động qua `tween`/`pop`/`ease`/`drawIn` (ADR 0006, eslint) | Có | |
| Màu từ `C` | Có | Hai vai màu "kỳ trước" và "tiền" (O5) chưa có trong `C`; dự án đọc từ `5-direction.json`, xem dưới |
| `Svg` có opacity, không dùng `<g opacity>` | Có | |
| Đặt hình theo tên (`Art`) | Có | Chỉ vẽ ở tâm của khung 400×400 và co giãn đều; không có cỡ theo điểm ảnh |
| **Hạt giống ngẫu nhiên `seedOf`** | **Thiếu** | `seedOf` là hàm riêng trong `marks.tsx`, không export ra `kit.ts`. Thiết kế dặn dùng nó từ mã cảnh, tên vật, số thứ tự |
| **`data-box` cho kiểm tra bố cục** | **Thiếu** | Cảnh chỉ cần ghi `data-box="text" data-role=…` hay `data-box="art" data-name=…` lên phần tử: không cần export, nhưng `docs/plan/animation.md` và `layout.tsx` không nói đây là hợp đồng công khai. Nên ghi vào tài liệu, và thêm kiểu `LayoutBox["kind"]` nếu muốn có kiểu |
| **Chất chuyển động (`feel`) của video** | **Thiếu** | Thiết kế dặn "mọi di chuyển dùng đường cong của `feel`". Chỉ `pop` dùng nó, và chỉ cho 0→1 trên một khoảng cố định. `slide` và `recolor` không có cách lấy đường cong. `feelOf` và `FEELS` nằm trong `gsap/feel.ts`, không export |
| **Đường đi giữa hai điểm có `feel`** | **Thiếu** | Cần một hàm kiểu `tween` nhưng đã áp `feel` (hoặc export `feelOf`), để `slide` và `drop` dùng chung đường cong |
| **Đọc cỡ khung và vùng an toàn** | **Thiếu** | Thiết kế dặn "kẹp trong vùng an toàn". Cảnh chỉ biết khung 1080×1920 qua hằng số tự viết; vùng an toàn của kênh (`channel.format`) không có đường vào. Cần export vùng an toàn, hoặc ít nhất khung và lề |
| **Đo chữ cho vừa khung (`fitOneLine`, `fitLines`)** | **Thiếu** | `fit.ts` không export. Nhãn của `tableau` ("Hạt nguyên", "Hạt vỡ") cần vừa chỗ; không có nó thì cảnh phải tự đo, và đo trước khi font tải sẽ sai (xem `theme.ts`, `useFontReady`) |
| **Chờ font tải (`useFontReady`)** | **Thiếu** | Cần nếu cảnh tự đo chữ |
| **Viền chữ `textHalo`** | **Thiếu** | Nhãn và tiêu đề chồng lên phông cảnh phải qua L-005; `Title` đã có viền, nhưng nhãn của `tableau` không đi qua `Title` |
| Tiếng động theo bước | Có, ngoài `kit.ts` | `sceneSfxEvents` (`sound.tsx`) tự đọc mọi chuỗi `at` trong `props` của cảnh, nên `steps[].at` đã có tiếng cue; đổi tiếng riêng cho `tableau` qua `Extension.sceneSfx` (`steps.at` → tên tiếng). Cần nhớ: giới hạn 8 tiếng mỗi cảnh, cách nhau 5 khung |
| Hình có thêm lớp `-back` / `-front` | Có | Đều là tên hình; `Art` đặt từng cái |
| Kiểu `SWord`, `SceneSlot` | **Thiếu** | `useScene` trả về chúng nhưng kiểu không export; cảnh dự án phải suy kiểu. Không chặn |
| `useCurrentFrame`, `AbsoluteFill` | Không cần | Lấy thẳng từ `remotion` (được phép) |
| GSAP | Không cần | Thiết kế `tableau` dùng `div` dịch 2D bằng `tween`; GSAP chỉ ở `core/renderer/gsap/` |

## Danh sách việc cho làn R

Theo thứ tự cần trước P1. Mọi việc đổi `kit.ts` nên gộp một pull request, nâng `core/VERSION` và `vedee stamp` (không
đổi hình, nên không dời `picture`):

1. Export `seedOf` (hoặc một `seedFrom(...parts)`) từ `marks.tsx`.
2. Export đường cong của chất chuyển động: `feelOf` (và kiểu `Feel`), hoặc một `tweenFeel` đã áp đường cong và vẫn báo
   `span`. Đây là thứ P1 cần nhất: không có nó, `slide`, `recolor`, `vanish` không theo chất chuyển động của video.
3. Export phép đo chữ (`fitOneLine`, `fitLines`) và `useFontReady`; hoặc quyết định `tableau` không tự đo chữ và
   nhãn chỉ nhận chuỗi ngắn do `checkTableau` cắt.
4. Export vùng an toàn và khung hình, hoặc nói rõ trong `animation.md` rằng dự án dùng số cố định đã chốt ở S1.
5. Export `textHalo` (hoặc cho `Title` một kiểu nhãn nhỏ) để nhãn qua được L-005.
6. Export kiểu `SceneSlot`, `SWord`.
7. Ghi hợp đồng `data-box` (giá trị `text`, `art`, `decor`; thuộc tính `data-role`, `data-name`) vào
   `docs/plan/animation.md`; làn N làm phần tài liệu này khi làn R chốt tên.

Còn lại việc nhỏ không chặn: bổ sung hai vai màu của O5 vào kiểu của `C` khi G đưa chúng vào `channel-defaults`.

## Cách rà

Đọc `core/renderer/kit.ts`, `timing.ts`, `theme.ts`, `registry.tsx`, `marks.tsx`, `fit.ts`, `layout.tsx`,
`scenes/parts.tsx`, `types.ts`, `gsap/feel.ts`, và đối chiếu với các mục "Thiết kế `tableau`" và "Thí điểm (P1)" của
`animation.md`. Không chạy code; không đo.
