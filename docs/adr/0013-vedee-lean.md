# 0013. Vedee tinh gọn: một lead một đợt, tạm tắt quản lý phiên bản cho tới khi sản xuất

Trạng thái: đã duyệt (30/11/2026, chủ kênh: quyết định 1–4 và chín đề xuất, "Đồng ý theo đề xuất")
Ngày: 30/11/2026

## Bối cảnh

Vedee đang thử và dựng, chưa sản xuất. Quy trình đến 29/11 được dựng cho một sản phẩm đã phát hành:

- Mỗi thay đổi renderer phải nâng `core/VERSION` và chạy `vedee stamp` (`core/tests/version.test.mjs` làm `npm test`
  đỏ nếu quên). Hai pull request cùng nâng `core/VERSION` thì đụng nhau trong hàng gộp, nên điều phối phải trao lượt
  từng cái một (`CLAUDE.md`, Shipping cũ).
- Mỗi tag làm video đã duyệt trong studio thành cũ, studio phải `vedee lock` từng video; `--keep-picture` cần một lượt
  rà độc lập riêng chỉ để nói "không đổi pixel".
- Làn theo quyền sở hữu file (ADR 0007), rồi tối đa 3 phiên thợ + 1 người rà (29/11): mỗi việc nhỏ một pull request,
  một lượt hàng gộp, một vòng rà. Ba nhánh dở (`no-studio-data`, `g1-schedule-clean`, `map-backdrop`) dừng giữa chừng
  vì chờ lượt.

Chưa có video nào đã phát hành phải giữ đúng từng pixel; video cũ của studio có thể dựng lại khác đi.

## Các phương án

| Phương án | Được | Mất |
|---|---|---|
| A. Giữ nguyên | Không phải đổi gì | Mỗi thay đổi nhỏ tốn một lượt nâng phiên bản, một lượt rà, một lượt hàng gộp; video cũ phải lock lại |
| B. Xoá hẳn `VERSION`, stamp, lock | Gọn nhất | Khi vào sản xuất phải viết lại; mất các test của chính cơ chế |
| C. Tắt bằng một cờ, giữ cơ chế và test của nó; một lead một đợt | Bật lại bằng một dòng; cơ chế vẫn được test | Trong lúc tắt, video đã render không biết core đã đổi |

## Quyết định

C.

1. **Một lead một đợt.** Điều phối giao cả một đợt việc cho một phiên lead. Lead làm một nhánh tích hợp từ
   `origin/main`, gom mọi phần lên đó, mở một pull request, qua một vòng rà độc lập (khi diff chạm phần cần rà), và đi
   hàng gộp một lần. Lỗi nhẹ người rà nêu thành issue, không thành vòng thứ hai.
2. **Tạm tắt quản lý phiên bản** bằng `core/production.json` `{ "enforceVersioning": false }`
   (`core/pipeline/stamp.mjs`: `enforceVersioning`, `versioningProblem`). Khi tắt: `npm test` không đòi nâng
   `core/VERSION` hay `vedee stamp` khi renderer đổi; core mới không làm video đã render thành cũ
   (`core/cli/lock.mjs`: `inputHolds`), nên không phải `vedee lock` sau khi nâng. Mọi test của chính cơ chế
   (`judgeStamp`, `nextStamp`, `renderStillCurrent`, `vedee lock` không có mp4) vẫn chạy. Giữ nguyên test chứng minh
   một khung là hàm thuần của số khung (`npm run test:render`). Lead nâng `core/VERSION` một lần ở cuối mỗi đợt.
   Tệp này nằm trong danh sách của `guard` ("cần chủ kênh").
3. **Không tag cho tới khi sản xuất.** Studio ghim một commit của `main` (`github:vedee-lab/vedee#<sha>`). Workflow
   Release giữ nguyên cho lúc sản xuất.
4. **Tinh gọn trước, hiệu ứng D sau** (không trong đợt `lean-1`).

Vào sản xuất (bật lại) là **cờ cộng một lần nâng và một lần stamp, trong cùng một pull request**: đổi cờ thành `true`
(một dòng, "cần chủ kênh") và chạy `npm run bump -- --picture` (nâng `core/VERSION`, `package.json`,
`package-lock.json` và ghi `vedee stamp --picture`). Bật cờ mà không stamp thì `npm test` đỏ ngay khi renderer đã đổi từ lần stamp trước, vì stamp cũ không
còn gọi đúng renderer (`version.test.mjs`). `--picture` dời `picture` tới bản đó, nên mọi video render trước đó được
coi là cũ đúng một lần. Sau đó: tag, rồi studio `vedee lock` hoặc dựng lại từng video một lần.

## Hệ quả

- Dễ hơn: một đợt việc là một pull request; không còn đụng `core/VERSION` trong hàng gộp; không phải lock video cũ.
- Khó hơn: trong lúc tắt, `vedee status` không báo video cũ khi chỉ core đổi. Dựng lại video cũ có thể ra khác; chủ
  kênh đã chấp nhận (30/11/2026).
- `CLAUDE.md` (Shipping), `docs/plan/roadmap.md` (Quy tắc vận hành), `README.md` (Releasing) và
  `core/workspace/template/CLAUDE.md` viết theo cách làm này. ADR 0007 (làn) đã được thay bằng quy tắc 29/11 rồi bằng
  ADR này.

### Đã làm trong đợt `lean-1`

- Bỏ ba hằng số không ai đọc trong `core/pipeline/providers/registry.mjs` (`OUTPUTS`, `FORMATS`, `INTERFACES`):
  `grep -rnw` trên cả kho chỉ thấy dòng khai báo. Quét bằng `knip` (mọi lệnh, test, kênh mẫu làm điểm vào) không thấy
  tệp nào không ai dùng; mọi hàm `check*` đều có chỗ gọi.
- `.srt` (`core/pipeline/captions.mjs`) và chữ khớp mốc (`core/pipeline/phases/cues.mjs`) dùng lịch khung của
  `core/renderer/schedule.mjs` (G1) thay cho bản sao riêng.

### Chủ kênh duyệt (30/11/2026, "Đồng ý theo đề xuất"), làm trong đợt `lean-2`

| # | Đề xuất | Kết quả |
|---|---|---|
| 1 | `RASTER_FORBIDDEN` | `rasterPrompt` dựng câu cấm từ danh sách này: quy tắc ảnh raster của L-001 (không bản đồ, không đường viền nước) có một chỗ |
| 2 | 16 tên xuất lại của `core/pipeline/phases.mjs` | Đã cắt; mỗi tên vẫn ở module con của nó, `phases-facade.test.mjs` theo danh sách mới |
| 3 | `label-size-even` | Bảo đảm cấu trúc: mọi nhóm nhãn anh em lấy một cỡ (`siblingSize`; nhãn cột, hai đầu hành trình và biến hình, tên ghim bản đồ); quy tắc nhóm ở `core/renderer/siblings.mjs`, `test:render` đọc cỡ chữ thật của mọi bố cục thử. Kiểm tra trong `layout`, `labelSizeSpread` và khoá `CHECK_SINCE` đã bỏ |
| 4 | `caption-split` | **Giữ** trong `check` của L-002. Không bắt lỗi nào trên mẫu thử (4 dự án giả và dự án e2e: 57 nhịp, 42 cảnh), nhưng vẫn bắt một câu dựng có chủ ý không có chỗ cắt nào khác ("Và của là những các một chưa xong."): renderer không làm lỗi đó không thể xảy ra, nên chưa chứng minh được "không bao giờ bắt" |
| 5 | Sổ và hợp đồng | Bỏ trường không mã nào đọc: `kinds.json` (`setBy`, `medium`, `check`, `acceptedBy`, `fingerprint`, `file`, `canvas.aspect`). Giữ trường `submission` (nguồn gốc duy nhất của một lần làm), `work-order` và `next` (hợp đồng với chủ nhà và tác nhân ngoài), `research.angleId` (bắt buộc trong file đã có) |
| 6 | `channel-defaults.json` | Không đổi: mọi khoá đều có mã đọc |
| 7 | `roles.json` | Không gộp vai (chưa có số đo video); bỏ trường `agents[].acceptance` không mã nào đọc |
| 8 | `origin` trong `core/laws.json` | Viết lại theo ngày, không nêu video studio; `rule`, `why`, `applies`, `check`, `tolerance` không đổi |
| 9 | Ví dụ `ca-phe-trung` trong prompt storyboard | Thay bằng `nha-go`; golden prompt đổi đúng một chữ |
