# Mã và thư viện bên thứ ba

## Giấy phép của Vedee và của các thành phần bên thứ ba

**Quyết định của chủ sở hữu (28/11/2026): kho `vedee-lab/vedee` công khai và Vedee theo giấy phép MIT** (`LICENSE`, trường `license` trong `package.json`). Thay quyết định đóng ngày 27/11/2026. MIT chỉ áp cho mã của Vedee; mọi thành phần bên dưới giữ giấy phép riêng và người dùng Vedee phải tuân theo chúng. Vì Vedee giờ được phân phối ra ngoài, các câu hỏi về phân phối ở mục "Chưa rõ" (Remotion: phân phối một công cụ dòng lệnh; GSAP: đóng gói GSAP trong một công cụ khác) **áp dụng từ bây giờ**, không còn hoãn được.

**Remotion có giấy phép riêng, không phải MIT.** Miễn phí cho cá nhân và đơn vị có tối đa 3 người; từ 4 người trở lên, đơn vị phải mua giấy phép công ty của Remotion trước khi dựng video. Người dùng Vedee tự chịu việc này, Vedee không cấp quyền thay Remotion. Câu hỏi GSAP về việc video dựng ra có thuộc "giao diện số" hay không vẫn nên hỏi nếu kiếm tiền từ video.

Đọc trực tiếp từ trang của từng bên ngày 27/11/2026. Đây là tóm tắt, không phải ý kiến pháp lý; những điểm ghi
**chưa rõ** cần hỏi thẳng bên cấp phép.

| Thành phần | Giấy phép | Với người dùng Vedee |
|---|---|---|
| Remotion 4.0.547 | Giấy phép riêng của Remotion: miễn phí cho cá nhân và tổ chức có tối đa 3 người | Mỗi cá nhân hay đơn vị tự dựng video là một "bên liên quan". Đơn vị từ 4 người (tính mọi nhân sự, kể cả người không dùng Remotion) phải tự mua giấy phép công ty, gói "Remotion for Automators" ($0,01 mỗi lần dựng, tối thiểu $100/tháng; ảnh tĩnh không tính) |
| GSAP 3.15.1 và plugin | "Standard No Charge License" của Webflow, không phải mã nguồn mở | Miễn phí, kể cả dùng thương mại; SplitText, MorphSVG, MotionPath được nêu rõ |
| VieNeu 3.8.5 (giọng đọc) | Apache-2.0 cho mã và trọng số v3 | Thẻ mô hình cho phép dùng thương mại giọng mẫu và âm thanh tạo ra |
| Lexend (font kênh mẫu) | SIL Open Font License | Kèm `OFL.txt` trong kênh mẫu |
| Âm thanh kênh mẫu: `pop`, `tick`, `whoosh`, `stamp`, `ding`, nhạc nền | Tổng hợp từ code (`soundkit.py`) | Không có bản quyền bên ngoài |
| Âm thanh kênh mẫu: `click`, `tap`, `switch`, `latch` | CC0 1.0, bộ UI SFX Set của Kenney Vleugels (OpenGameArt, kiểm trên trang nguồn 18/12/2026) | Phạm vi công cộng, dùng thương mại được, không cần ghi công. Nguồn và cách xử lý ở `audio/sfx/LICENSE.md` trong kênh mẫu |

**Chưa rõ, cần hỏi bên cấp phép (kho đã công khai, nên hỏi sớm):**

1. **Remotion: phân phối một công cụ dòng lệnh.** Điều khoản cho phép phân phối ứng dụng dùng Remotion nếu có
   "lớp trừu tượng" để người dùng cuối không sửa hay tải lên mã Remotion. Nhưng người dùng Vedee có thể viết cảnh
   và hình riêng bằng TSX trong kênh và dự án, tức là có viết mã Remotion. Khi đó họ phải có giấy phép của riêng
   mình (miễn phí nếu là cá nhân hoặc đơn vị tối đa 3 người). Điều khoản cũng không nói rõ một công cụ dòng lệnh có
   tính là "ứng dụng phân phối" hay không. Hỏi Remotion (https://www.remotion.dev/contact).
2. **Remotion 5.0** sẽ đổi giấy phép và điều khoản. Đọc lại trước khi nâng cấp.
3. **GSAP:** phần cấp phép nói về dùng GSAP "trên website, ứng dụng web hoặc giao diện số", không nói video dựng
   ra có tính là "giao diện số" không. Cũng không có điều khoản về đóng gói GSAP trong một công cụ khác. Phần cấm
   chỉ nhắm vào công cụ dựng hoạt hình không cần viết mã cạnh tranh với Webflow, mà Vedee không phải loại đó.
   CustomEase, CustomBounce, ExpoScaleEase không được nêu tên riêng, chỉ nằm trong câu "toàn bộ GSAP". Hỏi GSAP qua
   trang https://gsap.com/licensing/. GSAP chỉ nằm trong `core/renderer/gsap/`, nên bỏ được ở một chỗ.
4. **VieNeu:** thẻ mô hình nói mô hình "huấn luyện từ đầu", nhưng ghi chú cài đặt nhắc tới "Qwen3 backbone" và
   bộ `sea-g2p` chưa ghi giấy phép. Kiểm giấy phép của hai thành phần này. Không nhân bản giọng người thật khi chưa
   được họ đồng ý. Không dùng VieNeu v4 (đóng, chỉ qua API của họ).

**Tình trạng của chủ kênh Vedee:** làm một mình, nên dùng giấy phép miễn phí của Remotion; không cần đăng ký hay
khoá giấy phép. Người khác dùng Vedee tự xét theo quy mô của họ.

## Mã được chép vào Vedee

Mã lấy từ thư viện element (remocn, Remotion Elements) được viết lại cho khổ 1080×1920 và đặt trong
`core/renderer`. Mỗi file chép giữ dòng bản quyền gốc ở đầu file và được liệt kê ở đây.

| File trong Vedee | Nguồn | Giấy phép |
|---|---|---|
| (chưa có) | | |

Đợt nâng cấp 11/2026 không chép mã nào: sáu chuyển cảnh mới (`core/renderer/vfx.tsx`) và hai cảnh số liệu
(`core/renderer/scenes/data.tsx`) được viết mới cho khổ 9:16, chỉ lấy ý tưởng từ các thư viện element.

## Gói Remotion chính chủ đang dùng

Cài bằng `npx remotion add`, cùng phiên bản với Remotion của dự án.

| Gói | Dùng cho |
|---|---|
| `@remotion/layout-utils` | đo chữ để co cho vừa khung (`core/renderer/fit.ts`) |
| `@remotion/rough-notation` | nhấn chữ vẽ tay (`core/renderer/marks.tsx`) |
| `@remotion/effects` | giấy WebGL, vẽ một lần mỗi dự án ra PNG (`core/renderer/paper.tsx`, `vedee paper`) |
| `@remotion/paths` | nét vẽ hiện dần (`core/renderer/draw.ts`) |
| `@remotion/captions` | file phụ đề `.srt` (`core/pipeline/captions.mjs`) |
| `@remotion/gsap` | nối GSAP với khung hình của Remotion (`core/renderer/gsap/`) |

## three.js

`three` (0.188.0, ghim cố định, giấy phép MIT) dùng cho thế giới 3D của dự án (`core/renderer/world.tsx`), cùng `Reflector` và
`mergeGeometries` trong phần `examples/jsm` của chính gói đó. Không chép mã nào vào Vedee.

## GSAP

`gsap` (3.15.1, ghim cố định) dùng cho kiểu hiện tiêu đề (`core/renderer/gsap/titles.tsx`, plugin SplitText) và
cảnh hành trình (`core/renderer/gsap/journey.tsx`, plugin MotionPath), chất chuyển động
(`core/renderer/gsap/feel.ts`, plugin CustomEase, CustomBounce), máy quay tiến vào (`focus.ts`, ExpoScaleEase trong
EasePack), biểu đồ đơn vị (`units.tsx`, `gsap.utils.distribute`) và cảnh biến hình (`morph.tsx`, plugin MorphSVG). GSAP miễn phí, kể cả plugin và dùng thương mại, theo giấy phép "Standard No Charge" của Webflow
(https://gsap.com/licensing/). Đây **không phải giấy phép mã nguồn mở**: cấm dùng GSAP để làm công cụ dựng hoạt
hình không cần viết mã cạnh tranh với Webflow (Vedee không phải loại đó), và Webflow có quyền sửa điều khoản.
GSAP chỉ nằm trong `core/renderer/gsap/` để bỏ được ở một chỗ nếu điều khoản thay đổi.

## Không bao giờ chép vào

Những thành phần sau vẽ bản đồ hay quả địa cầu từ dữ liệu bên ngoài. Chúng có thể thiếu Hoàng Sa, Trường Sa
hoặc vẽ sai đường biên, nên trái luật L-001. Bản đồ chỉ vẽ qua `VietnamShape` của core (`core/renderer/vietnam/`).

- Remotion Elements: A-to-B Map Flyover, Spinning Globe, Watercolor Map.
- remocn: `dot-map`, `dot-globe`, và mọi thành phần khác dùng dữ liệu bản đồ.
- Skill `remotion-maps` (Mapbox, MapLibre, MapTiler, CesiumJS): không dùng cho Vedee.

`core/workspace/restrictions.mjs` chặn các thư viện bản đồ này trong core, kênh và dự án (kiểm `no-map-libraries`).
