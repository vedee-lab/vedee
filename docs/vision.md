# Tầm nhìn kỹ thuật

Trạng thái: đề xuất, chờ chủ kênh duyệt (27/11/2026).

Vedee làm ra video giải thích ngắn bằng tiếng Việt, đúng sự thật và giữ chân người xem. Chủ kênh chỉ bỏ công ở ba cổng
duyệt nội dung; mọi phần còn lại do máy và các vai tác nhân làm, có kiểm tra, và lặp lại được.

Thứ tự làm việc nằm ở [roadmap.md](roadmap.md); định nghĩa chỉ số nằm ở [metrics.md](metrics.md).

## Sáu mục tiêu

Xếp theo thứ tự phụ thuộc: mục trên chưa đạt thì mục dưới chưa có nghĩa. Mục 1–4 là điều kiện cần, mục 5 là lý do
làm video, mục 6 là để mở rộng.

| # | Mục tiêu | Đo bằng (xem metrics.md) | Hiện trạng 27/11/2026 | Giai đoạn phục vụ |
|---|---|---|---|---|
| 1 | **Video đến tay khán giả, đều đặn** | Video đăng đúng lịch | 0 video đã đăng; bánh mì hoãn (28/11/2026); 0b hoãn, xây Vedee trước | 0b (hoãn) |
| 2 | **Đúng và an toàn** | Lỗi luật lọt tới cổng; chữ và số trên màn không có nguồn | Còn lọt: nhãn "2 xu – 5 xu" (phở), mở đầu "Hơn 150 năm trước" (bánh mì) | Q |
| 3 | **Chủ kênh chỉ duyệt nội dung** | Video tới cổng đã được đạo diễn nhận; lỗi chặn mỗi video | 0/4 video được nhận sạch; 2 video tới cổng còn lỗi chặn | Q |
| 4 | **Chạy ổn trên máy chủ kênh, render lại ra như cũ** | CI xanh trên Ubuntu và Windows; render lặp lại cùng file | 6 lỗi chỉ có trên Windows trong một ngày; N xong (`v0.2.22`): `check` đã chạy trên Windows, `test:render` chưa (Q+4) | N, Q+4 |
| 5 | **Người xem ở lại đến hết** | Tỉ lệ xem hết, giữ chân theo đoạn; nhịp hình | Chưa có số liệu | 0b, P, G |
| 6 | **Nhiều video, ít công và chi phí, trên nhiều nền tảng AI** | Thời gian, chi phí, số lần hỏi lại mỗi video | Chỉ có số token; render bánh mì khoảng 7,5 phút | 0b, H |

## Nguyên tắc giữ cứng

Các nguyên tắc này đã có trong `CLAUDE.md` và `blueprint.md`; mọi nâng cấp phải giữ chúng.

1. **Luật đứng trên sáng tạo.** Luật là trí nhớ về sự cố; không nới luật nếu chủ kênh không yêu cầu đúng điều đó.
2. **Tất định.** Mỗi khung hình là hàm thuần của số khung. Thứ không tất định (Claude, tìm web, giọng đọc) sinh một lần
   rồi đóng băng trong `project.lock.json`.
3. **Người làm không tự duyệt.** Mọi hạng mục đi qua vòng giao, làm, máy kiểm, người giao nghiệm thu.
4. **Ba cổng của chủ kênh**, không thêm cổng thứ tư.
5. **Phụ thuộc một chiều** dự án → kênh → core. Thứ mới bắt đầu ở dự án; dùng ở hai dự án thì lên kênh, ở hai kênh
   thì lên core (quy tắc thăng cấp trong `glossary.md`).
6. **Đo trước khi tổng quát hoá.** Một kỹ thuật vào core khi đã có thí điểm đạt cổng, không phải vì nó hay trên giấy.
7. **Một lộ trình, ít việc dở dang.** Mọi kế hoạch đổ về [roadmap.md](roadmap.md); tối đa hai luồng code và một
   luồng nội dung cùng lúc; mỗi luồng một worktree.

## Đích đến theo ba chặng

Không gắn ngày: mỗi chặng xong khi các cổng trong roadmap.md đạt.

| Chặng | Vedee làm được | Giai đoạn |
|---|---|---|
| **Ngắn hạn: chắc nền** | Chạy ổn trên Windows của chủ kênh. Máy bắt được các lỗi khung tĩnh mà đạo diễn từng bắt bằng mắt. Video tới cổng là video đạo diễn đã nhận. Đăng video và lấy số liệu người xem: hoãn tới khi chủ kênh mở lại 0b. | 0, N, Q |
| **Trung hạn: hình biết kể** | Trong một cảnh, đồ vật của đề tài biến đổi theo lời đọc (cảnh `tableau`), đã thử trên hai video ẩm thực có số liệu. Một môi trường AI có shell chạy trọn một video. | P1, P2, H1 |
| **Dài hạn: mở rộng có đo** | `tableau` và các kỹ thuật đã qua thí điểm vào core. Nhiều mô hình AI được chọn theo số đo. Render và lịch chạy lên máy chủ khi số đo cần. Cân nhắc khổ hình khác 9:16 và kênh thứ hai. | G, H2–H5 |

## Không làm

- Chép nhận diện của kênh khác (màu, bố cục, nhân vật); chỉ học nguyên tắc.
- Video do AI sinh toàn phần thay cho hình dựng bằng code: không kiểm và không tái lập được.
- Render đám mây chia video thành đoạn (Lambda, Cloud Run): phá giả định "4 luồng thì ra cùng file".
- Lấy số kỹ thuật đã xây làm mục tiêu; chỉ số đo việc dùng và kết quả.
- Nới luật L-010 hay L-011 để giống video mẫu (chủ kênh chốt ngày 27/11/2026, [ADR 0004](adr/0004-keep-l010-l011.md)).

## Liên quan

[roadmap.md](roadmap.md) · [metrics.md](metrics.md) · [animation.md](animation.md) · [host-mode.md](host-mode.md) ·
[adr/](adr/README.md)
