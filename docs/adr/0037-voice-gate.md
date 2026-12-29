# 0037. Cổng giọng đọc: nghe và sửa cách đọc trước khi dựng hình

Trạng thái: chủ kênh yêu cầu (29/12/2026: "nên có giai đoạn duyệt voice, nên đúng từ giai đoạn đầu. Có một số thuật ngữ, địa danh
voice sai"); chờ chủ kênh gộp
Ngày: 29/12/2026

## Bối cảnh

Giọng đọc được thu song song với dựng cảnh và vẽ, máy chỉ đo mức khớp chữ, và chủ kênh nghe lần đầu ở cổng video. Một từ đọc sai lúc đó
phải thu lại, dời mốc hình và dựng lại cả video. Rà mã và các kịch bản đã làm thấy ba nguyên nhân:

- Từ điển cách đọc không được áp cho câu có `say` riêng, nên một câu có con số thì tên nước ngoài trong câu đó vẫn đọc theo chữ viết.
- Không có kiểm tra nào bắt tên nước ngoài chưa có cách đọc.
- Cách đọc đúng nằm trong từng kịch bản, video sau phải đoán lại.

Điểm khớp chữ không thay được tai người: máy nhận dạng được mớm trước lời đọc, nên một địa danh đọc lệch vẫn có thể khớp 100%.

## Quyết định

1. **Cổng `voice`**, ngay sau `direction` (nơi chọn người đọc) và trước `storyboard`, `art`, `sound`. `gates.voice` mặc định `manual`;
   kênh có thể đặt `auto`. Chưa duyệt thì chưa vẽ gì. Cổng góc kể và cổng video của [ADR 0019](0019-two-gates.md) giữ nguyên.
2. **Trang nghe duyệt** `out/voice-sheet.html`: một file có sẵn tiếng, liệt kê tên riêng, địa danh, từ nước ngoài, số và chỗ máy nghe
   chưa rõ, mỗi từ một nút nghe; dưới đó là cả lời đọc.
3. **Từ điển của kênh.** `vedee voice <dự án> --say "<chữ viết>=<cách đọc>"` ghi vào `pronunciations` của `channel.json`, dùng cho mọi video
   sau, và chỉ đọc lại chương có từ đó. Từ điển áp cho cả `say`, theo nguyên từ, cụm dài trước; mục của kênh thắng mục của kịch bản.
4. **Check `unreadable-word`** ở kịch bản: từ không phải âm tiết tiếng Việt mà chưa có cách đọc thì trả lại biên kịch.

## Hệ quả

- Mỗi video dừng thêm một lần, và giọng đọc không còn chạy song song với dựng cảnh. Máy không có VieNeu dừng ở pha giọng đọc, trước
  dựng cảnh, thay vì vẽ xong mới dừng.
- Thêm một từ vào từ điển chỉ làm cũ giọng đọc của video có từ đó; video đã duyệt giữ bản thu của nó (`vedee redo <dự án> voice` để đọc lại).
- Check chỉ bắt từ sai âm tiết. Địa danh viết đúng âm tiết Việt mà giọng đọc sai, hay tên nước ngoài tình cờ giống âm tiết Việt, vẫn
  chỉ tai người ở cổng này bắt được.
- Video tạo trước 29/12/2026 chỉ bị cảnh báo khi chạy `vedee check`.
