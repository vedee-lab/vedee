# 0021. Khung hình đầu phải có hình và chữ hook; không vẽ thẻ trống

Trạng thái: chấp nhận (09/12/2026, chủ kênh duyệt hướng trong mục 5, 6, 7 của danh sách việc)
Ngày: 09/12/2026

## Bối cảnh

Hai video đã dựng mở đầu hỏng: cà phê phin mở bằng một tờ giấy trắng (thẻ của cảnh `stamp` hiện trước chữ của nó) và
bún chả mở bằng chữ "Hà" đang gõ dở. Người xem quyết định ở lại hay lướt trong 1,5 giây đầu. Video bánh chưng thì có
thanh câu hỏi (`QuestionPill`) xuống hai dòng và sát mép trái. Đây là lỗi cách video trông ra, nên theo `CLAUDE.md` là
lỗi của renderer: sửa bằng bảo đảm cấu trúc và test dựng cảnh thật, không thêm luật mới.

## Quyết định

1. **Không vẽ thẻ trống (bảo đảm cấu trúc `no-empty-card`, luật L-005).** `Chip`, `Stamp`, `Title` không vẽ gì khi chữ
   rỗng; thẻ của cảnh `stamp` hiện cùng lúc với chữ của nó (`at`), không sớm hơn. Mã giữ nó nằm trong
   `core/renderer/chrome.tsx` (`isBlank`) và được liệt kê ở `STRUCTURAL_CHECKS`.
2. **Thanh câu hỏi luôn một dòng (`pill-one-line`, L-005).** Chữ tự thu nhỏ cho vừa giữa hai lề 56 px, không ngắt dòng,
   không kéo sát mép. Ca `Pill` của `npm run test:render` dựng đúng câu hỏi dài của video bánh chưng.
3. **Kiểm tra `hook-first-frame` (L-006, `tolerance.hookSeconds` = 1,5).** `vedee layout` đo thêm cảnh mở đầu ở giây
   thứ 1,5 (`work/layout.json`, trường `hook`) và so với khung đã dừng của chính cảnh đó: phải có ít nhất một chữ đã
   hiện đủ (chiếm ≥ 95% chỗ nó chiếm khi dừng, nên "Hà" của "Hà Nội" không qua) và, nếu cảnh có hình minh hoạ, đã thấy
   một hình. Đây là kiểm tra đo, không ước lượng từ lời; dự án tạo trước 09/12/2026 chỉ bị cảnh báo (`CHECK_SINCE`),
   nên video đã khoá không bị chạm.
4. **Âm lượng (L-007).** Sau khi dựng, Vedee đo độ lớn tổng và nâng hay hạ cả bản trộn về -14 LUFS
   (`tolerance.targetLufs`; lệch dưới 1 dB thì để nguyên; tối đa ±12 dB), cùng một lượt với bộ giới hạn đỉnh -1 dBFS có
   sẵn. Nhạc nền đã tự hạ dưới giọng (`Music` trong `core/renderer/sound.tsx`, ghi ở L-007 `voiceOverMusicDb`); không
   đổi.

## Hệ quả

- PR này chạm `core/laws.json`, `CHECK_SINCE` và `STRUCTURAL_CHECKS` nên mang nhãn "cần chủ kênh": chủ kênh gộp.
- Video đã làm và khoá không dựng lại. Các video mới sẽ bị `vedee layout` chặn nếu mở đầu hỏng.
- Chưa làm: giới hạn "hình chính" với cảnh không có hình minh hoạ (stamp, versus) chỉ đòi chữ.
