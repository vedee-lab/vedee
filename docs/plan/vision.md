# Tầm nhìn kỹ thuật

Trạng thái: đã duyệt (28/11/2026, chủ kênh), bỏ hai mục tiêu đăng video và giữ chân người xem.

Vedee làm ra video giải thích ngắn bằng tiếng Việt, đúng sự thật. Chủ kênh chỉ bỏ công ở hai cổng
duyệt nội dung (góc kể, video cuối; [ADR 0019](../adr/0019-two-gates.md)); mọi phần còn lại do máy và các vai tác nhân làm, có kiểm tra, và lặp lại được.

Thứ tự làm việc nằm ở [roadmap.md](roadmap.md); định nghĩa chỉ số nằm ở [metrics.md](metrics.md).

## Bốn mục tiêu

Xếp theo thứ tự phụ thuộc: mục trên chưa đạt thì mục dưới chưa có nghĩa. Mục 1–3 là điều kiện cần, mục 4 là để mở
rộng. Đăng video và đo người xem không phải mục tiêu của Vedee (chủ kênh, 28/11/2026).

| # | Mục tiêu | Đo bằng (xem metrics.md) | Hiện trạng 28/11/2026 | Giai đoạn phục vụ |
|---|---|---|---|---|
| 1 | **Đúng và an toàn** | Lỗi luật lọt tới cổng; chữ và số trên màn không có nguồn | Q3, Q6 bắt được "2 xu – 5 xu" (phở) và mở đầu "Hơn 150 năm trước" (bánh mì) | Q |
| 2 | **Chủ kênh chỉ duyệt nội dung** | Video tới cổng đã được đạo diễn nhận; lỗi chặn mỗi video | 0/4 video được nhận sạch; cổng video đã chặn video còn lỗi chặn (Q5) | Q |
| 3 | **Chạy ổn trên máy chủ kênh, render lại ra như cũ** | CI xanh trên Ubuntu và Windows; render lặp lại cùng file | `check` chạy trên Windows; `test:render` trên Windows còn ở Q+4 | N, Q+4 |
| 4 | **Nhiều video, ít công và chi phí, trên nhiều nền tảng AI** | Thời gian, chi phí, số lần hỏi lại mỗi video | Chỉ có số token; render bánh mì khoảng 7,5 phút | H |

## Nguyên tắc giữ cứng

Các nguyên tắc này đã có trong `CLAUDE.md` và `blueprint.md`; mọi nâng cấp phải giữ chúng.

1. **Luật đứng trên sáng tạo.** Luật là trí nhớ về sự cố; không nới luật nếu chủ kênh không yêu cầu đúng điều đó.
2. **Tất định.** Mỗi khung hình là hàm thuần của số khung. Thứ không tất định (Claude, tìm web, giọng đọc) sinh một lần
   rồi đóng băng trong `project.lock.json`.
3. **Người làm không tự duyệt.** Mọi hạng mục đi qua vòng giao, làm, máy kiểm, người giao nghiệm thu.
4. **Hai cổng của chủ kênh** (góc kể, video cuối), không thêm cổng thứ ba.
5. **Phụ thuộc một chiều** dự án → kênh → core. Thứ mới bắt đầu ở dự án; dùng ở hai dự án thì lên kênh, ở hai kênh
   thì lên core (quy tắc thăng cấp trong `glossary.md`).
6. **Đo trước khi tổng quát hoá.** Một kỹ thuật vào core khi đã có thí điểm đạt cổng, không phải vì nó hay trên giấy.
7. **Một lộ trình, ít việc dở dang.** Mọi kế hoạch đổ về [roadmap.md](roadmap.md); tối đa hai luồng code và một
   luồng nội dung cùng lúc; mỗi luồng một worktree.

## Đích đến theo ba chặng

Không gắn ngày: mỗi chặng xong khi các cổng trong roadmap.md đạt.

| Chặng | Vedee làm được | Giai đoạn |
|---|---|---|
| **Ngắn hạn: chắc nền** | Chạy ổn trên Windows của chủ kênh. Máy bắt được các lỗi khung tĩnh mà đạo diễn từng bắt bằng mắt. Video tới cổng là video đạo diễn đã nhận. | 0, N, Q |
| **Trung hạn: hình biết kể** | Trong một cảnh, đồ vật của đề tài biến đổi theo lời đọc (cảnh `tableau`), đã thử trên hai video có số liệu. Một môi trường AI có shell chạy trọn một video. | P1, P2, H1 |
| **Dài hạn: mở rộng có đo** | `tableau` và các kỹ thuật đã qua thí điểm vào core. Nhiều mô hình AI được chọn theo số đo. Render và lịch chạy lên máy chủ khi số đo cần. Cân nhắc khổ hình khác 9:16 và kênh thứ hai. Gói chiều sâu (thị sai, bóng, đà theo, chuyển động phụ) cho hình có chiều sâu mà vẫn tất định. Hoạt hình có nhân vật: viết ADR sau G (chủ kênh, 28/11/2026). | G, D, H2–H5 |

## Không làm

- Đăng video, lấy số liệu người xem, lịch đăng: việc của chủ kênh, không phải của Vedee (chủ kênh, 28/11/2026).
- Chép nhận diện của kênh khác (màu, bố cục, nhân vật); chỉ học nguyên tắc.
- Video do AI sinh toàn phần thay cho hình dựng bằng code: không kiểm và không tái lập được.
- Render đám mây chia video thành đoạn (Lambda, Cloud Run): phá giả định "4 luồng thì ra cùng file".
- Lấy số kỹ thuật đã xây làm mục tiêu; chỉ số đo việc dùng và kết quả.
- Nới luật L-002 hay L-008 để giống video mẫu (chủ kênh chốt ngày 27/11/2026, [ADR 0004](../adr/0004-keep-l010-l011.md)).

## Liên quan

[roadmap.md](roadmap.md) · [metrics.md](metrics.md) · [animation.md](animation.md) · [host-mode.md](host-mode.md) ·
[adr/](../adr/README.md)
