# Bộ luật nền v2 — BẢN NHÁP (29/11/2026)

Trạng thái: chủ kênh duyệt ngày 29/11/2026 và đã vào `core/laws.json`. Ba quyết định kèm theo: (1) L-001 viết "…có Hoàng Sa, Trường Sa nhìn rõ, không bị che; chỉ vẽ qua bản đồ của Vedee"; (2) tầng 3 giữ các kiểm tra máy đã là số (`calm-motion`, `distinct-art-in-scene`, `art-parts-named` vẫn chặn), chỉ phần mơ hồ thành số mềm; (3) đo viền tương phản và "nhãn trên chính hình nó chỉ" để sau video nước mắm. Phần dưới là bản nháp trước khi duyệt, giữ làm lịch sử: những chỗ khác bản đã vào thì `core/laws.json` đúng.

## Vì sao đổi

Luật viết kiểu tuyệt đối ("không bị đè", "không chồng", "nhẹ, gần như không để ý") nhưng máy đo kiểu khác, và không
chỗ nào nói "đè bao nhiêu thì được". Agent làm quá tay hoặc bị báo oan; vài luật chồng ý nhau (L-004/L-009/L-013 đều là
"chữ đọc được"; L-001/L-002 cùng là bản đồ). Hướng chủ kênh đã duyệt: ba tầng.

| Tầng | Là gì | Máy làm gì |
|---|---|---|
| 1 | Luật cứng, ít | Bảo đảm bằng cấu trúc hoặc chặn cứng |
| 2 | Luật đọc được, có ngưỡng đo | Chặn khi vượt ngưỡng; luật nói rõ đo gì, ngưỡng bao nhiêu |
| 3 | Hướng dẫn phong cách | Không chặn; số đo chỉ để đạo diễn xem |

Mỗi luật dưới đây có: một câu, một ví dụ ĐƯỢC, một ví dụ KHÔNG ĐƯỢC, check (tên), ngưỡng.

## Bảng ánh xạ luật cũ → luật mới

Giữ số hiệu của luật còn lại để ít đổi nhất (`guard.test.mjs` ghim số hiệu và check, xem mục tác động).

| Luật cũ | Thành | Ý nào vào đâu / vì sao đổi |
|---|---|---|
| L-001 Hoàng Sa, Trường Sa | **L-001** (tầng 1) | Giữ nguyên ý: có đủ hai quần đảo, nhìn rõ. Vế "không bị thành phần nào che" thành "nhìn rõ" + check cấu trúc (xem lưu ý 1). |
| L-002 hoạ sĩ không vẽ bản đồ | gộp vào **L-001** | Cùng một ý: bản đồ chỉ qua bản đồ của Vedee. Hai check `no-illustrated-maps`, `no-map-libraries` chuyển sang L-001. |
| L-010 số trên màn hình | **L-010** (tầng 1) | Giữ. |
| L-014 điều chưa chắc không nói chắc | gộp vào **L-010** | Cùng gốc "sự thật": số và điều khẳng định phải có nguồn xác nhận. Hai check `certainty-from-verdict`, `caption-split` chuyển sang L-010. |
| L-004 tương phản | **L-004** (tầng 2, "chữ đọc được") | Giữ, thêm ngưỡng. |
| L-009 vùng phụ đề thoáng | gộp vào **L-004** | "Chữ đọc được" gồm cả nền không làm chìm chữ. Check `caption-zone-mask` (cấu trúc) chuyển sang L-004. |
| L-013 ký tự trong font | gộp vào **L-004** | Chữ vẽ ra ô trống/font lạ cũng là chữ không đọc được. Check `font-glyphs` chuyển sang L-004. |
| L-015 chữ không bị đè, sát mép, ngắt dòng, hiện xong | **L-015** (tầng 2, "chữ không bị che") | Giữ phần che/chồng/mép/ngắt dòng, thêm ngưỡng. |
| L-015, vế "hiện xong trước khi cảnh chuyển" | **L-017** mới (tầng 2) | Tách thành luật riêng vì không liên quan chuyện đè; renderer đã bảo đảm (#143) nên không còn phụ thuộc agent. |
| L-012 nhạc nhỏ hơn giọng 12 dB | **L-012** (tầng 2) | Giữ nguyên, vốn đã có ngưỡng đo. Trùng ý L-008 của kênh mẫu ("nhạc nhường giọng"): L-008 chỉ còn phần không đo được (không lời hát, không chói). |
| L-011 chuyển cảnh nhẹ | **L-011** (tầng 3) | Đổi "nhẹ, gần như không để ý" thành số (xem dưới). |
| L-003 mỗi thứ một hình | **L-003** (tầng 3) | Phong cách của Dựng cảnh, xem lưu ý 2. |
| L-016 hình không chứa chữ | **L-016** (tầng 3) | Giữ; vốn `check: null`, chỉ nói cho hoạ sĩ. |
| L-005..L-008 (kênh mẫu) | giữ nguyên | Luật kênh, không đụng. |

Không luật cũ nào mất ý: L-002, L-009, L-013, L-014 được gộp (số hiệu bỏ, check giữ); vế "hiện xong" của L-015 thành L-017.

## Tầng 1 — luật cứng

### L-001 Chủ quyền
> Bản đồ Việt Nam đúng chủ quyền Việt Nam: có Hoàng Sa, Trường Sa nhìn rõ; chỉ vẽ qua bản đồ của Vedee.

- ĐƯỢC: cảnh `map` hoặc hình `vietnam` của Vedee, cả nước có hai quần đảo. Hoạ sĩ cần "một vòng đất nước" thì xin cảnh `map`.
- KHÔNG ĐƯỢC: hình hoạ sĩ tự vẽ hình chữ S; thư viện bản đồ ngoài; hình nền toàn quốc thiếu quần đảo hoặc có chữ/hình khác phủ lên quần đảo.
- Check: `vietnam-shape`, `core-map`, `no-illustrated-maps`, `no-map-libraries` (đủ bốn, như hai luật cũ cộng lại).
- Ngưỡng: không có (hoặc có, hoặc không).

### L-010 Sự thật
> Mọi con số và mọi điều khẳng định trên màn hình có nguồn Biên tập trưởng đã xác nhận; điều chỉ xác nhận một phần hay chưa kiểm chứng thì nói rào đón, không đặt ở mở đầu, tiêu đề, nhãn.

- ĐƯỢC: nhãn "khoảng 1.000 đồng" khi lời đọc nói "khoảng 1.000 đồng" và claim đã `verified` (hoặc rào bằng "khoảng", "người ta kể").
- KHÔNG ĐƯỢC: "2 xu – 5 xu" lên nhãn khi lời đọc chỉ nói "vài xu"; "1859" ở cảnh spot; mở đầu "Hơn 150 năm trước…" dựa vào claim `partly`; phụ đề kết bằng "chưa" / "được xác minh." một mình.
- Check: `numbers-from-claims`, `numbers-in-text`, `spot-numbers`, `certainty-from-verdict`, `caption-split`.
- Ngưỡng: không có (số khớp đúng giá trị claim và lời đọc).

## Tầng 2 — luật đọc được, có ngưỡng

### L-004 Chữ đọc được
> Chữ không bị nền, vùng phụ đề hay ký tự lạ làm khó đọc: tương phản chữ/nền ≥ 7, vùng phụ đề thoáng, mọi ký tự có trong font kênh.

- Đo: tương phản WCAG của từng cặp màu mang chữ; vùng phụ đề (renderer làm mờ phông/hiệu ứng ở đó); ký tự (cmap của font).
- Ngưỡng: chữ thường/phụ đề/nhãn trên giấy hoặc thẻ ≥ 7; chữ trên nút màu và tiêu đề đỏ ≥ 3; dấu highlight ≥ 4,5; texture giấy không kéo ink/paper xuống dưới 7 (đúng các ngưỡng đang có trong `checkDirection`); ký tự thiếu trong font = 0.
- ĐƯỢC: ink `#2b2118` trên paper `#f6ecd9` (≈ 12). KHÔNG ĐƯỢC: chữ Hoa 粿條 không có trong Lexend; ink xám nhạt trên giấy kem.
- Check: `contrast`, `caption-zone-mask` (cấu trúc), `font-glyphs`.

### L-015 Chữ không bị che
> Chữ không chồng chữ, không bị hình che đáng kể, cách mép khung 24 px, tiêu đề ngắn không ngắt dòng.

- Đo (hộp thật ở các điểm kiểm tra ADR 0006, trên khung 1080×1920):
  1. chữ chồng chữ: đo **nét chữ thật** (`ink`), cho phép chạm ≤ 4 px mỗi chiều (nay: 8 px và dùng cả hộp pill của nhãn); các dòng cùng một khối (tiêu đề và phụ đề) được chạm dọc tới ¼ chiều cao một dòng;
  2. nhãn đè **chính hình nó chỉ**: không giới hạn (nhãn chỉ vào cái bát thì nằm trên cái bát);
  3. hình/trang trí đè lên chữ, hay nhãn đè hình **khác**: ≤ 15% diện tích chữ/nhãn, và chữ phải có viền tương phản (quầng giấy `textHalo`, check `text-halo`); vượt thì báo;
  4. cách mép khung ≥ 24 px; tiêu đề ≤ 24 ký tự một dòng, không tiêu đề nào ba dòng.
- ĐƯỢC: hơi nước từ phin che 10% chữ "Nội" có quầng giấy. KHÔNG ĐƯỢC: tờ giấy có ổ bánh che nửa dòng dưới của tiêu đề "Chưa vào mâm".
- Check: `layout`, `text-halo` (cấu trúc).

### L-017 Hiện xong trước khi cắt (mới)
> Mọi thành phần hiện xong trước khi cảnh chuyển.

- Đo: span xuất hiện kết thúc ≤ khung cuối của cảnh. Ngưỡng: 0 khung trễ.
- ĐƯỢC: nhãn cuối hiện xong ở khung 70/80. KHÔNG ĐƯỢC: nhãn còn đang hiện ở khung cắt (khung 100/80).
- Check: `layout` (nhánh `late`), cộng bảo đảm cấu trúc của renderer (#143) khiến lỗi này gần như không xảy ra.

### L-012 Giọng nghe rõ
> Khi có lời đọc, nhạc nền nhỏ hơn giọng ≥ 12 dB (LUFS). Giữ nguyên. Check: `voice-over-music`.

## Tầng 3 — hướng dẫn phong cách (không chặn)

| Luật | Thành hướng dẫn có số | Đi vào đâu |
|---|---|---|
| L-011 | Chuyển cảnh nhẹ: **máy quay đổi cỡ khung ≤ ±5%**; chữ/hình **vượt đà (overshoot) ≤ 3%** so với vị trí cuối; hiệu ứng nổi bật (iris, paper-tear) tối đa một cảnh mỗi video; không nghiêng, cắt dải, nhoè, lắc | Prompt Đạo diễn (direction) và Dựng cảnh, cùng bản ghi chú đạo diễn xem bằng mắt. Số đo ra từ `metrics`, không chặn |
| L-003 | Một thứ một hình trong một cảnh | Prompt Dựng cảnh |
| L-016 | Hình không chứa chữ | Prompt Hoạ sĩ |
| L-005..L-008 | giữ như cũ (luật kênh) | Luật kênh |

Cách đưa vào: `laws.json` thêm trường `tier` (1, 2, 3). `lawsFor` in tầng 1–2 như nay ("none may be broken") và in tầng 3 dưới
tiêu đề riêng "Phong cách, theo đúng số, vượt thì đạo diễn ghi chú, không chặn".

## Điểm cần chủ kênh quyết (không tự quyết được)

1. **L-001 "không bị che":** luật cũ nói rõ hơn ("không bị thành phần nào khác che lên"). Bản mới chỉ nói "nhìn rõ". Đề nghị: viết "nhìn rõ, không bị che" (vẫn đơn giản), vì check `vietnam-shape` hiện bảo đảm ở cấu trúc.
2. **Tầng 3 vs check đã ghim:** `guard.test.mjs` ghim `calm-motion` (L-011) và `distinct-art-in-scene`, `art-parts-named` (L-003). Hạ hai luật này thành "không chặn" là bỏ check, tức đúng loại việc guard chặn. Đề nghị: **giữ các check đó** (trần 1 cảnh đặc biệt, 2 focus, 1 morph; hình trùng tên) vì chúng đã là số; chỉ phần mơ hồ ("nhẹ") mới thành số mềm. Hay chủ kênh muốn bỏ hẳn?
3. **Viền tương phản (L-015, mục 3):** dữ liệu đo hiện chưa nói nhãn nào có quầng. Nguyên mẫu mặc định coi chữ có quầng khi vượt ngưỡng ≤ 15%; muốn đo thật cần probe ghi thêm `halo: true` (đổi renderer, tăng `core/VERSION`).
4. **"Nhãn đè chính hình nó chỉ":** hộp `art` hiện chưa có trường `for`. Nguyên mẫu chưa nới điểm này, cần probe ghi liên kết nhãn → hình.

## Tác động tới CHECK_SINCE / guard

- **`guard.test.mjs` (pin):** `BASE_LAW_IDS` còn L-002, L-009, L-013, L-014; `PINNED_CHECKS` ghi check theo luật cũ. Phải sửa: thêm bảng "đã gộp" (L-002→L-001, L-014→L-010, L-009/L-013→L-004), pin check theo luật mới, test vẫn kiểm không check nào mất. Sửa file này và `core/laws.json` đều gắn nhãn "cần chủ kênh".
- **`CHECK_SINCE`:** không đổi tên check nên không phải sửa; guard cấm sửa/xoá khoá có sẵn. Chỉ ngưỡng mới (nới) thay đổi cái bị báo: ngưỡng nới thì video cũ ít bị báo hơn, không cần entry. Nếu sau này thêm check mới (ví dụ `halo`), thêm khoá `CHECK_SINCE` với ngày đó, đúng quy ước.
- **Tham chiếu số hiệu:** nhắn lỗi có "[law L-009/L-013/L-014/L-002]" (`figures.mjs`, `storyboard.mjs`…), `core/workspace/template/CLAUDE.md` ("L-001 và L-002"), `CLAUDE.md`, `glossary.md`, `blueprint.md`, `docs/`: đổi cùng PR. `laws.test.mjs` kiểm id < L-100 và không trùng L-005..L-008: các id mới (L-017) hợp lệ.
- **Phát hành:** sửa luật + ngưỡng của check là tag ngay (CLAUDE.md, "luật hoặc check đổi"); ngưỡng `layout` đổi thì `core/VERSION` tăng, `vedee stamp --keep-picture` không dùng được nếu đổi pixel, nhưng đổi ngưỡng check không đổi pixel nên không đụng `picture`. Sau tag, mỗi workspace chạy `vedee check` mọi dự án.
- **Rà độc lập** cần khi mở PR thật (luật, check, prompt vai).

## Ngưỡng đã vào code

`core/pipeline/layout.mjs`: `LAYOUT_PROFILES` (`v2` = luật, mặc định; `v1` = hành vi cũ, chỉ để test cho thấy cái gì đổi). Đã so sánh trên 6 dự án studio (nhánh nháp `laws-v2`): v2 bỏ 2 lỗi (hơi nước ở cà phê trứng c01-s1; hình ở hủ tiếu c05-s1), không thêm lỗi nào. Hai dòng cùng một khối (cùng role `title`, hoặc chung gốc `data-path`) được chạm dọc tới ¼ chiều cao một dòng, vì dấu và đuôi chữ chạm dòng dưới (7–8 px ở cơm tấm, bánh mì, nước mắm).

Cần biết: ca thử Q1 "Trứng + cà phê" / "một món uống lạ" (chồng 18 px) trước đây bị báo; nay bị coi là dấu chạm vì ngưỡng khối là ¼ dòng (37 px ở dòng 148 px). Ca thử đã được đẩy lên chồng 58 px. Nếu muốn chặt hơn, hạ `blockTouch` (nhưng phải chạy lại trên video studio).

Chưa làm: viền tương phản thật, nhãn đè đúng hình nó chỉ (sau nước mắm), số đo máy quay ±5% và vượt đà ≤3% (hai số này chỉ nằm trong luật, chưa có máy đo).
