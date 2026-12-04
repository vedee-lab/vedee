# Ảnh raster và công cụ tạo ảnh

Cách những hình vẽ ngoài pipeline vector đi vào: công cụ tạo ảnh, nộp không đồng bộ, Antigravity CLI.

Vedee không tự sinh ảnh. Với các minh hoạ mà người dựng cảnh đánh dấu `"medium": "raster"`, pha `art` dùng công cụ ảnh
đầu tiên trong `vedee.tools.json` đã được cài, mỗi lần một ảnh, và quay về hình vector khi chưa cài công cụ nào hoặc một
lần gọi thất bại. Một hình đã vẽ có nền phẳng (không trong suốt), nên được hiện như một thẻ bo góc. Đạo diễn xem hình đã
vẽ trên cùng tờ với hình vẽ bằng code. Chuyển hình sang OpenAI, Google hay Antigravity qua bộ định tuyến provider là bước
sau ([docs/plan/providers.md](../plan/providers.md), mục 6; thứ tự ở [docs/plan/roadmap.md](../plan/roadmap.md)).

Mọi hình đã vẽ qua cùng các kiểm tra máy (`core/pipeline/raster.mjs`): PNG hoặc JPEG, cạnh ngắn ít nhất 1024 px, vuông,
các mép là màu giấy, có thứ gì đó ở giữa. Hình không qua bị bỏ và minh hoạ đó được vẽ bằng vector. Ai vẽ từng hình được
giữ trong `art/manifest.json` (`provenance`).

## Nộp không đồng bộ: hình vẽ ngoài Vedee

Một model mà Vedee không gọi trực tiếp được (một trợ lý trong cuộc trò chuyện, một agent trên máy khác) có thể vẽ các
minh hoạ raster rồi nộp lại (../plan/providers.md, mục 5). Mục cũ trong `vedee.tools.json` bật chế độ này và được đọc như
một người vẽ nộp không đồng bộ (`waitMinutes` là hạn chờ của nó):

```json
{ "image": [ { "name": "outside-painter", "satellite": true, "waitMinutes": 30 } ] }
```

Khi đó pha `art` vẽ các minh hoạ vector và chờ (`…` trong `vedee status`). Người vẽ đọc cần vẽ gì và nộp từng hình, theo
[docs/guide/provider-guide.md](../guide/provider-guide.md):

```bash
npm run vedee -- next <project> --json     # "orders" with handIn.via "submit": the request (prompt, style, page colour, laws) and the submit command
npm run vedee -- submit <project> art/<name> <file> --provider <provider> --model <model> [--snapshot <id>]
npm run vedee -- run <project>             # the art phase finishes; the director reviews as usual
```

Hình không qua kiểm tra bị từ chối kèm lý do và không có gì được ghi. Sau hạn chờ tính từ yêu cầu đầu tiên, những gì chưa
được nộp được vẽ bằng vector, nên không có gì treo mãi. Hiện nay mục đầu tiên của `image` có sẵn thì thắng, nên hãy liệt
kê người vẽ nộp không đồng bộ sau các công cụ Vedee chạy được (bộ định tuyến sẽ xếp nó cuối).

```bash
npm run vedee -- tools        # which image tool is detected
npm run vedee -- tools test   # ask it for one picture and report what came back
```

## Antigravity CLI (`agy`)

Cấu hình trong `vedee.tools.json`. Với mỗi ảnh Vedee chạy:

```
agy -p "<instruction with the absolute output path>" --add-dir <project art folder> --print-timeout 8m
```

Cài đặt trên máy chạy Vedee:

1. Cài Antigravity CLI và kiểm tra `agy --version`.
2. Đăng nhập một lần bằng cách chạy `agy` tương tác (hoặc đặt `"modelProvider": "gemini"` trong
   `~/.gemini/antigravity-cli/settings.json` và export `GEMINI_API_KEY`; riêng biến này thì không có tác dụng). Một lần
   chạy headless chưa xác thực thoát với "authentication required".
3. Chạy `npm run vedee -- tools test`.

Điều đã biết và điều chưa biết:

- Chế độ headless (`-p`), `--print-timeout` và đầu ra JSON lấy từ tài liệu của Google. Việc sinh ảnh qua công cụ
  `generate_image` của agent **không** có trong tài liệu chính thức; đó là cách một wrapper cộng đồng dùng CLI, và tích
  hợp này mới chỉ được chạy ở đây với một đồ giả thay cho `agy`, chưa bao giờ với công cụ thật.
- `agy` bỏ qua thư mục làm việc của shell, vì thế dùng đường dẫn tuyệt đối và `--add-dir`.
- Nó ghi JPEG dù tên file ghi gì (khoảng 1024×1024); Vedee đổi tên file cho khớp.
- Ở chế độ headless, một hành động cần phê duyệt bị từ chối lặng lẽ và lần chạy vẫn thoát với mã 0, nên Vedee coi "không
  có file nào được ghi" là thất bại. Nếu `tools test` báo vậy thì công cụ ảnh nhiều khả năng đã bị từ chối. Hai cách cho
  phép, theo thứ tự nên chọn:
  1. thêm các quy tắc hẹp vào `permissions.allow` trong `~/.gemini/antigravity-cli/settings.json` cho công cụ ảnh và cho
     việc ghi dưới thư mục `projects/` của kho này;
  2. thêm `"--dangerously-skip-permissions"` vào danh sách `run` trong `vedee.tools.json`. Việc này cho agent Antigravity
     chạy mọi lệnh và ghi mọi file như chính bạn. Prompt nó nhận chứa mô tả minh hoạ do một agent khác viết từ nghiên cứu
     trên web, nên chỉ làm vậy trên máy hay trong sandbox mà chấp nhận được. Cố ý không phải mặc định.
- Xem điều khoản của Antigravity trước khi chạy không giám sát theo lịch.
- Luật L-001 cấm yêu cầu vẽ bản đồ, và prompt nhắc lại điều đó, nhưng không gì kiểm được nội dung của một hình đã vẽ
  ngoài lần review của đạo diễn.

Để thêm công cụ khác, thêm một mục có `detect` (thoát 0 khi dùng được) và `run` (phải ghi một ảnh ra `{out}`; `{prompt}`
và `{outDir}` cũng được thay). Mục đầu tiên được dò thấy sẽ được dùng.
