# 0007. Làn theo quyền sở hữu file và lượt gộp

Trạng thái: đã duyệt (28/11/2026, chủ kênh); thay bởi ADR 0013 (30/11/2026)
Ngày: 28/11/2026

## Bối cảnh

Nhiều phiên làm việc cùng lúc trên một kho, và bốn điều đã làm hỏng nhịp gộp:

- Hai pull request từng cùng nâng `core/VERSION` lên 0.2.22; cái gộp sau phải đổi số và dựng lại dấu `stamp`.
- `docs/plan/roadmap.md` là file nhiều phiên sửa nhất: mỗi pull request ghi trạng thái của mình vào đó nên hay xung đột.
- Kho không có branch protection, nên không gì ngăn gộp lúc Check còn đỏ hay đang chạy.
- Check trên `main` từng bị huỷ khi có lần gộp kế tiếp (#41 đang sửa), và phiên cloud chỉ đẩy được lên nhánh của chính
  nó, không đẩy được lên `main` hay gắn tag.

Quy tắc cũ, "tối đa hai luồng code và một luồng nội dung", giới hạn số phiên nhưng không nói phiên nào được sửa
file nào.

## Các phương án

| Phương án | Được | Mất |
|---|---|---|
| Tối đa hai luồng (quy tắc cũ) | Đơn giản, ít xung đột | Chậm: việc rẻ phải xếp hàng sau việc lớn; vẫn trùng khi hai luồng cùng sửa một file |
| Làn theo quyền sở hữu file, một phiên điều phối giữ lượt gộp | Mỗi file một chủ nên ít xung đột; nhiều phiên chạy song song; lượt gộp tuần tự chặn trùng số phiên bản | Cần một phiên điều phối; thợ phải xin điều phối khi cần chạm file ngoài danh sách |
| Merge queue của GitHub | Máy giữ thứ tự và kiểm Check | Gói Free của kho không có merge queue |

## Quyết định

Chọn làn và điều phối, như mục "Làn" của [roadmap.md](../plan/roadmap.md) và mục Shipping của `CLAUDE.md`:

- Một điều phối, bốn làn: R (renderer, làn duy nhất dời `picture`), P (`phases.mjs`), K (`core/cli/`), S (vedee-studio);
  tối đa 5 pull request mở, mỗi làn một pull request. Thợ chỉ chạm file trong phiếu việc của mình.
- Lượt gộp: điều phối cho từng pull request một lượt. Thợ rebase lên `main`, nâng `core/VERSION` nếu cần (sau này
  bằng `npm run bump` để hai làn không lấy cùng số), ghi dòng trạng thái của mình vào roadmap, chờ Check xanh trên
  đúng commit đó, gộp với SHA đã ghim, rồi chờ Check trên `main`. `main` đỏ thì hoàn tác trong 30 phút.
- Pull request chạm luật, `CHECK_SINCE`, workflow CI, `STRUCTURAL_CHECKS` hay `eslint.config.mjs` mang nhãn
  "cần chủ kênh" và chỉ chủ kênh gộp (workflow `guard`, gói T0). Pull request đổi renderer, luật hay prompt của một
  vai cần phiên khác đọc diff và phiếu việc rồi xác nhận.
- Phiên cloud không đẩy được tag: dùng workflow Release, chạy tay, chỉ gắn tag lên commit của `main` đã qua Check.

## Hệ quả

- Dễ hơn: nhiều việc chạy song song mà không giẫm chân nhau; số phiên bản không còn trùng; thứ tự gộp có người giữ.
- Khó hơn: điều phối là điểm nghẽn, và `roadmap.md` vẫn là file nóng (giảm bằng cách chỉ sửa dòng của mình và chỉ
  khi tới lượt gộp).
- Việc phải làm: workflow `guard` (T0), `npm run bump`, và hàng đợi gộp ghim ở issue #43.
- Xem lại khi kho có merge queue hoặc branch protection, hoặc khi điều phối thành nút thắt (pull request chờ lượt
  quá một ngày).
