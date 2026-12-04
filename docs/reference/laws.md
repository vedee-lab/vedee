# Luật: cách vận hành

Danh sách luật nằm trong `core/laws.json` (`vedee law list`); bảng luật cũ sang mới ở [../laws-v2.md](../laws-v2.md). Trang này ghi cách luật được giữ.

Luật là trí nhớ của những sai lầm nghiêm trọng. Mỗi luật có quy tắc, lý do, các pha áp dụng, sự cố sinh ra nó, và tên
kiểm tra máy của nó nếu có. Hai lớp:

- **Luật nền**, `core/laws.json`: đi cùng Vedee và áp dụng cho mọi kênh; chín luật trong ba tầng (quyết định của chủ
  kênh, 29/11/2026; `docs/laws-v2.md` đổi mười sáu luật cũ sang chín luật mới, và trường `merged` của mỗi luật liệt kê số
  cũ). Tầng 1, cứng: L-001 `sovereignty` (bản đồ Việt Nam luôn có Hoàng Sa và Trường Sa, chỉ vẽ qua bản đồ riêng của
  Vedee), L-002 `truth` (số và dữ kiện trên màn hình là điều biên tập trưởng đã xác nhận, nói chắc đúng mức chúng đáng
  được), L-003 `respect-legal` (không ai bị chế giễu, không chân dung người thật, không gì có bản quyền, không quảng cáo
  trá hình). Tầng 2, mỗi luật có số trong `tolerance`: L-004 `readable` (độ tương phản, vùng phụ đề, ký tự phông của kênh
  vẽ được), L-005 `layout` (chữ đè chữ, vật che, lề, số dòng của tiêu đề), L-006 `timing` (mọi thứ đã hiện trước khi
  cắt), L-007 `sound` (luôn nghe được giọng). Tầng 3, hướng dẫn phong cách mà các kiểm tra máy đã có vẫn chặn: L-008
  `calm-motion`, L-009 `art` (một hình cho một thứ, không chữ trong hình). Kênh không bỏ hay thay được chúng; luật của
  kênh dùng id của luật nền thì bị từ chối. Các số mà một kiểm tra dùng là `tolerance` của luật đó, đọc qua
  `core/pipeline/tolerance.mjs`: không kiểm tra nào tự gõ ngưỡng.
- **Luật kênh**, `channels/<id>/laws.json`: của riêng kênh, từ L-101 (kênh mẫu không có; các quy tắc thương hiệu nó từng
  có nay là L-003 và L-007). `vedee law add` ghi vào đây, đánh số từ L-101. `vedee law list` hiện cả hai.
- Id: luật nền là L-001 đến L-009 và ở dưới L-100; luật kênh bắt đầu từ L-101, nên một luật nền mới không bao giờ lấy id
  của luật kênh đã có. Kênh còn giữ L-005 đến L-008 riêng (các quy tắc thương hiệu của kênh mẫu cũ) phải bỏ chúng khi
  nâng cấp: những id đó nay là luật nền.

- Mọi tác nhân mà một luật áp dụng đều được nói luật đó, kèm lý do, ở mỗi lần chạy.
- Chỗ nào có kiểm tra thì kiểm tra là bảo đảm: `vedee check` và pha storyboard từ chối vi phạm (cùng một minh hoạ dùng
  cho hai thứ khác nhau trong một cảnh; nhãn của cảnh callouts không phải một trong các `parts` mà minh hoạ được yêu cầu
  cho thấy, kiểm tra `art-parts-named`; hoạ sĩ bị yêu cầu vẽ bản đồ).
- Một kiểm tra thêm sau khi một số video đã làm (`CHECK_SINCE` trong `core/pipeline/phases.mjs`) chỉ cảnh báo với dự án
  tạo trước nó: `vedee check` in điều tìm thấy như cảnh báo và vẫn qua, nên các video cũ được xem lại ở giai đoạn C thay
  vì chặn workspace (quyết định của chủ kênh, 28/11/2026). Việc mới luôn bị giữ theo mọi kiểm tra.
- L-001 (Việt Nam luôn hiện cùng quần đảo Hoàng Sa và Trường Sa) là bảo đảm bằng cấu trúc: đất nước chỉ được vẽ trong
  đúng một component, luôn có hai quần đảo. Cảnh `map` và minh hoạ `vietnam` dùng nó là của core
  (`core/renderer/vietnam/owned.json`): kênh, dự án hay minh hoạ đăng ký dưới một trong hai tên đó bị bộ dựng và
  `vedee check` từ chối, và catalog của kênh không định nghĩa lại được (kiểm tra `core-map`).
- L-001 còn được giữ trong code: `core/workspace/restrictions.mjs` cấm thư viện bản đồ, dịch vụ ô bản đồ và bộ dữ liệu
  thế giới (maplibre, mapbox, MapTiler, Cesium, Leaflet, d3-geo, world-atlas…) trong `core`, `channels` và `projects`
  (kiểm tra `no-map-libraries`). Component bản đồ từ các thư viện element của Remotion không bao giờ được chép vào; xem
  `THIRD_PARTY.md`.
- `vedee law list`, và `vedee law add "<rule>" --why "<reason>"` để ghi một luật mới trong một dòng.
- Luật không có kiểm tra máy thì được nói cho các tác nhân và đạo diễn tìm ở lần review cuối, lần xem mọi cảnh. Đó là
  tuyến phòng thủ thứ hai, không phải bảo đảm.
