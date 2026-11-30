# Handoff lean-3

## summary
Đợt lean-3 (issue #170, G4, G5) làm xong ba việc:
- Nhãn của cảnh `tableau` dùng chung một cỡ anh em.
- `tableau` có tiếng động theo bước, có một cảnh trong mẫu thử e2e, và có đoạn dặn trong prompt nghiệm thu của đạo diễn.
- `vedee check` kiểm thời gian các bước khi đã có giọng.

## changes
- `core/renderer/scenes/tableau.tsx`: `siblingSize` tính cỡ chung cho mọi nhãn `steps.N.labels.K` của cảnh.
- `core/tests/render-determinism.mjs`:
  - Kiểm cỡ nhãn anh em ở mọi khung mà ca so sánh, không chỉ khung cuối. Ở khung cuối, cảnh tableau không còn nhãn nào.
  - `core/tests/tableau.tsx` có một nhãn 52 ký tự.
- `core/renderer/actors/plan.mjs`:
  - `stepSounds`: tiếng của từng bước. Kit của kênh có tiếng của bước đó thì dùng tiếng đó, không thì dùng tiếng mốc.
  - `planOfScene`: chuyển từ `scene-plan.ts` sang file này, để renderer và `vedee check` dùng chung.
- `core/renderer/sound.tsx`: cảnh tableau phát tiếng theo `stepSounds`.
- `core/pipeline/test-fixtures/storyboard.json`: `c06-s1` là một cảnh tableau ba bước, vẽ bằng token.
- `core/pipeline/phases/review.mjs`: thêm đoạn dặn đạo diễn duyệt tableau từng bước, chỉ khi video có tableau. Golden `review-video` đổi theo.
- `core/pipeline/phases/tableau.mjs` (`checkTableauTiming`) và `core/cli/vedee.mjs`: G5, dùng tên kiểm tra "tableau" sẵn có.

## verify
Ghi trong mô tả pull request: `npx tsc`, `npx eslint core`, `npm test`, `npm run owns`, `npm run test:render`, `npm run test:e2e`.

## measurements
- Đột biến bỏ `siblingSize` (nhãn cố định 48 px): ca Tableau đỏ ở khung 90, nhãn 32 px bên cạnh nhãn 48 px.
- Đột biến bỏ phép so thời gian của G5: `tableau-timing.test.mjs` đỏ.

## decisions_made
- Dải khung theo bước của G4 đã có từ Q+2: tableau ghi một span cho mỗi bước, nên không thêm gì.
- G5 dùng lại tên kiểm tra "tableau" và khoá `CHECK_SINCE` sẵn có, không thêm khoá mới.
- Hai bước cùng một cụm lời bắt đầu cùng lúc, nên không so thời gian giữa chúng.

## open_questions
-

## known_limits
- Việc studio đổi tên cảnh `tableau` riêng của từng dự án làm ở vedee-studio, không làm ở kho này.

## round 1 fixes (vòng rà của #171)
- `vedee frames`: dải khung của cảnh tableau có một khung mỗi bước, là khung bước đó dừng (`stepFrames` trong plan.mjs, `stripFrames` trong frames.mjs). Trước đây dải chỉ lấy 6 điểm đo cuối, nên các bước đầu không có trong dải. Prompt nghiệm thu nói đúng như vậy. Test: tableau 7 bước cho đủ 7 khung.
- `checkTableauTiming`: không chạy khi timeline thiếu giọng của một chương hay một nhịp, vì lúc đó `vedee check` đã báo thiếu giọng. Có test kiểm rằng nó trả `[]` và không ném lỗi.
- Lệnh `catch` quanh `planOfScene` chỉ bỏ qua lỗi mốc không có trong lời và `RangeError` của plan (cả hai đều do `checkTableau` nêu); mọi lỗi khác được ném ra.
- Đột biến: bỏ nhánh tableau trong `stripFrames`, hoặc bỏ phần chặn khi thiếu giọng, đều làm test đỏ.
