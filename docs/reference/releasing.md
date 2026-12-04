# Phát hành

**Hiện nay (thử nghiệm và xây dựng, quyết định của chủ kênh 30/11/2026, [ADR 0013](../adr/0013-vedee-lean.md)):** việc
đánh phiên bản đang tạm dừng bởi `core/production.json` (`"enforceVersioning": false`). Đổi bộ dựng không cần phiên bản
mới và không cần `vedee stamp`; core mới không làm một video đã dựng thành cũ, nên không cần `vedee lock` sau khi nâng
cấp. Mỗi đợt việc tăng `core/VERSION` một lần (`npm run bump`), không có tag, và studio ghim một commit của `main`. Phần
còn lại của mục này là cách phát hành vận hành ở production, khi cờ trở lại `true`. Bật lại là cờ cộng một lần bump và
stamp, trong một pull request: đặt `"enforceVersioning": true` và chạy `npm run bump -- --picture` (chỉ đổi cờ thì
`npm test` đỏ mỗi khi bộ dựng đã đổi kể từ lần stamp cuối). `--picture` làm mọi video dựng trước đó cũ một lần; rồi tag,
và mỗi workspace khoá hoặc dựng lại các video đã xong của mình một lần.

`core/VERSION` (cùng `package.json`, `package-lock.json`, phải khớp nhau) tăng trong pull request cần nó, ngay trước khi
bật auto-merge (`CLAUDE.md`, Shipping):

```sh
npm run bump                     # a change that leaves finished videos as they are
npm run bump -- --picture        # a change outside core/renderer/ that alters videos (how the CLI builds a video's settings, the mix)
npm run bump -- --keep-picture   # a renderer change that draws the same pixels (a new export, comments)
```

`npm run bump` (`core/cli/bump.mjs`) lấy `origin/main`, lấy `core/VERSION` của nó cộng một ở số cuối, ghi vào ba file,
ghi lại bằng `vedee stamp` và in số mới. Đếm từ `main` giữ cho hai nhánh không lấy cùng một số (từng có lần cả hai lấy
0.2.22). Chạy lại nếu `main` đã đi tiếp: nó đếm lại từ `main`, và giữ `--picture` hoặc `--keep-picture` nếu nhánh đã nói
vậy. Hai pull request cùng tăng phiên bản thì xung đột trong hàng đợi, nên lần lượt từng cái.

Đổi bộ dựng tự làm `picture` của dấu dịch đi mà không cần báo. Đổi bộ dựng mà vẽ cùng các pixel (một export mới, chú
thích; `npm run test:render` xanh) giữ nó bằng `--keep-picture`: dấu khi đó ghi `keptPicture`, một lời khẳng định cần một
người ngoài xem lại.

Một tag (`v` + phiên bản, trên một commit của `main` có CI xanh) là một bản phát hành mà workspace cài; khi nào tag có ở
`CLAUDE.md`, mục Shipping. Một phiên cloud tag qua workflow Release (`.github/workflows/release.yml`).

Cho tới production, workspace cài một commit của `main`: `npm install github:vedee-lab/vedee#<sha>`, chạy lại với sha
mới để chuyển. Sửa sha trong `package.json` rồi chạy `npm install` không chuyển được: npm giữ commit ghi trong
`package-lock.json` và để lockfile như cũ (#173). Một tag được cài cùng cách (`#v<version>`).
