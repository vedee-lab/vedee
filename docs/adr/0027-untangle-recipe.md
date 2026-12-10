# 0027. Công thức "Mạch gỡ nút" và kiểm tra câu cụt lặp

Trạng thái: chấp nhận (10/12/2026, chủ kênh đồng ý)
Ngày: 10/12/2026

## Bối cảnh

Công thức `one-line` bắt người viết nhắc lại một câu lõi ở đầu và cuối mỗi chương. Máy làm đúng chữ: câu cụt "Gọi là gì?"
chen vào cuối chương này đến chương khác, kịch bản đọc như danh sách rời, không có mạch.

## Quyết định

- Công thức mới `untangle` ("Mạch gỡ nút", 5 đến 7 chương): nút thắt, neo, quy ước quen thuộc, vết nứt, leo thang, gỡ nút,
  trả lại người xem; mỗi câu mở bằng từ nối, câu lõi chỉ ở nút thắt và lúc gỡ nút, mỗi chương kết bằng chi tiết kéo sang
  chương sau.
- `one-line` sửa lời: câu lõi nói ở mở đầu và kết, giữa video chỉ gợi lại, không lặp thành câu cụt.
- Kiểm tra `repeated-line` (`core/pipeline/phases/words.mjs`): một câu không quá 4 từ mà nói nguyên văn ở 3 beat trở lên bị từ
  chối. Nói hai lần (mở và kết) thì qua.

## Hệ quả

Không đụng luật nào. Kiểm tra chỉ đếm chữ, không hiểu nghĩa: nó bắt được điệp khúc cụt, không bắt được mạch rời kiểu khác.
