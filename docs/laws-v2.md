# Bộ luật nền v2: chín luật, ba tầng (29/11/2026)

Chủ kênh duyệt cấu trúc này ngày 29/11/2026. Tài liệu này là chỗ đọc lịch sử: bảng luật cũ → mới, ngưỡng, ví dụ.
Luật chính thức nằm trong [`core/laws.json`](../core/laws.json) (`vedee law list`).

## Vì sao đổi

Luật cũ viết kiểu tuyệt đối ("không bị đè", "không chồng", "nhẹ, gần như không để ý") nhưng máy đo kiểu khác, và không
chỗ nào nói "đè bao nhiêu thì được". Agent lúc làm quá tay, lúc bị báo oan trên video đã duyệt; vài luật chồng ý nhau.
Nay: ít luật hơn, mỗi luật một câu ngắn, con số máy đọc nằm ở một chỗ, và chỉ tầng 1 cùng việc vượt ngưỡng tầng 2 mới chặn.

| Tầng | Là gì | Máy làm gì |
|---|---|---|
| 1 | Cứng: chủ quyền, sự thật, tôn trọng và pháp lý | Chặn khi vi phạm; `tolerance` rỗng `{}` nghĩa là không dung sai |
| 2 | Có ngưỡng đo: đọc được, bố cục, thời điểm, âm thanh | Chỉ chặn khi **vượt** ngưỡng; lỗi nhỏ trong ngưỡng không chặn |
| 3 | Hướng dẫn phong cách: nhịp chuyển động, hình | Hướng dẫn cho agent và đạo diễn; check đã là số vẫn chặn |

## Cấu trúc một luật trong `core/laws.json`

`id`, `tier` (1, 2, 3), `group` (tên tiếng Anh kebab-case), `rule` (một câu ngắn, tiếng Việt), `tolerance` (chỉ các
ngưỡng chấp nhận mà check đọc, `{}` là không dung sai; hằng số vẽ của renderer không nằm ở đây), `applies`, `check`
(mảng tên check, hoặc `null`: chưa có máy kiểm), `blocks` (`true`, hoặc một bảng `{ tên-check: true }` khi mỗi check chặn riêng
như ở tầng 3), `unchecked` (phần của luật chưa có máy kiểm và ai giữ: Biên tập trưởng hay đạo diễn), `why`, `origin`,
`merged` (số hiệu **cũ** mà luật này thay).

- **Một nguồn số.** Ngưỡng của check đọc từ `tolerance` qua `core/pipeline/tolerance.mjs`; `layout.mjs`, `checkDirection`
  (tương phản), `checkStoryboard` (calm-motion, art-reuse), `checkVoiceOverMusic` không gõ lại số. Con số của L-008 (máy quay ±5%, vượt đà ≤3%) nằm trong `tolerance` dù chưa có máy đọc (đạo diễn xem); `rule` không chứa số. Riêng `edge` (24 px) cũng là hằng số `TEXT_EDGE` của renderer: `kit.test.mjs` ghim hai số bằng nhau.
- **Thứ tự** trong file và khi in (`vedee law list`, prompt vai): tầng 1 → 3, trong tầng theo độ nghiêm trọng; luật kênh sau (từ L-101).
- **Prompt vai** chỉ nhận câu `rule` và `why`, không nhận bảng ngưỡng; agent biết con số qua thông báo lỗi của check. Tầng 3 in dưới tiêu đề riêng ("Style guidance").
- **`blocks` ở tầng 3.** Chủ kênh quyết (29/11): check đã là số (`calm-motion`, `distinct-art-in-scene`, `art-parts-named`, `art-reuse`) **vẫn chặn**. `blocks` của L-008 và L-009 là bảng theo từng check; phần mơ hồ ("nhẹ", "máy quay ±5%", "vượt đà ≤3%") là hướng dẫn, chưa có máy nên không chặn.
- **Chủ quyền cố định là Việt Nam** (chủ kênh quyết): `rule` là câu chung về nước sở tại, chi tiết Việt Nam (Hoàng Sa, Trường Sa nhìn rõ không bị che, đủ đảo, không đường lưỡi bò, "Biển Đông") nằm trong `why` và trong core, và giá trị nằm trong core; kênh KHÔNG có khoá `sovereignty` trong `channel.json` hay `channel-defaults.json`; mở cho nước khác cần ADR riêng.

## Bảng ánh xạ 16 luật cũ → 9 luật mới

Số hiệu mới đánh lại L-001…L-009, nên **số cũ mang nghĩa khác**: luôn đọc qua `merged`. (Luật kênh L-005…L-008 của kênh mẫu
cũng đã gộp lên luật nền, kênh mẫu không còn luật kênh nào.)

| Luật cũ | Là gì | Thành | Ý nào vào đâu / vì sao đổi |
|---|---|---|---|
| L-001 | Hoàng Sa, Trường Sa, nhìn rõ không bị che | **L-001 sovereignty** | Giữ nguyên ý, tổng quát hoá thành "nước sở tại"; chi tiết Việt Nam nằm trong core (đủ đảo, không đường lưỡi bò, "Biển Đông"). |
| L-002 | Hoạ sĩ không tự vẽ bản đồ | **L-001** | Cùng một ý: bản đồ chỉ vẽ qua bản đồ của Vedee. Hai check `no-illustrated-maps`, `no-map-libraries` sang L-001. |
| L-010 | Số trên màn hình từ dữ kiện đã xác nhận | **L-002 truth** | Giữ. |
| L-014 | Điều chưa chắc không nói chắc | **L-002** | Cùng gốc "sự thật". Check `certainty-from-verdict`, `caption-split` sang L-002. Ý mới: lời khuyên sức khoẻ, an toàn thực phẩm, rủi ro của hướng dẫn tự làm. |
| L-005 (kênh mẫu) | Không chân dung người thật | **L-003 respect-legal** | Từ luật kênh mẫu lên luật nền; không có máy kiểm. |
| L-006 (kênh mẫu) | Không dùng bản quyền của bên khác | **L-003** | Như trên. |
| L-007 (kênh mẫu) | Không chế giễu vùng miền, nhóm người | **L-003** | Như trên. Ý mới: thương hiệu cụ thể, chỉ dẫn địa lý, chính trị, tôn giáo. |
| L-004 | Tương phản chữ/nền | **L-004 readable** | Giữ, ghi ngưỡng. |
| L-009 | Vùng phụ đề thoáng | **L-004** | "Đọc được" gồm cả nền không làm chìm chữ. Check `caption-zone-mask` (cấu trúc) sang L-004. |
| L-013 | Ký tự có trong font | **L-004** | Ký tự thiếu = chữ không đọc được. Check `font-glyphs` sang L-004. |
| L-015 | Chữ không bị che, chồng, sát mép, ngắt dòng | **L-005 layout** | Giữ, thêm ngưỡng. |
| L-015 (vế cuối) | Hiện xong trước khi cảnh chuyển | **L-006 timing** | Tách ra: không liên quan chuyện đè; renderer đã bảo đảm (#143), check `layout` (nhánh `late`) bắt phần còn lại. |
| L-012 | Nhạc nhỏ hơn giọng ≥12 dB | **L-007 sound** | Giữ nguyên số. |
| L-008 (kênh mẫu) | Nhạc nhường giọng, không lời hát, không chói | **L-007** | Gộp với L-012; phần không lời hát, không tiếng chói chưa có máy kiểm. |
| L-011 | Chuyển cảnh, chuyển động nhẹ | **L-008 calm-motion** | "Nhẹ" đổi thành số (xem dưới). |
| L-003 | Mỗi đối tượng một hình riêng | **L-009 art** | Giữ; check `distinct-art-in-scene`, `art-parts-named`, `art-reuse` vẫn chặn. |
| L-016 | Hình không chứa chữ | **L-009** | Gộp "hình" lại một luật; vốn không có máy kiểm cho hình raster. |

Không luật cũ nào mất ý (L-005 cũ: "người chỉ vẽ dạng hình đơn giản, không rõ mặt" nay nằm trong `rule` của L-003; phần máy giữ là cảnh `units`, còn lại đạo diễn giữ). L-001 áp dụng cả cho `script`: lời đọc cũng phải đúng chủ quyền. Ý mới thêm ở L-001, L-002, L-003, L-007 chưa có máy kiểm (ghi trong `origin` của từng luật): chỉ nói cho agent, Biên tập trưởng và đạo diễn giữ.

## Chín luật

### Tầng 1

**L-001 `sovereignty`**: Mọi hình ảnh về lãnh thổ, bản đồ, biên giới, biển đảo tôn trọng chủ quyền của nước sở tại (Việt Nam, cố định trong core); không vẽ hay nói điều trái với quan điểm chính thức của nước đó.
- ĐƯỢC: cảnh `map` hoặc hình `vietnam` của Vedee: đủ đảo, Hoàng Sa, Trường Sa nhìn rõ, biển ghi "Biển Đông".
- KHÔNG ĐƯỢC: hoạ sĩ tự vẽ hình chữ S; thư viện bản đồ ngoài; hình toàn quốc thiếu quần đảo hay bị che; đường lưỡi bò.
- Check: `vietnam-shape`, `core-map`, `no-illustrated-maps`, `no-map-libraries`. Đường lưỡi bò và tên "Biển Đông": chưa có máy kiểm.
- Ngưỡng: không (`{}`).

**L-002 `truth`**: Không nói chắc điều chưa chắc; số trên màn hình đúng dữ kiện đã xác nhận; không đưa lời khuyên sức khoẻ, an toàn thực phẩm chưa có nguồn; hướng dẫn tự làm có rủi ro thì nói rõ rủi ro.
- ĐƯỢC: nhãn "khoảng 1.000 đồng" khi lời đọc nói đúng vậy và claim đã xác nhận.
- KHÔNG ĐƯỢC: "2 xu – 5 xu" lên nhãn khi lời đọc chỉ nói "vài xu"; mở đầu khẳng định điều claim chỉ xác nhận một phần; "món này chữa được bệnh" không nguồn.
- Check: `numbers-from-claims`, `numbers-in-text`, `spot-numbers`, `certainty-from-verdict`, `caption-split`. Phần sức khoẻ, an toàn thực phẩm, rủi ro: chưa có máy kiểm.
- Ngưỡng: không.

**L-003 `respect-legal`**: Không chế giễu vùng miền hay nhóm người; không chân dung người thật, người chỉ vẽ dạng hình đơn giản, không rõ mặt; không dùng thứ có bản quyền; không chê hay quảng cáo ngầm một thương hiệu, cơ sở cụ thể; tên chỉ dẫn địa lý dùng đúng nghĩa; không đụng chính trị, tôn giáo ngoài dữ kiện cần thiết.
- ĐƯỢC: người vẽ dạng hình đơn giản, không rõ mặt; nhắc tên một món có chỉ dẫn địa lý đúng nghĩa.
- KHÔNG ĐƯỢC: giọng điệu giễu "dân vùng X"; logo hay nhân vật của hãng khác; "quán Y ngon nhất, đừng đến quán Z".
- Check: không (`null`): Biên tập trưởng và đạo diễn giữ. Đã đặt ở **luật nền** (chủ kênh quyết); phương án thay thế là để làm luật kênh (mỗi kênh tự giữ), đã bị loại vì rủi ro này không thuộc lựa chọn của kênh.
- Ngưỡng: không.

### Tầng 2

**L-004 `readable`**: Chữ luôn đọc được: tương phản đủ mạnh, vùng phụ đề thoáng, mọi ký tự có trong font của kênh.
- Ngưỡng: `contrastText` 7 (ink/paper, ink/card, và ink/paper dưới texture giấy), `contrastLarge` 3 (chữ trên nút màu, tiêu đề đỏ), `contrastHighlight` 4,5 (ink trên dấu highlight), `missingGlyphs` 0; vùng phụ đề do renderer làm thoáng (cấu trúc).
- ĐƯỢC: ink đậm trên giấy kem (≈12). KHÔNG ĐƯỢC: chữ Hoa 粿條 không có trong Lexend; ink xám nhạt trên giấy kem.
- Check: `contrast`, `caption-zone-mask`, `font-glyphs`.

**L-005 `layout`**: Chữ không bị che đáng kể, không chồng chữ khác, không sát mép khung; tiêu đề ngắn không ngắt dòng.
- Ngưỡng (1080×1920): `coverShare` 0,15 (hình hay trang trí che ≤15% diện tích chữ), `coverTouch` 8 px (chạm mỏng hơn thế là nét viền), `textTouch` 4 px (chữ không nền chồng chữ không nền, đo nét chữ thật `ink`); nhãn có nền (pill: label, stamp, chip) đo cả HỘP với `coverTouch` 8 px; `blockTouch` 0,25 (title, subtitle, tagline của cùng một khối tiêu đề chạm dọc tới ¼ chiều cao một dòng vì dấu và đuôi chữ; hai chip cùng một danh sách không phải một khối), `edge` 24 px, `titleOneLine` 24 ký tự (tiêu đề ngắn hơn không ngắt dòng, không tiêu đề nào ba dòng), `seenOpacity` 0,5. (`labelSizeSpread` 0,15 đã bỏ ngày 30/11/2026: nhãn anh em cùng một cỡ là bảo đảm của renderer, ADR 0013.)
- ĐƯỢC: hơi nước che 10% chữ "Nội"; dấu của dòng trên chạm 8 px vào phụ đề cùng khối. KHÔNG ĐƯỢC: tờ giấy có ổ bánh che nửa dòng dưới tiêu đề "Chưa vào mâm"; hai nhãn có nền chồng nhau 40 px dù nét chữ không chạm.
- Check: `layout`, `text-halo` (cấu trúc). "Nhãn được nằm trên chính hình nó chỉ" hiện đúng vì máy chỉ báo hình vẽ đè lên chữ; chưa đo liên kết nhãn → hình, để sau video nước mắm.

**L-006 `timing`**: Mọi thứ hiện xong trước khi cắt cảnh.
- Ngưỡng: `lateFrames` 0.
- ĐƯỢC: nhãn cuối hiện xong ở khung 70 của cảnh 80 khung. KHÔNG ĐƯỢC: nhãn còn đang hiện ở khung cắt.
- Check: `layout` (nhánh `late`), cộng bảo đảm của renderer (#143).

**L-007 `sound`**: Giọng đọc luôn nghe rõ: nhạc nền thấp hơn giọng, không lời hát, không tiếng chói.
- Ngưỡng: `voiceOverMusicDb` 12 (LUFS, khi có lời đọc).
- ĐƯỢC: nhạc dưới giọng 17 dB (phở, hủ tiếu, cà phê trứng). KHÔNG ĐƯỢC: nhạc chỉ thấp hơn 6 dB; nhạc có lời hát.
- Check: `voice-over-music`. Không lời hát, không tiếng chói: chưa có máy kiểm.

### Tầng 3

**L-008 `calm-motion`**: Hướng dẫn: chuyển cảnh và chuyển động nhẹ, người xem gần như không để ý; không nghiêng, cắt dải, nhoè hay lắc nội dung; hiệu ứng nổi bật chỉ dành cho một chỗ ngoặt của câu chuyện; check đã là số vẫn chặn.
- Ngưỡng (`tolerance`): `specialTransitionsPerVideo` 1, `focusPerVideo` 2, `morphPerVideo` 1 (máy chặn); `cameraScale` 0,05 (máy quay ±5% cỡ khung) và `overshoot` 0,03 (vượt đà ≤3%) chưa có máy đo, đạo diễn giữ.
- ĐƯỢC: push-in 3%, tiêu đề chững lại đúng chỗ. KHÔNG ĐƯỢC: lật trang mỗi chương, chữ lắc, nhảy từng chữ cái.
- Check: `calm-motion` (vẫn chặn).

**L-009 `art`**: Mỗi đối tượng được gọi tên có một hình riêng; hình không chứa chữ, số, biển hiệu hay logo.
- Ngưỡng: `artMaxScenes` 3 (một hình tối đa 3 cảnh; hai cảnh liền nhau không cùng hình chính).
- ĐƯỢC: ba món khác nhau, ba hình khác nhau. KHÔNG ĐƯỢC: một ổ bánh mì dùng cho sáu thứ; biển hiệu có chữ trong hình.
- Check: `distinct-art-in-scene`, `art-parts-named`, `art-reuse` (vẫn chặn). Hình raster không chứa chữ: chưa có máy kiểm (hình vector đã bị `checkSvg` cấm `<text>`).

## Tác động

- **`core/workspace/template`**: `channels/example/laws.json` thành `{ "laws": [] }`; `CLAUDE.md` của template đồng bộ với `CLAUDE.md` của repo (luật chủ quyền, sự thật, pháp lý thì thêm luật; lỗi hình, bố cục, thời gian thì thêm bảo đảm cấu trúc và ca kiểm dựng lại cảnh thật, không thêm luật).
- **Workspace đã có luật kênh L-005…L-008** (kênh `vedee` của studio): `loadLaws` từ chối id trùng luật nền, nên sau khi nâng Vedee, `vedee check` và `vedee law list` báo lỗi cho tới khi studio bỏ bốn luật đó khỏi `channels/vedee/laws.json` (đã nằm trong L-003 và L-007). Studio cần một PR riêng ngay sau khi Vedee gắn tag; chưa gộp thì studio giữ tag cũ.
- **`guard.test.mjs`**: ghim theo luật cũ → mới: mọi số hiệu cũ phải nằm trong `merged` của một luật, và luật đó phải giữ các check cũ; chín luật đứng đầu theo thứ tự. File này và `core/laws.json` đều gắn nhãn "cần chủ kênh".
- **`CHECK_SINCE`**: không đổi (tên check không đổi). Ngưỡng nới (layout) chỉ làm video cũ ít bị báo hơn.
- **Số hiệu trong mã, prompt, docs**: đổi theo nghĩa (không đổi máy móc) trong mã, test, README, `CLAUDE.md`, `core/workspace/template/CLAUDE.md`, glossary, blueprint, docs đang dùng. ADR, roadmap, kế hoạch hợp đồng và host-mode là tài liệu lịch sử: giữ số cũ, đầu mỗi file có ghi chú "số hiệu luật là số cũ" trỏ về bảng trên.
- **Chú thích trong `core/renderer/`** còn số hiệu cũ và được để nguyên (đổi chú thích cũng đổi vân tay renderer, buộc tăng version và stamp, mà không có gì mới để vẽ); danh sách ở mô tả PR, dọn ở lần tăng version sau.
- **Sau khi gộp và tag**: mỗi workspace chạy `vedee check` mọi dự án.
