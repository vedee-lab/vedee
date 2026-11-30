# Handoff: map-labels (r1)

## summary
Đường nối từ tên đã dời tới ghim không còn chạy qua tên hay ghim khác; tên không bao giờ chồng nhau. Hết chỗ thì tên
bị bỏ (`hidden`), không vẽ chồng.

## changes
- `core/renderer/vietnam/labels.ts`: thêm `tetherEnd` (điểm cuối đường nối, MapScene dùng chung), `segmentHitsBox`,
  `outOfPin`. `placeMarkerLabels` loại cách đặt mà đường nối cắt hộp tên đã đặt hoặc ghim khác, và hộp tên nằm trên
  đường nối đã vẽ. Bỏ nhánh cuối `options[0] ?? oldPlace` và các bậc nới lỏng (đè đảo, đè ghim): không còn chỗ thì
  `hidden: true`.
- `core/renderer/vietnam/MapScene.tsx`: dùng `tetherEnd`; không vẽ tên và đường nối của tên `hidden`.
- `core/tests/vietnam-labels.test.mjs`: 3 ca mới (đường nối bờ biển Nam Trung Bộ gồm Cà Ná, Phan Thiết; bản đồ chật
  6 ghim trong 80×50 px; hết chỗ thì bỏ tên). Cả 3 đỏ trên origin/main, xanh trên nhánh.
- `core/tests/map-layout.test.mjs`: tên `hidden` không tính là đè; thêm ngưỡng ≤ 1% tên bị bỏ trong 3000 bản đồ ngẫu nhiên.
- `core/renderer/vietnam/place.ts`: `droppedLabels` (ghi chú `name <tên> has no room and is left out`); `MapScene.tsx` gộp nó với `droppedIcons` để probe và `vedee layout` cảnh báo; ca thử trong `map-layout.test.mjs`.
- `docs/roadmap.md`: dòng đợt `map-labels`.

## verify
npm ci=0; npx tsc=0; npx eslint core=0; npm test=0 (606 pass); npm run test:render=0 (Ubuntu, golden không đổi);
npm run owns: chạy sau commit (xem báo cáo).

## measurements
Ca "a name with room stays where it always was" và ca tên dài giữ nguyên, không sửa. 3000 bản đồ ngẫu nhiên: 0 lỗi.

## decisions_made
- Orchestrator (ORCH r1): chấp nhận bỏ tên khi hết chỗ; thêm `place.ts` vào owns để báo tên bị bỏ như icon bị bỏ.
- Không cấm hai đường nối cắt nhau (mục tiêu chỉ nói tên và ghim); thử cấm thì 4 ghim góc trên-trái hết chỗ.
- Bỏ các bậc nới lỏng cũ thay vì giữ: nới thì tên đè đảo/ghim, trái bảo đảm cũ của map-layout.

## open_questions
- -

## known_limits
- Bản đồ rất chật (nhiều ghim sát nhau gần mép) có thể mất tên; hiếm (< 1% trong sweep).
- Trên bản đồ đã có va chạm, vị trí tên có thể đổi so với trước (chỉ khi bản cũ đè ghim/đảo).
