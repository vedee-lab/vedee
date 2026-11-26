# Mã và thư viện bên thứ ba

Vedee dựng hình bằng Remotion. Remotion miễn phí cho cá nhân và công ty tối đa 3 người; đơn vị lớn hơn cần
giấy phép công ty của Remotion (https://www.remotion.dev/docs/license).

## Mã được chép vào Vedee

Mã lấy từ thư viện element (remocn, Remotion Elements) được viết lại cho khổ 1080×1920 và đặt trong
`core/renderer`. Mỗi file chép giữ dòng bản quyền gốc ở đầu file và được liệt kê ở đây.

| File trong Vedee | Nguồn | Giấy phép |
|---|---|---|
| (chưa có) | | |

## Không bao giờ chép vào

Những thành phần sau vẽ bản đồ hay quả địa cầu từ dữ liệu bên ngoài. Chúng có thể thiếu Hoàng Sa, Trường Sa
hoặc vẽ sai đường biên, nên trái luật L-001 và L-002. Bản đồ chỉ vẽ qua `VietnamShape` của kênh.

- Remotion Elements: A-to-B Map Flyover, Spinning Globe, Watercolor Map.
- remocn: `dot-map`, `dot-globe`, và mọi thành phần khác dùng dữ liệu bản đồ.
- Skill `remotion-maps` (Mapbox, MapLibre, MapTiler, CesiumJS): không dùng cho Vedee.

`eslint.config.mjs` chặn các thư viện bản đồ này (kiểm `no-map-libraries`).
