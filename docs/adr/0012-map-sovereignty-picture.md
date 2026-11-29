# 0012. Hình nước của core đủ đảo xa, Hoàng Sa và Trường Sa theo thực thể, tên "Biển Đông" cố định

Trạng thái: đề xuất (29/11/2026, chủ kênh đã chọn làm cả ba; chờ rà độc lập)
Ngày: 29/11/2026

## Bối cảnh

Kiểm chủ quyền ngày 29/11/2026 trên `core/renderer/vietnam/` thấy: hình nước chỉ có đất liền, Phú Quốc, Côn Đảo và vài
đảo ở Quảng Ninh–Hải Phòng; thiếu Bạch Long Vĩ, Cô Tô, Cồn Cỏ, Lý Sơn, Phú Quý, Thổ Chu, Hòn Khoai; Hoàng Sa và
Trường Sa chỉ là cụm 4 và 6 chấm vẽ tay, nhỏ hơn phạm vi thật nhiều; không có tên biển nào. Đổi hình nước ảnh hưởng mọi
video có cảnh `map` hoặc hình `vietnam`, và khó đảo ngược (video đã duyệt thấy khác), nên ghi lại ở đây.

## Các phương án

| Phương án | Được | Mất |
|---|---|---|
| A. Giữ hình, chỉ thêm tên biển | Video cũ không đổi | Thiếu đảo xa, quần đảo sơ đồ: không đạt chủ quyền |
| B. Thêm đảo và thực thể quần đảo thành chấm theo toạ độ công khai, tên biển cố định | Đủ, tất định, không cần đường nét mới; mọi thứ vẫn qua `VietnamShape` | Đổi pixel mọi cảnh có bản đồ; chấm chứ không phải hình đảo |
| C. Dùng đa giác chi tiết cho mọi đảo | Đẹp hơn ở cỡ lớn | Ở cỡ cảnh `map` mỗi đảo xa chỉ vài pixel; dữ liệu nặng hơn, không thấy rõ hơn |

## Quyết định

B. Nguồn: Natural Earth 10m "land" (public domain) cho sáu đảo xa và các thực thể của hai quần đảo (một điểm ở tâm hộp
bao của mỗi đa giác đất, chọn theo cửa sổ kinh vĩ độ ghi trong `islets-geo.ts`); Cồn Cỏ và bảy đảo chính của Trường Sa
mà Natural Earth không có thì dùng toạ độ đã công bố, ghi từng điểm là "published coordinate". Phú Quốc, Côn Đảo, Cát Bà
và các đảo lớn giữ là đa giác trong `vietnam-geo.ts` (không đổi). "Biển Đông" là chữ nghiêng của core trong
`VietnamShape` (khi có `labels`), đặt ở (112,6°Đ; 13,7°B), giữa bờ trung và hai quần đảo.

Mọi thứ vẽ chỉ qua `VietnamShape`: một đường viền đất liền, các chấm đảo, chữ. Không có đường nét nào khác (không
đường đứt, không viền biển); một test đọc markup để giữ điều đó. Cỡ chấm là một hằng (`DOT_RADIUS`) dùng cho cả vẽ và tính
chỗ. Lớp cấm che (`coreBoxes` trong `place.ts`): mỗi quần đảo là một hộp bao mọi thực thể cùng tên của nó, và tên "Biển
Đông"; nhãn, icon, đường nối icon và đường `route` của cảnh `map` đều tránh lớp này và mọi đảo (đường `route` đổi độ cong
trong một danh sách cố định khi cần, mặc định vẫn cong 300 px về đông).

Test ghim (sovereignty): bảy đảo xa, ba đảo lớn, hai quần đảo với số thực thể tối thiểu và phạm vi tối thiểu, đều nằm
trong khung nhìn toàn quốc; không tệp nào của core gọi biển bằng tên khác "Biển Đông".

## Hệ quả

- `core/VERSION` tăng và `vedee stamp --picture`: mọi video có cảnh `map` hay hình `vietnam` cũ đi (chấm mới, chữ "Biển
  Đông", icon/nhãn dời nếu chạm). Workspace quyết từng video đã xong: `vedee lock` hoặc dựng lại; vì là chủ quyền
  nên dựng lại video đang chờ đăng.
- Khung nhìn `vietnam` mở rộng từ 100,6–116,2°Đ, 7,6–23,9°B thành 100,6–117,8°Đ, 5,9–23,9°B để chứa trọn Hoàng Sa
  và Trường Sa đã vẽ (thực thể nam nhất là Đá Louisa, 6,3°B; Trường Sa tới ~117,5°Đ) kèm lề. Cái giá: tỉ lệ nhỏ đi
  khoảng 9,5% (58,9 → 53,3 px mỗi độ vĩ trong hộp 900×960 của cảnh `map`), nên đất liền và mọi thứ vẽ theo toạ độ
  đều nhỏ đi một chút và đổi chỗ; test giữ mọi đảo, thực thể, viền đất và hộp tên trong khung và vùng an toàn.
  Tên "Trường Sa" nằm phía trên cụm chấm (phía dưới sẽ ra ngoài vùng an toàn). Phạm vi vẽ của Trường Sa là
  111,9–115,8°Đ, 6,3–11,4°B (không có dữ liệu đất cho đá ngầm; Natural Earth không có thực thể nào ở đông 116°Đ thuộc
  nhóm này, những điểm ở 116,8–117,5°Đ là Palawan nên không vẽ).
- Thêm đảo hay thực thể là sửa `islets-geo.ts`; bớt một đảo trong danh sách ghim của test chỉ được khi chủ kênh yêu cầu.
- Chưa làm: nhãn tên cho từng đảo xa (chỉ chấm).
