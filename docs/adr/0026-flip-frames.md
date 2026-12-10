# 0026. Nhóm khung chuyển theo thời gian: `data-flip`

Trạng thái: chấp nhận (10/12/2026, chủ kênh chọn làm hướng hình động 1 và 2)
Ngày: 10/12/2026

## Bối cảnh

`bob`, `drift`, `sway`, `pulse` ([ADR 0024](0024-moving-parts.md), [0025](0025-sway-and-pulse.md)) chỉ lặp một dao động
êm. Một hành động đổi hình dạng (bột loãng lan ra, nồi nước sôi sùng sục) cần vài phiên bản vẽ khác nhau của cùng một vật.
Mờ dần giữa các phiên bản bị cấm (opacity lồng nhau tách lớp compositor), nên các phiên bản chỉ hiện lần lượt, không mờ.

## Quyết định

- Hoạ sĩ gắn `data-flip="giây"` (0,2 đến 3) lên một `<g>` cha; mỗi con của nó là một phiên bản (2 đến 4 phiên bản, nói trong
  lời nhắc). Renderer (`moving.ts`) giữ đúng một con theo số khung và bỏ các con còn lại khỏi DOM, lặp vòng.
- Một nhóm mỗi hình, tính vào mức tối đa 3 bộ phận chuyển động. `moveProblems` từ chối giây ngoài khoảng, nhiều hơn một
  nhóm, và vượt 3 bộ phận. Số phiên bản không có check máy.
- Hàm thuần của số khung (`flipIndex` ở `moves.mjs`); không thêm luật.

## Hệ quả

- Chưa nối với lời đọc: các phiên bản đổi theo giờ, không theo cụm từ. Đổi trạng thái theo cue của lời đọc là bước sau
  (cần cảnh biết các trạng thái của hình), nếu video thật cho thấy cần.
- Ca `Moves` của `test:render` có thêm một nhóm khung ba phiên bản.
