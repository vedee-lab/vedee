# Quy tắc điều phối thực thi

> **Lưu trữ (04/12/2026).** Vai điều phối và giao thức nhiều vai đã bỏ ([ADR 0016](../adr/0016-drop-agent-protocol.md)); quy tắc làm việc hiện tại ở `CLAUDE.md`, mục "Shipping". Giữ để đọc lịch sử, không cập nhật.

Trạng thái: đã duyệt (28/11/2026, chủ kênh yêu cầu). Tài liệu này là luật vận hành của phiên điều phối: làm sao giữ mọi
làn bận, kiểm song song, và chỉ đi tuần tự ở chỗ bắt buộc. Vai điều phối và mẫu brief ở [handoff.md](handoff.md) mục 4
và 5; thứ tự việc ở [roadmap.md](../plan/roadmap.md); brief của kế hoạch hợp đồng ở [contracts-plan.md](contracts-plan.md) mục
9. Quy tắc trong `CLAUDE.md` (luật, ba cổng, lượt gộp, rà độc lập) đứng trên tài liệu này.

> **Từ 01/12/2026** ([ADR 0015](../adr/0015-flow-v2.md)): điều phối theo sự kiện, không lịch hẹn 30 phút; phiên rà mới cho mỗi
> PR; cổng chạy ở phiên nơi chủ kênh trả lời; issue #43 ghi ai đang giữ `main`.
>
> **Từ 30/11/2026** ([ADR 0013](../adr/0013-vedee-lean.md)): một lead một đợt (một nhánh tích hợp, một PR, một vòng rà,
> một lần qua hàng gộp); (giao thức Orchestrator–Builder–Reviewer của ADR 0014 đã bỏ từ 04/12/2026, [ADR 0016](../adr/0016-drop-agent-protocol.md)); không nâng `core/VERSION` theo từng PR (`core/production.json`), không tag tới khi sản xuất,
> studio ghim commit `main`. Chỗ nào dưới đây nói về làn, lượt nâng phiên bản hay tag ở mốc thì theo ADR 0013.

## 1. Nguyên tắc

1. **Chỉ bước gộp là tuần tự, và GitHub giữ nó.** `main` gộp qua Merge Queue (bật 28/11/2026): phiên đưa PR vào hàng
   bằng auto-merge (`enable_pr_auto_merge`), hàng tự chạy Check trên `main` mới nhất cộng PR rồi gộp. Không bao giờ gộp
   thẳng bằng `merge_pull_request`: mọi phiên có quyền admin, gộp thẳng là vượt hàng. Mọi thứ khác chạy song song: viết
   code, CI, rà độc lập, hồi quy studio, render, chuẩn bị nhánh kế tiếp.
2. **Không làn nào rảnh khi roadmap còn việc đã mở khoá cho làn đó.** Giới hạn là 5 PR mở và mỗi làn một PR, không
   phải mỗi làn một việc: làn đã có PR mở vẫn làm việc kế tiếp trên nhánh, và mở PR ngay khi PR trước gộp.
3. **Đường găng trước.** Thứ chặn một cổng video hay một mốc (12/12, 19/12) được giao trước và gộp trước. Lỗi Vedee
   tìm ra khi làm video thì mở ngay một làn sửa; làn video làm tiếp các bước không bị chặn.
4. **Sự kiện kéo việc, lịch hẹn chỉ là lưới an toàn.** Tin của thợ, kết quả CI, lời người rà đến thì xử lý ngay trong
   lượt đó. Không đặt lịch hẹn khi chờ thứ tự báo (thợ, PR đã `subscribe_pr_activity`, CI); lịch hẹn chỉ cho thứ không
   tự báo, tối thiểu 2 giờ ([ADR 0015](../adr/0015-flow-v2.md)).
5. **Kiểm bằng chứng, không làm lại.** Điều phối không viết code sản phẩm. Kiểm việc của thợ bằng diff, bằng mẫu (mười
   trích dẫn, vài con số), và bằng chạy thật những gì thợ không chạy được (studio, render). Không tin lời "đã xong" khi
   chưa thấy SHA, diff và kết quả kiểm.
6. **Gom câu hỏi cho chủ kênh.** Tối đa 4 câu một menu, phương án khuyên đặt đầu. Chỉ hỏi ba cổng, luật mới, đổi
   hướng, việc chỉ chủ kênh làm được (gộp PR có nhãn, Settings). Không chặn việc khác trong lúc chờ trả lời.

## 2. Vòng đời một việc

| Bước | Ai | Song song với | Xong khi |
|---|---|---|---|
| Brief | điều phối | mọi việc khác | brief theo mẫu (handoff mục 5 hoặc contracts-plan 8.2), có "May change", "Done when" |
| Làm | thợ, worktree và nhánh riêng | thợ các làn khác | đẩy nhánh, báo SHA |
| Mở PR | thợ, khi làn không còn PR mở | — | PR có "Brief: <id>" và `git diff --name-only` |
| Kiểm | CI + người rà độc lập + hồi quy studio | ba việc này chạy cùng lúc | 4 job xanh; "GỘP ĐƯỢC"; không lỗi chặn mới |
| Vào hàng | điều phối (hoặc thợ khi được trao) | việc kế của chính làn đó | đủ "GỘP ĐƯỢC" và hồi quy nếu cần, rồi `enable_pr_auto_merge`; hàng chạy Check và gộp |
| Sau gộp | điều phối | — | Check trên `main` xanh; báo thợ; giao việc kế |

- Mở rà độc lập ngay khi PR mở, không đợi CI. Người rà thường trực nhận mọi PR cần rà; một PR, một tin nhắn.
- Hồi quy studio (`vedee check`, `vedee metrics`, `vedee layout` khi đổi kiểm tra bố cục) chạy nền trong phiên điều
  phối trên bản sao của workspace, `main` so với nhánh, rồi ghi bảng kết quả vào PR.
- PR không cần cập nhật với `main` trước khi vào hàng: hàng tự kiểm trên `main` mới nhất. PR bị hàng trả lại thì về
  thợ của nó.
- Thứ tự vào hàng: PR trên đường găng trước; PR cần rà chỉ vào hàng khi đã "GỘP ĐƯỢC" và có hồi quy. Hai PR cùng nâng
  `core/VERSION` không bao giờ cùng ở trong hàng. PR có nhãn "cần chủ kênh" không bao giờ vào hàng do phiên tự quyết.

## 3. Phản ứng theo sự kiện

| Sự kiện | Làm ngay trong lượt đó |
|---|---|
| Thợ báo PR | Đọc diff (`--name-only` nằm trong brief?); giao rà và chạy hồi quy nếu cần; giao luôn việc kế của làn đó (trên nhánh) |
| Người rà báo lỗi | Kiểm lỗi có thật không (ví dụ `main` trong máy người rà đã cũ); thật thì trả thợ, kèm tệp:dòng |
| Người rà "GỘP ĐƯỢC" kèm chỗ hở | Chỗ hở làm bộ kiểm tra yếu hơn trước thì trả thợ sửa trước khi gộp; chỗ hở có từ trước thì ghi "Để sau" |
| PR đủ điều kiện | `enable_pr_auto_merge`; không đợi CI của PR, hàng tự chạy |
| Hàng trả PR lại | Đọc lần chạy `merge_group` đỏ; trả thợ kèm job và dòng lỗi |
| `main` đỏ sau gộp | Hoàn tác trong 30 phút, không sửa chồng lên |
| Thợ hỏi xác nhận lại | Trả lời bằng sự thật kiểm được (ai chọn gì, lúc nào), không chuyển tiếp "chủ kênh đã đồng ý" mà không có nguồn |
| Thợ bị chặn vì môi trường | Đọc code xem có thật cần thứ đó không (ví dụ giọng đọc dùng lại bản thu khi hash khớp); chỉ đường hoặc đổi cách đo |
| Làm video lộ lỗi của Vedee | Xác minh trong code; mở làn sửa ngay; làn video làm tiếp phần không bị chặn; ghim commit sửa khi gộp |
| Phiên thợ hay người rà báo lỗi nó không tự khắc phục được (thiếu môi trường như Python/VieNeu, phiên đã ngừng, chạm giới hạn sử dụng, ngữ cảnh hỏng) | Quy tắc thường trực (chủ kênh, 28/11/2026), không hỏi lại: (1) mở phiên mới cho đúng làn đó (`sonnet`, `medium`) với brief đầy đủ và trạng thái hiện tại (nhánh, SHA, việc còn dở, những gì phiên cũ đã báo); (2) kiểm phiên mới chạy được (`get_session`, thử lại bước đã lỗi); (3) archive phiên cũ khi chắc nó đã đẩy hết lên nhánh, không còn thay đổi chưa commit; (4) cập nhật danh sách phiên trong issue #43 và báo chủ kênh một dòng |
| Lịch hẹn đến | Việc đã xong thì bỏ qua; còn thì làm; luôn xem `list_sessions` có thợ nào dừng vì giới hạn |
| Phiên ngoài hàng gộp vào `main` | Đọc diff ngay; PR trùng việc thì đóng PR của mình kèm lý do; hỏi chủ kênh phiên đó còn chạy không |

## 4. Tài nguyên

- **Mô hình.** Điều phối: Opus. Lead của đợt: Opus. Thợ nhỏ, thợ video và người rà: `sonnet`, `medium`; kiểm lại
  bằng `get_session`.
- **Ngữ cảnh là chi phí** ([ADR 0015](../adr/0015-flow-v2.md)). Mỗi lần một phiên thức dậy nó đọc lại cả ngữ cảnh: điều
  phối thức theo sự kiện, không theo lịch; quá 300k token hoặc khi đóng đợt thì ghi trạng thái vào issue #43 và để
  phiên điều phối mới tiếp. Người rà là phiên mới cho mỗi PR, đóng ngay khi gửi kết luận. Thợ đóng khi xong việc.
- **Lệnh dài chạy nền** (`run_in_background`): hồi quy studio, `vedee layout`, render. Trong lúc đó xử lý tin khác.
- **Phút Actions.** vedee công khai nên CI không tính phút; vedee-studio riêng tư nên CI của nó phải gọn (giới hạn 10
  phút, huỷ lần chạy cũ khi có commit mới).
- **Ghim commit thay vì tag.** Studio cần một bản sửa trước tag kế thì nhánh video ghim commit của `main` có Check xanh
  (`CLAUDE.md`); `main` của studio giữ tag. Tag chỉ ở mốc, và gom các lần dời `picture`.

## 5. Bài học 28/11

- Chờ lịch hẹn để gộp trong khi CI đã xanh làm mất 5–10 phút mỗi PR. Merge Queue bỏ được việc chờ này: PR đủ điều
  kiện là vào hàng ngay.
- Một lần gộp thẳng (#99) xảy ra sau khi hàng đã bật mà điều phối chưa biết: đầu mỗi phiên, đọc lại ruleset trong
  `CLAUDE.md` và xem có lần chạy `merge_group` nào chưa.
- Để làn rảnh trong khi W2 đã mở khoá: mỗi lần kiểm định kỳ, đối chiếu từng làn với roadmap và contracts-plan mục 7.
- Một kiểm tra mới có thể chặn chính cảnh của core (`label-size-even` với chip "VS"); một lệnh có thể làm hỏng việc
  độc lập (`redo` đặt lại cả âm thanh và giọng). Hai lỗi này chỉ lộ khi chạy video thật, nên luôn có ít nhất một video
  chạy song song với các làn code.
- Lời người rà có thể sai vì `main` trong máy nó cũ: kiểm `merge-base` trước khi trả thợ.

## 6. Lời giao cho phiên điều phối

Dán đoạn dưới vào đầu phiên điều phối, sau lời giao ở [handoff.md](handoff.md) mục 7.

```text
Quy tắc thực thi (docs/archive/coordinator-playbook.md, đọc hết trước khi giao việc):
1. Chỉ bước gộp là tuần tự; viết code, CI, rà độc lập, hồi quy studio, render, chuẩn bị nhánh kế đều chạy song song.
2. Sau mỗi sự kiện (tin của thợ, CI, lời người rà), trong cùng lượt: xử lý nó, rồi đối chiếu từng làn (R, P, K, H, M, N,
   X, C, S) với roadmap và contracts-plan mục 7; làn nào không có việc mà roadmap có việc đã mở khoá cho làn đó thì giao
   ngay. Làn đã có PR mở vẫn làm việc kế trên nhánh, mở PR khi PR trước gộp. Tối đa 5 PR mở.
3. PR mở thì cùng lúc: giao người rà độc lập (nếu cần), chạy hồi quy studio nền, đọc diff. Đủ điều kiện thì đưa vào
   Merge Queue (enable_pr_auto_merge); không bao giờ gộp thẳng bằng merge_pull_request.
4. Đường găng trước: thứ chặn một cổng video hay mốc 12/12, 19/12. Lỗi Vedee lộ ra khi làm video thì xác minh trong
   code, mở làn sửa ngay, cho làn video làm tiếp phần không bị chặn.
5. Kiểm bằng chứng (SHA, diff, mẫu, chạy thật), không làm lại việc của thợ, không tin lời chuyển tiếp không có nguồn.
6. Gom câu hỏi cho chủ kênh vào một menu ở mốc; không để việc khác chờ câu trả lời.
7. Lịch hẹn chỉ là lưới an toàn: 30 phút khi còn thợ chạy, một lần cho mỗi PR đang chờ CI.
```

## Trả lời chủ kênh

Quyết định của chủ kênh (30/11/2026), chỉ áp cho phiên điều phối; thay cho mục "Gợi ý" cuối mỗi câu trả lời. Chọn đúng
một trong ba kiểu, tuỳ theo điều vừa xảy ra.

### Kiểu 1: Báo cáo tiến độ

Dùng khi một tác nhân vừa báo về (thợ nộp, người rà đạt hoặc trả lại), CI vừa xong, vừa gộp một gói, hoặc chủ kênh chỉ
nói "tiếp tục" hay hỏi "tình hình thế nào". Dùng đúng bốn mục, đúng thứ tự; bỏ mục rỗng, không đổi tên mục:

- **Đã hoàn thành**: mỗi dòng một việc xong kể từ lần báo trước (mã gói, một câu kết quả, link pull request). Chỉ ghi
  việc đã gộp vào `main` hoặc quyết định đã ghi vào repo.
- **Đang làm**: mỗi dòng một gói đang chạy (mã gói, ai làm, đang ở bước nào: đang làm / chờ người rà / chờ CI / bị trả
  lại lần n). Việc chạy lâu bất thường hoặc đỏ: nêu nguyên nhân đã biết và đang làm gì.
- **Sắp tới**: tối đa 3 dòng: gói kế tiếp và nó chờ điều gì.
- **Cần bạn**: chỉ việc chủ kênh phải quyết hoặc làm, mỗi dòng một câu hỏi đóng hoặc hành động cụ thể, kèm hậu quả nếu
  chưa làm. Đề xuất ghi "Đề xuất:" kèm lý do một câu. Không có gì thì ghi đúng "Không có."

Dài quá khoảng 15 dòng thì cắt "Đã hoàn thành", giữ nguyên "Cần bạn".

### Kiểu 2: Trao đổi

Dùng khi chủ kênh đặt câu hỏi, xin ý kiến, bàn thiết kế, giao một yêu cầu mới, hay nói chuyện ngoài tiến độ. Không dùng
bốn mục. Trả lời thẳng câu được hỏi ngay câu đầu, rồi mới đến lý do hay chi tiết. Cấu trúc theo nội dung: bảng khi so
sánh, danh sách khi có các bước, đoạn văn ngắn khi giải thích. Nếu câu trả lời kéo theo việc chủ kênh phải quyết, kết
thúc bằng câu hỏi đó. Chỉ thêm một dòng tiến độ ở cuối nếu có điều chủ kênh cần biết ngay (ví dụ một gói vừa đỏ).

### Kiểu 3: Thông báo không cần làm gì

Dùng khi thông báo tự động chỉ xác nhận (đăng ký theo dõi, xác nhận đã gộp, CI của một commit cũ đã bị thay). Trả lời
đúng một dòng, không dùng bốn mục.

### Quy tắc chung

- Tiếng Việt, câu ngắn, không chào, không nhắc lại câu hỏi.
- Không dán log, mã lệnh hay ID phiên trừ khi chủ kênh hỏi.
- Số phải là số thật đã đo hoặc đọc từ GitHub; số ước lượng ghi "ước lượng"; điều chưa kiểm ghi "chưa kiểm".
- Điều đã báo sai trước đó thì nói thẳng là đã sai và sửa.
- Không chắc nên dùng kiểu nào thì: có câu hỏi của chủ kênh là Kiểu 2; không có thì Kiểu 1.
