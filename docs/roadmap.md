# Lộ trình

Trạng thái: đã duyệt (28/11/2026, chủ kênh). Giai đoạn 0 và N xong; Q đang làm.

Đây là **nơi duy nhất ghi thứ tự làm việc** của Vedee. Chi tiết từng việc của Q, H, C nằm ở
[host-mode.md](host-mode.md); chi tiết phần hình động (P, G) nằm ở [animation.md](animation.md); mục tiêu và chỉ số
nằm ở [vision.md](vision.md) và [metrics.md](metrics.md). Khi một giai đoạn bắt đầu hoặc xong, cập nhật bảng trạng
thái dưới đây trong cùng pull request. Bảng này chỉ giữ việc còn mở; việc đã xong và lịch sử nằm trong git và các
pull request.

## Quy tắc vận hành

- **Tối đa hai luồng code cùng lúc.** Vedee không đăng video; làm video ở vedee-studio là việc của chủ kênh.
- **Mỗi luồng một worktree, một nhánh, nhiều pull request nhỏ** (`CLAUDE.md`, mục Shipping).
- **Gộp lần lượt.** Hai pull request cùng nâng `core/VERSION` thì gộp cái trước, cái sau rebase và lấy số kế tiếp.
- **Gắn tag ở mốc**, gom các lần đổi `picture` để mỗi video cũ chỉ phải `vedee lock` một lần mỗi mốc.
- **Cổng giai đoạn** là điều kiện để bắt đầu giai đoạn sau, khác với ba cổng duyệt video của chủ kênh.

## Sơ đồ

```mermaid
flowchart LR
  Q["Q · Vòng chất lượng"] --> GQ{"Cổng Q"}
  GQ --> P1["P1 · Thí điểm tableau"]
  P1 --> GP1{"Cổng P1"}
  GP1 --> P2["P2 · Thí điểm thứ hai"]
  P2 --> GP2{"Cổng P2"}
  GQ --> H1["H1 · Chủ nhà"]
  H1 --> H25["H2–H5 · Nhiều mô hình"]
  GP2 --> G["G · tableau vào core"]
  H1 --> G
  GQ --> C["C · Sửa video cũ"]
  S["S1–S3 · Chạy thử"] -. "kết quả" .-> P1
```

## Các giai đoạn

Mục tiêu đánh số theo [vision.md](vision.md).

| Mã | Giai đoạn | Mục tiêu | Cần trước | Cổng: xong khi | Cỡ | Trạng thái |
|---|---|---|---|---|---|---|
| Q | Vòng chất lượng | 1, 2 | — | Bánh mì chạy lại qua các kiểm tra của Q, đạo diễn nhận, 0 lỗi chặn | L | Đang làm: Q1–Q3, Q5–Q7, Q+1–Q+3, phần đầu Q4 và Q8 xong; còn Q4b, phần còn lại của Q8, Q+4 |
| P1 | Thí điểm `tableau` trong một dự án | — | Cổng Q | Các điều kiện ở [animation.md](animation.md#cổng-thí-điểm) | M | Chờ Q |
| P2 | Thí điểm thứ hai, `tableau` ở catalog kênh | — | Cổng P1 | Agent tự viết `tableau` đạt kiểm tra từ 80% số lần; luật dừng không kích hoạt | M | Chờ P1 |
| H1 | Chủ nhà: phiếu, `vedee answer`, khoá dự án | 4 | Cổng Q | Một video chạy trọn qua provider `host` (CI và máy thật) | L | Chờ Q |
| H2–H5 | Sổ năng lực, bộ phân việc, hướng dẫn, đo | 4 | H1 | Theo [host-mode.md](host-mode.md) mục 6.5 | L | Chờ H1 |
| G | Đưa `tableau` vào core (G1–G5) | — | Cổng P2, H1 | Các bước G1–G5 gộp, một tag mốc, 4 video cũ `vedee lock` không phát sinh lỗi mới | L | Chờ P2 |
| C | Sửa nội dung video cũ | 1, 2 | Q | Chủ kênh quyết từng video: sửa và render lại, hay giữ | M | Chờ Q |

P1, P2 và G phục vụ chặng "hình biết kể" của [vision.md](vision.md), không phục vụ một chỉ số người xem. Cỡ là ước
lượng tương đối (S nhỏ, M vừa, L lớn), chưa phải lịch.

### Q · việc còn lại

| # | Việc | Xong khi |
|---|---|---|
| Q4b | Nền trang trí của chương chạm chữ: quầng giấy sau tiêu đề che nền ở chỗ chữ; bộ đo bố cục đo cả nền làm chốt chặn (O16, phương án A) | 7 chỗ ở bánh mì và hủ tiếu không còn; studio lock thêm một lần ở tag sau |
| Q8 | Phần đổi hình hoặc tiếng: ảnh raster lỗi khi render thì báo lỗi thay vì ô trống; âm thanh sát méo (đỉnh 0,1 dBFS ở bánh mì) | Từng mục có ca thử; gộp cùng đợt với Q4b |
| Q+4 | `test:render` chạy trên `windows-latest`; thêm ca dựng cả `VedeeVideo` để kiểm chuyển cảnh, máy quay, hai cảnh chồng nhau | CI xanh với các ca mới trên cả hai hệ điều hành |

Sau đó là bài kiểm tra của Q ([host-mode.md](host-mode.md) mục 5). Tự gộp khi CI xanh; chỉ hỏi chủ kênh khi cần
luật mới ngoài L-015, khi một kiểm tra chặn video đang làm, hoặc khi studio phải lock thêm (O14).

### S1–S3 · chạy thử cho P1

Mỗi việc khoảng một ngày, trong worktree tạm, không gộp; kết quả ghi vào [animation.md](animation.md#chạy-thử):

- **S1.** Dựng 40–60 vật có độ mờ, đếm lớp vẽ bằng `compositedAt` của `core/tests/render-determinism.mjs`; so cách đổi màu
  bằng sửa markup với cách dùng filter.
- **S2.** Đưa `props` của `tableau` vào storyboard một dự án mà không phá file khoá.
- **S3.** Đo thời gian render một cảnh `tableau` 600 khung ở 4 luồng.

## Để sau, và khi nào làm

| Hạng mục | Làm khi |
|---|---|
| ADR hoạt hình có nhân vật (cử động, nhép miệng, cốt truyện): mở rộng Vedee hay làm pipeline riêng, có nới L-011 cho kênh đó không | Sau G (chủ kênh, 28/11/2026) |
| Git LFS | Kho vedee-studio vượt khoảng 500 MB, hoặc có file vượt 50 MB. Khi đó chỉ áp cho file mới ([ADR 0005](adr/0005-defer-render-infra.md)) |
| Máy chủ render | Tổng thời gian render vượt khoảng 2 giờ mỗi tuần. Trước đó phải chứng minh Linux và Windows render ra giống nhau |
| Container chạy `plan tick` theo lịch | Sau H1 (khoá dự án) và H3 (ngân sách). Trước đó dùng Task Scheduler của Windows |
| Tách `vedee.mjs`, `phases.mjs` thành module | Ở H2, khi không còn luồng nào khác đang sửa hai file này |

Những việc quyết định không làm được ghi ở [vision.md](vision.md#không-làm). Các kỹ thuật hình động đã bỏ ghi ở
[animation.md](animation.md#danh-mục-kỹ-thuật).

## Quyết định của chủ kênh còn hiệu lực

Các quyết định đã chốt mà việc còn mở dựa vào. Câu hỏi đã trả lời xong việc thì xoá khỏi đây.

| # | Quyết định (28/11/2026) | Dùng ở |
|---|---|---|
| O4 | Không mang vật qua ranh giới chương; `carry` bỏ hẳn | P1, G |
| O5 | Vai màu "kỳ trước" và "tiền" khai báo trong `5-direction.json` của dự án thí điểm; vào `channel-defaults` ở G nếu đạt | P1, G |
| O6 | Tách phần mô tả cảnh cho prompt ra khỏi `core/renderer/`, ở bước G1 | G |
| O7 | Kiểm tra mới chỉ cảnh báo trên dự án tạo trước kiểm tra đó (`CHECK_SINCE`); dự án mới bị chặn | Q, G |
| O8 | Chọn mặc định theo chất lượng; người duyệt là mô hình khác người làm khi có từ hai provider (D11); giữ D14 | H |
| O13 | Giữ chặt luật rào đón của Q6; chỉ nới khi chặn nhầm một kịch bản thật từ 2 lần | Q |
| O14 | Thứ tự còn lại của Q và khi nào hỏi chủ kênh (mục Q ở trên) | Q |
| O16 | Q4b theo phương án A | Q |
| — | Đề tài P1 do Chiến lược đề xuất từ `plan/calendar.json`; chủ kênh chọn ở cổng góc kể | P1 |
| — | Bỏ giai đoạn đăng và đo (0b) cùng hai mục tiêu đăng video và giữ chân người xem | — |
