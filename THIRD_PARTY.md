# Mã và thư viện bên thứ ba

Vedee dựng hình bằng Remotion. Remotion miễn phí cho cá nhân và công ty tối đa 3 người; đơn vị lớn hơn cần
giấy phép công ty của Remotion (https://www.remotion.dev/docs/license).

**Tình trạng (27/11/2026):** chủ kênh làm một mình, nên Vedee dùng giấy phép miễn phí; không cần đăng ký hay khoá
giấy phép. Khi đơn vị có từ 4 người trở lên, pipeline này (gọi `npx remotion render` tự động) phải mua gói
"Remotion for Automators": $0,01 mỗi lần dựng, tối thiểu $100 mỗi tháng (theo trang giá của Remotion lúc ghi).
Ảnh tĩnh (`npx remotion still`: ảnh bìa, bảng minh hoạ, tấm giấy) không tính là lần dựng.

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
hoặc vẽ sai đường biên, nên trái luật L-001 và L-002. Bản đồ chỉ vẽ qua `VietnamShape` của core (`core/renderer/vietnam/`).

- Remotion Elements: A-to-B Map Flyover, Spinning Globe, Watercolor Map.
- remocn: `dot-map`, `dot-globe`, và mọi thành phần khác dùng dữ liệu bản đồ.
- Skill `remotion-maps` (Mapbox, MapLibre, MapTiler, CesiumJS): không dùng cho Vedee.

`eslint.config.mjs` chặn các thư viện bản đồ này (kiểm `no-map-libraries`).
