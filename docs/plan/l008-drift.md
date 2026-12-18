# Đề xuất: đưa số `drift` vào `tolerance` của L-008

Trạng thái: đề xuất, chờ chủ kênh quyết (18/12/2026).

**Chờ chủ kênh.** Không tự gộp: sửa `core/laws.json` là thay đổi "cần chủ kênh" (guard gắn nhãn).
Nguồn: roadmap #152 ("số `drift` vào `tolerance` của L-008"), [ADR 0024](../adr/0024-moving-parts.md) và
[ADR 0025](../adr/0025-sway-and-pulse.md).

## Hiện trạng

- L-008 (`calm-motion`, tầng 3) có `tolerance`: `cameraScale` 0,05; `overshoot` 0,03; `specialTransitionsPerVideo` 1;
  `focusPerVideo` 2; `morphPerVideo` 1.
- Bộ phận hình tự chuyển động (`data-move`) có biên độ viết thẳng trong `core/renderer/moves.mjs` (`MOVES`):
  `bob` 5 đơn vị / 3 giây, `drift` 7 đơn vị / 4,5 giây, `sway` 4 độ / 3,5 giây, `pulse` 0,03 / 2,5 giây; tối đa 3 bộ phận
  mỗi hình (`MAX_MOVING_PARTS`). Quy ước của repo là "một check không tự gõ ngưỡng" (`core/pipeline/tolerance.mjs`),
  nhưng các số này là hằng số vẽ của renderer, chưa phải ngưỡng của luật nào.

## Đề xuất (để chủ kênh chọn)

**A. Không đổi gì (khuyến nghị nếu chưa có video dùng `data-move`).** ADR 0024 ghi "chưa video nào dùng; xem lại biên độ
khi có video thật". Chưa có số đo thật thì chưa nên đóng đinh một ngưỡng.

**B. Thêm một khoá vào `tolerance` của L-008**, lấy đúng số đang dùng (không số mới):

```json
"tolerance": {
  "cameraScale": 0.05,
  "overshoot": 0.03,
  "specialTransitionsPerVideo": 1,
  "focusPerVideo": 2,
  "morphPerVideo": 1,
  "drift": 7
}
```

`drift` = biên độ dịch chuyển lớn nhất (đơn vị của hình, 400 đơn vị một cạnh) mà một bộ phận tự chuyển động được có.
Khi đó `moves.mjs` đọc số này qua `tolerance("calm-motion")` thay vì tự gõ 7, và `checkSvg` thêm kiểm tra
biên độ của `bob` và `drift` không vượt `drift`. Cần kèm ca thử trong `core/tests/checks.test.mjs` (ca qua và ca hỏng).

Chưa đủ dữ liệu để chọn số khác 7: cần số đo trên video thật có `data-move` (biên độ nhìn thấy trên màn 1080×1920).

## Việc làm theo nếu chọn B

1. Sửa `core/laws.json` (L-008 `tolerance.drift`), PR gắn "cần chủ kênh", chủ kênh gộp.
2. `moves.mjs` đọc từ `tolerance`; thêm ca thử; cập nhật ADR 0024 (bỏ câu "đang chờ chủ kênh").
3. Chạy `npm test` và `npm run test:render` (ca `Moves`).
