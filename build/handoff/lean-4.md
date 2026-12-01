# Handoff lean-4

## summary
Đợt lean-4 (issue #173, #172, phần còn lại của #152 và #169) làm xong bảy việc:
- Prompt storyboard dạy chọn `tableau` cho một quy trình từ ba bước trên cùng một chỗ; `lineup` chỉ cho 2–4 thứ riêng rẽ.
- Kiểm tra "tableau" từ chối một bước không mang gì mới lên màn (bước trống của #173).
- Ghi chú cho storyboard (của đạo diễn hay của chủ kênh) tới được phiếu hỏi dù pha chạy bằng `vedee storyboard` hay
  `vedee run`, kể cả bản storyboard đầu tiên; chủ kênh ghi ghi chú bằng `vedee storyboard <dự án> --note "<ghi chú>"`.
- Năm lỗi hình của #173, mỗi lỗi một bảo đảm trong renderer hoặc kiểm tra, có ca dựng lại cảnh (dữ liệu giả).
- `vedee frames`: dải khung theo bước cho `lineup`, `callouts`, `journey` (#172).
- #152: máy quay của cảnh có tiêu điểm không nhảy quanh s = 1; `text-claims` bỏ qua trường cảnh khai mà không vẽ.
- #169: ca thử tên ghim cả nước. README ghi cách cài theo commit.

## changes
- `core/pipeline/phases/storyboard.mjs`: quy tắc tableau/lineup và "mỗi bước một điều mới" trong prompt; mục
  "Notes for this storyboard" khi có ghi chú mà chưa có storyboard; glyph check bỏ qua trường không vẽ. `checkCueGaps`
  như trên `main` (mục (e) bị điều phối bỏ, xem decisions_made).
- `core/pipeline/scene-catalog.json`: `lineup.use` không còn nói "steps of a process"; trỏ quy trình về tableau.
- `core/renderer/actors/plan.mjs`: `stepShowsSomething(plan, i, step)`.
- `core/pipeline/phases/tableau.mjs`: `checkTableau` báo `step i ("…") shows nothing new`.
- `core/cli/returns.mjs`: `addStoryboardNotes` (thêm vào cùng `work/storyboard-notes.json`; ghi chú cũ của một
  storyboard đã sửa tay thì cất sang `-stale`).
- `core/cli/vedee.mjs`: `vedee storyboard <dự án> [--note "…"]...`; trước khi `direction` xong chỉ lưu ghi chú;
  `vedee storyboard` áp ghi chú đã lưu; `vedee run` áp ghi chú đã lưu cả khi chưa có `6-storyboard.json`.
- `core/renderer/scenes/parts.tsx`, `core/renderer/Video.tsx`, `core/renderer/zones.ts` (a, lượt của điều phối): phần
  dọn phông chương sau một tiêu đề hay `word` chỉ tới quầng sáng của chữ (`TITLE_HALO` = 1 × cỡ chữ quanh hộp chữ), đặc
  0,2 × cỡ chữ hai bên và 0,75 × cỡ chữ trên dưới, rồi mờ dần theo `fadeX`/`fadeY` (px, trường mới của `Clearing`;
  bản đồ giữ elip `solid`); hiện và mờ cùng chữ. Hai mặt nạ (ngang, dọc) nằm trên hai hộp lồng nhau: một phần tử mang
  cả hai mặt nạ ghép `intersect` để lại một đường giấy 1 px ở mép trái (ClearingSoft đỏ 21 mức). Thêm: minh hoạ của
  cảnh sau tiêu đề chỉ bị cắt dưới chữ và nét viền halo; lề 0,3 × cỡ chữ chỉ còn cho trang trí (đăng ký lại dưới dạng
  `card`).
- `core/renderer/scenes/tableau.tsx` (b "chảo rỗng", lượt của điều phối): `liftIntoView` nâng thứ đặt `in` một vật
  chứa cho tới khi `IN_VISIBLE` = 60% chiều cao vẽ của nó nằm trên mép trên của phần `front` (hộp vẽ thật qua
  `drawnBox`); lượng nâng tăng theo chuyển động vào, không nhảy. Hằng số hình học của renderer, không phải tolerance.
  `drawnBox` chuyển từ `core.tsx` sang đây (core.tsx nhập lại).
- `core/renderer/marks.tsx` (b): highlight `bowing 0`, `maxRandomnessOffset = HIGHLIGHT_SLACK / roughness`
  (HIGHLIGHT_SLACK = 1 px).
- `core/renderer/fx/motion.ts` + `core/renderer/scenes/core.tsx` (c): `groundShadow(box)`; bóng của cảnh `spot` lấy từ
  hộp hình vẽ thật (`partBoxesOf` của `svg-parts.ts`), không từ ô 400×400.
- `core/renderer/callout-place.ts` + `core/renderer/scenes/core.tsx` (d): `placeCallouts(..., others)` loại chỗ đặt
  có đường nối cắt phần hình khác (trừ phần chứa phần của chính nó), cắt nhãn khác, hay nhãn đứng trên đường đã vẽ;
  không chỗ nào sạch thì mới nhận chỗ có đường cắt (đường lui tier 2–3 vẫn còn; lỗi nhẹ của vòng rà, #178). Cảnh vẽ
  đúng đường đó (`leaderOf`).
- `core/cli/frames.mjs` (#172): `stripFrames(measured, slot, fps)` theo bước.
- `core/renderer/Video.tsx` (#152): `foldFocus` — gần s = 1 (|1 − s| < 1e-3) giữ dịch chuyển là dịch chuyển, xa hơn
  thì gập vào tâm; một điểm của cảnh luôn được vẽ ở o + s(p − o) + t.
- `core/renderer/hedges.mjs`, `hedges.d.mts`, `core/pipeline/phases/figures.mjs` (#152): `UNDRAWN`, `isDrawn`;
  `claimedTexts(props, type)`, `screenTexts(props, type)`.
- Test: `checks.test.mjs`, `storyboard-notes.test.mjs` (mới), `prompts.golden.test.mjs` + golden `storyboard.txt`,
  `rhythm.test.mjs`, `tableau-timing.test.mjs`, `callout-place.test.mjs` (mới), `camera.test.mjs`,
  `vietnam-labels.test.mjs`, `render-determinism.mjs` + `clearing.tsx` + `tableau.tsx` + `title-styles.tsx` (ca
  ClearingWord, ClearingPicture, ClearingPictureDrift, Highlight, ShadowSmall, ShadowLarge, TableauPan).
- README (cài theo commit, `--note`), `docs/roadmap.md`.

## verify
Trên 23c7fde (mã cuối; các commit sau chỉ đổi handoff): `npx tsc`=0, `npx eslint core`=0, `npm test`=0 (692/692; ca (e)
đã bỏ), `npm run owns -- --package lean-4 --base origin/main`=0, `npm run test:render`=0 (Linux, mọi ca, kể cả ClearingSoft,
ClearingWord, TableauPan, Highlight, ShadowSmall, ShadowLarge, ClearingPicture). `npm run test:e2e`: không có VieNeu ở đây.

## measurements
Đột biến (mỗi cái bỏ đúng bảo đảm, ca tương ứng phải đỏ):
- (a, phông chương) đưa tầm dọn về cỡ hộp cũ (`TITLE_HALO` 1,8 × cỡ chữ): ClearingWord đỏ, "2908 of 30736 sampled pixels
  of the backdrop outside the word and its halo were taken away when the word came in (frame 30 to 75)". Trên mã thật
  ClearingWord, Clearing, ClearingSoft xanh; ClearingSoft ở khung 40 và 70: bước lớn nhất 10 mức (ngưỡng 16), mép mờ
  83–88 px (cần ≥ 80), giữa vùng dọn sáng 228 (cần ≥ 200).
- (b chảo rỗng) bỏ `liftIntoView` (`tableau.tsx`): TableauPan đỏ, "only 28% of tb-batter shows" (khung 100), "only 35% of
  tb-filling shows" (khung 190). Trên mã thật: 77% và 70%.
- (a, minh hoạ sau tiêu đề) cắt minh hoạ lại có lề 0,3 × cỡ chữ (`parts.tsx`): ClearingPicture đỏ, "covered by paper around the letters
  (6820 of 13867 sampled pixels)" ở khung 40 và 70.
- (b) bỏ `bowing={0}` và `maxRandomnessOffset` (`marks.tsx`): Highlight đỏ, dải lệch 2,9–7,4 px ở cả 4 khung.
  (Trước khi siết HIGHLIGHT_SLACK từ 1,5 xuống 1 px, nhãn ngắn còn lệch 2,1 px.)
- (c) bóng cố định ở (540, 1110, 300 × 22) như cũ (`core.tsx`): ShadowSmall đỏ, tâm bóng y 1122 cách đáy hình 828.
- (d) bỏ `leaderClear` (`callout-place.ts`): `callout-place.test.mjs` đỏ 2 ca.
- Bước trống: tắt `stepShowsSomething` trong `checkTableau`: 2 ca đỏ.
- #152 máy quay: phép gập cũ (bỏ t khi |1 − s| ≤ 1e-6): `camera.test.mjs` ca 4 đỏ.
- Ghi chú N4: với mã trước đợt, `vedee storyboard` hỏi với notes = [] (ca 3 của `storyboard-notes.test.mjs` đỏ theo thiết kế ca).
- `prompts.golden.test.mjs`: ca mới khớp chuỗi quy tắc, nên xoá quy tắc rồi ghi lại golden vẫn đỏ.

## decisions_made
- (a) Lượt đầu hiểu sai lỗi (cắt minh hoạ quanh tiêu đề). Điều phối đọc ghi chú gốc của đạo diễn: phông chương (dãy núi)
  bị xoá thành một hộp khi chữ của cảnh `spot` hiện ra giữa cảnh. Điều phối quyết: giữ thiết kế Q (phông không chạy sau
  chữ), nhưng chỉ dọn tới quầng sáng, hiện cùng chữ. ClearingSoft (ca có sẵn) cần phần đặc 0,7 × cỡ chữ phía trên và
  mép mờ ≥ 80 px hai bên, nên hai trục có độ mờ riêng: điều phối mở rộng owns thêm `zones.ts` (`fadeX`, `fadeY`). Phần
  bỏ lề cắt minh hoạ quanh tiêu đề được giữ vì ArtKeepOut và các ca có sẵn vẫn xanh.
- (b) Lượt đầu chỉ chặn bước "không có gì mới" (vẫn giữ). Lỗi chặn thật của video là thứ đặt vào chảo dừng sau phần
  `front` đục; `liftIntoView` (renderer) bảo đảm 60% của nó lộ ra trên mép chảo. Chọn nâng lên vì không kiểm soát được
  họa sĩ vẽ `front` thế nào; vẽ đè lên chảo sẽ mất cảm giác "ở trong".
- (c) Lỗi bóng ở cảnh `spot` (bóng cố định ở y 1110). `castShadow` của thư viện chuyển động không đổi: lúc đứng yên
  bóng đã ở chân vật (+12 px).
- Đổi layout `hero` → `row` của một vật ở neo mặc định cho cùng một chỗ đứng, nên vẫn bị báo là "không có gì mới".
- #152 máy quay: giá trị `ox` không thể liên tục khi t ≠ 0 (o + t/(1 − s) chạy ra vô cực); điều bảo đảm là ảnh vẽ ra
  liên tục (mọi điểm của cảnh), và mọi hộp của cảnh thử nằm trong SAFE lúc đứng yên nên t → 0 ở s = 1.
- Ghi chú của chủ kênh dùng chung `work/storyboard-notes.json` với ghi chú đạo diễn; `vedee redo storyboard` vẫn bỏ
  ghi chú đã lưu như trước (viết lại từ đầu; `lock.mjs` ngoài owns). Cách đưa ghi chú vào là `vedee storyboard --note`.

- Điều phối bỏ (e) (đuôi cảnh cuối trong `cue-gap`, 01/12): hồi quy studio trên 42de939 cho thấy nó chặn một video đã
  duyệt (cảnh cuối là bản đồ với câu hỏi chốt, 4,0 s) mà không bắt được cảnh `poll` 4,3 s đạo diễn đã ghi (hai mốc và một
  sfx). Theo CLAUDE.md (#142) không gộp; chuyển sang issue riêng. `checkCueGaps` và `rhythm.test.mjs` như trên `main`.

## open_questions
- Kiểm tra "tableau" (bước không có gì mới) đổi hướng: hồi quy studio của điều phối trên 42de939 không thấy video nào
  khác ngoài phần (e) đã bỏ.
- (a) xem decisions_made.

## known_limits
- `test:e2e`: không chạy ở đây: máy không có VieNeu (Python `vieneu`); CI chạy.
- Không đụng `zones.ts`, `svg-parts.ts`, `lock.mjs` (ngoài owns).
- Commit 34cfa14 (bỏ (e)) ghi nhầm dòng `Claude-Session` là phiên điều phối; đã đẩy nên không sửa lịch sử.
