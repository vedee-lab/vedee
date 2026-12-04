# Tái lập và vân tay

Vì sao một video dựng lại được y hệt, và điều gì làm một video đã xong thành cũ.

Claude, tìm kiếm web và giọng TTS không tất định, nên quy tắc là: **sinh một lần, đóng băng, rồi mọi thứ phía sau được
tính ra**. `project.lock.json` ghi, cho mỗi pha, vân tay của mọi đầu vào nó đọc và của file nó ghi, và cho mỗi lần duyệt,
vân tay của thứ đã duyệt.

- `vedee run` so các vân tay. Pha có đầu vào đổi thì được làm lại, cùng mọi pha sau nó.
- Nếu thứ bị cũ đã được **duyệt**, không có gì được sinh lại: bạn được báo cái gì đã đổi và chọn `redo` hoặc `approve`
  (giữ).
- Một lần duyệt phủ đúng nội dung. Sửa file đã duyệt thì phải duyệt lại.
- `vedee status` hiện `~` cho pha đã xong nhưng cũ.
- Số phiên bản core nằm trong vân tay mọi lần dựng, nên (ở production, `core/production.json`) nó tăng bất cứ khi nào
  thứ bộ dựng vẽ có thể đổi: `core/renderer.stamp.json` ghi số phiên bản ứng với bộ dựng nào, `npm test` fail khi bộ dựng
  đổi mà phiên bản không đổi, và `vedee stamp` ghi một phiên bản đã tăng. `picture` của dấu là phiên bản cuối cùng làm
  video đổi: một lần dựng ghi ở phiên bản đó hoặc sau đó vẫn còn mới, nên phiên bản tăng vì một kiểm tra hay một pha
  không động tới video đã xong. Thay đổi làm video đổi từ ngoài `core/renderer/` được đóng dấu bằng `vedee stamp
  --picture`. Thay đổi bộ dựng mà vẽ cùng các pixel (một export mới; `npm run test:render` xanh) được đóng dấu bằng
  `vedee stamp --keep-picture`: `picture` giữ nguyên và dấu ghi `keptPicture`. `npm run test:render` xanh là cần nhưng
  chưa phải bằng chứng (nó so các lần dựng của cùng một commit, không so trước và sau); lời khẳng định là của tác giả và
  cần một người ngoài xem lại. Nếu sai, các video đã xong sẽ không biết mình cũ. Cảnh và hình riêng của kênh
  (`channels/<id>/*.ts(x)`) và thiết lập của kênh cũng nằm trong vân tay.
- Video đã dựng không được giữ trong git. `vedee lock` trên máy không có `out/<id>.mp4` giữ vân tay của video đã duyệt
  khi chỉ core đổi kể từ lần dựng, và từ chối trong các trường hợp khác. `vedee status` hiện `○` cho một review mà video
  không có trên máy này, và `vedee run` để nguyên.
- Dựng là tất định: cùng kịch bản, storyboard, timeline, âm thanh, hình, kênh và phiên bản core cho ra cùng hình và
  tiếng (kiểm bằng cách dựng hai lần; chỉ metadata của container khác). Để dựng lại một video cũ y hệt, giữ `media/` và
  `art/` cùng dự án: giọng đọc không tổng hợp lại giống hệt được.
- Mỗi khung hình được vẽ trong một lớp compositor duy nhất. Chrome đưa một element lên lớp riêng khi có transform 3D
  hoặc opacity của SVG nằm trong một SVG khác, và một khung hình vẽ từ nhiều lớp có thể khác vài pixel giữa các lần dựng,
  thường hơn trên máy đang bận (chương cuối của một video của kênh, 27/11/2026). Vì vậy GSAP chạy với `force3D` tắt
  (`core/renderer/gsap/gsap.ts`), cảnh làm mờ một hình bằng `<Svg opacity>` (opacity CSS trên `<svg>`) thay vì `<g
  opacity>` của SVG, và các opacity lồng nhau của một minh hoạ được làm phẳng khi đăng ký nó (`core/renderer/opacity.ts`;
  các hình chồng nhau trong nhóm như vậy sẽ lộ xuyên qua nhau hơn một chút). `npm run test:render` đếm số lớp.
- Số khung hình dựng cùng lúc được cố định là 4 trong `remotion.config.ts`: video đã mã hoá khác đi theo nó, và mặc định
  của Remotion (một nửa số luồng CPU của máy) sẽ làm cùng một dự án ra file khác trên máy khác. Máy dựng cần ít nhất 4
  luồng CPU.
