# Renderer: nền, âm thanh, hiệu ứng hình, cảnh

Bộ dựng vẽ gì và những kiểm tra nào giữ nó. Các tầng sân khấu, âm thanh, hiệu ứng hình, thư viện cảnh và các kiểm tra số liệu, chữ, và ghi chú nâng lên Remotion 5.0.

## Sân khấu: nền và phông cảnh

Thứ nằm sau các cảnh có bốn tầng (`core/renderer/stage.tsx`), tất cả do đạo diễn nghệ thuật quyết:

| Tầng | Thuật ngữ | Là gì | Phạm vi | Ai làm |
|---|---|---|---|---|
| 1 | **background** nền (base) | bảng màu `paper` đậm dần thành `paperDark` | cả video | đạo diễn nghệ thuật (bảng màu) |
| 2 | **background** chất liệu (texture) | một ô lặp mờ, đứng yên | cả video | hoạ sĩ (`art/background-tile.svg`) |
| 3 | **backdrop** phông cảnh | bối cảnh cho biết đang ở đâu; tối đa ba, mỗi cái gắn với các chương; trôi chậm để tạo chiều sâu | theo chương | hoạ sĩ (`art/backdrop-<name>.svg`, 1080×1920) |
| 4 | **ambience** không khí | chuyển động chậm trong không gian: `stars`, `fireflies`, `dust`, `embers`, `snow`, `rain`, `mist`, `sunbeams` | cả video | chọn từ catalog, kèm lượng |

"Background" là nền chung cả video; "backdrop" là bối cảnh sau chủ thể. Phông cảnh chuyển mờ chéo khi đổi chương; một
chương không có phông thì hiện nền trần, bản thân đó là một lựa chọn (những năm đói kém của một câu chuyện). Tầng 3 và 4
bị che ở dải nơi phụ đề và ô câu hỏi nằm (luật L-004), nên độ dễ đọc không phụ thuộc vào việc phông cảnh được vẽ cẩn thận
đến đâu. Hình nhỏ trong cảnh poll là một `emblem`, không phải phông cảnh.

## Âm thanh

Một kênh sở hữu một bộ âm thanh ở `channels/<id>/audio/`: `music/bed.wav` (nền nhạc lặp được) và `sfx/*.wav`. Kênh mẫu có thêm bốn tiếng CC0 của Kenney (`click`, `tap`, `switch`, `latch`), nguồn ở `audio/sfx/LICENSE.md`; `soundkit.py` không ghi đè chúng.
`python core/pipeline/soundkit.py <channel>` tổng hợp một bộ khởi đầu từ code (giai điệu ngũ cung gảy trên một lớp pad;
pop, tick, whoosh, stamp, ding). Thay bất kỳ file nào bằng file của bạn; tên mới là điều quan trọng.

- **Nhạc** chạy dưới cả video ở `audio.music.volume`, tăng lên `openVolume` ở chỗ giọng đọc im, và mờ dần ở hai đầu. Dưới
  giọng đọc nó phải nhỏ hơn giọng ít nhất 12 dB (luật L-007, kiểm tra `voice-over-music`): `vedee check` đo cả hai bằng
  ffmpeg (độ to EBU R128) và nói cần hạ âm lượng xuống bao nhiêu khi nó quá to.
- **Hiệu ứng thường lệ là tự động**: mỗi phần tử hiện theo một cue phát `audio.sfx.onCue`, mỗi lần đổi chương phát
  `onChapter`, và một kiểu cảnh có thể đặt tên âm thanh riêng cho một prop (con dấu đóng xuống, đường đi trên bản đồ vút
  qua). Các âm gần nhau dưới 5 khung hình được lược bớt.
- **Khoảnh khắc đặc biệt** thuộc về storyboard: một cảnh có thể mang `"sfx": [{ "sound": "ding", "at": "năm 1913" }]`.
- `vedee render` in độ to và đỉnh thật của bản mix cuối. Đỉnh trên −1 dBFS đi qua một bộ giới hạn (`alimiter`, hình được
  chép nguyên) trước khi ghi video, nên file đã duyệt không bao giờ bị méo (Q8).

## Hiệu ứng hình

Các lớp trong `core/renderer/vfx.tsx` và `core/renderer/marks.tsx`, được liệt kê trong catalog cảnh để pha storyboard dùng
được:

- **Chuyển cảnh** giữa các cảnh: `cut`, `fade`, `zoom`, `push-left`, `push-up`, `wipe` (10 khung hình, ease-out nhanh;
  cảnh đi mờ dần dưới cảnh đến), và hai kiểu đặc biệt, `iris` và `paper-tear` (18 khung hình, ease vào và ra; cảnh đi còn
  nguyên cho tới khi bị che). Luật L-008 (kiểm tra `calm-motion`): chuyển cảnh nên gần như không bị để ý, nên kiểu đặc
  biệt không bao giờ là mặc định của một định hướng và tối đa một cảnh của video được dùng. Lật trang, nan, quay nhanh và
  xoá kiểu đồng hồ đã được thử rồi bỏ vì làm video khó xem. Số khung hình nằm trong catalog (`transitionFrames`). `vedee
  check` đòi một cảnh dài ít nhất ba lần chuyển cảnh của nó; định hướng không được dùng lại cặp chuyển cảnh của dự án
  khác; và review của đạo diễn xem mọi cảnh đến với một chuyển cảnh chuyển động ở nửa chừng. Mặc định trong
  `channel.json` (`vfx.transition.scene` / `.chapter`), định hướng ghi đè; một cảnh có thể đặt `"transition"` riêng.
  Giọng đọc không bao giờ bị động tới: phụ đề và âm thanh là một lớp riêng.
- **Focus** (tập trung): một cảnh có thể mang `"focus": { "target": "center", "zoom": 1.5, "at": "cái nồi" }`: đến cue,
  máy quay tiến sát điểm đó (một target hiệu ứng) tới 1,2–2 lần trong khoảng một giây, rồi giữ, thay cho chuyển động máy
  quay chậm của cảnh. Nhịp tiến vào do ExpoScaleEase của GSAP, dùng như một hàm ease thường. Tối đa hai lần mỗi video
  (luật L-008, kiểm tra `calm-motion`). Tiêu đề của cảnh không phóng theo: nó được thu lại quanh cùng điểm
  (`CameraContext`), vì một tiêu đề rộng cả khung mà bị đẩy lại gần sẽ chạy ra khỏi hai mép.
- **Cảnh map**: một biểu tượng đặt trên đầu ghim hay tên của một marker được dời xuống góc dưới phải của marker, và một
  tuyến đường được vẽ nhanh hơn khi cần để tới marker của nó trước từ cuối cùng được đọc của cảnh.
- **Camera** (máy quay): một chuyển động chậm qua mỗi cảnh (`push-in`, `pull-out`, `drift-left`, `drift-right`, `none`),
  phóng tối đa `cameraScale` của L-008 (5%). `vfx.motion: "auto"` luân phiên push-in và pull-out; một cảnh có thể đặt
  `"motion"`.
- **Giới hạn máy quay** (`core/renderer/camera.ts`, luật L-008; nước mắm hook-s1, 29/11/2026): một cảnh nêu các hình có
  tên và dòng tiêu đề của nó nằm ở đâu lúc nghỉ, từ props, và cả chuyển động chậm lẫn focus đều không phóng hay dời xa
  đến mức bất kỳ khung nào trong số đó ra khỏi vùng an toàn (cách hai bên và đỉnh 24 px, phía trên phụ đề). Vì vậy một
  focus có thể tiến gần ít hơn nó xin. Một lượt, không đo, nên khung hình vẫn là hàm của số khung.
- **Hiệu ứng phủ** theo cue: `"effects": [{ "type": "sparkle", "target": "center", "at": "di sản" }]` với các loại
  `steam`, `sparkle`, `burst`, `spotlight`, `shake` và các target `center`, `left`, `right`, `top`. Một kiểu cảnh có thể
  có hiệu ứng tự động (con dấu đáp xuống làm rung khung).
- **Marks** (nét đánh dấu) trên một chữ, vẽ tay khi một cụm được đọc (`@remotion/rough-notation`): `"marks": [{
  "target": "chips.0.text", "style": "highlight", "at": "di sản" }]` với các style `circle`, `underline`, `highlight`,
  `strike`, `box`. Mỗi kiểu cảnh liệt kê trong catalog những chữ nào của nó đánh dấu được và mỗi chữ thuộc loại gì; mỗi
  loại chỉ cho các style đọc tốt trên nó (không box trên chip, vốn đã là một cái hộp). `vedee check` (kiểm tra `marks`)
  giữ điều đó, một cue được đọc sau khi chữ hiện, và tối đa 2 mark mỗi cảnh và 6 mỗi video. Định hướng đặt độ nguệch
  ngoạc của nét (`motion.markRoughness`) và kiểm tra mực vẫn đọc được trên một highlight.
- **Hoàn thiện**: hạt giấy đứng yên phủ lên mọi thứ (`vfx.grain`, 0 để tắt), và tuỳ chọn một chất liệu giấy vẽ bằng
  shader WebGL (`@remotion/effects` `paper`), nhân lên cả khung hình: `motion.paper` của định hướng cho loại (`paper`: sợi
  mịn và vài nếp gấp; `crumpled`: nếp nhăn và nếp gấp) và lượng (0 đến 0,4), và hoạ tiết được gieo từ id dự án. Kiểm tra
  định hướng bảo đảm phụ đề giữ độ tương phản 7 ở chỗ chất liệu tối nhất. Shader chạy **một lần mỗi dự án**: `vedee paper`
  (do `render`, `cover` và `studio` gọi khi cần) vẽ tờ giấy với `--gl=${VEDEE_GL:-swangle}` ra
  `media/paper-<kind>-<seed>.png`, được giữ cùng dự án như giọng đọc của nó và nằm trong vân tay của lần dựng. Video nhân
  hình đó lên từng khung và không cần WebGL. Chạy shader ở mỗi khung đã được thử trước: với WebGL phần mềm (máy này chỉ có
  vậy) nó dựng chậm hơn 58% và không cho cùng pixel hai lần.
- **Feel** (cảm giác): `motion.feel` của định hướng đặt cách nhãn, con dấu, minh hoạ và tiêu đề bật ra đến: `smooth` (một
  lò xo nhanh vượt nhẹ, như trước), `bouncy`, `snappy` hoặc `soft` (`wobbly` đã bị bỏ theo luật L-008: nó làm rung khung).
  Mỗi kiểu là một đường ease làm bằng CustomEase hoặc CustomBounce của GSAP (`core/renderer/gsap/feel.ts`) và được `pop()`
  dùng như một hàm thường trong `interpolate()` của Remotion, với độ dài riêng. `smooth` giữ nguyên đường cong gốc, nên
  các video trước dựng ra như cũ.
- **Kiểu tiêu đề**: `motion.titleStyle` của định hướng đặt cách tiêu đề lớn và từ ngữ đi vào: `pop` (nguyên khối, như
  trước), `rise-words` hoặc `rise-lines` (mỗi dòng nhô lên từ sau một mặt nạ; các kiểu từng chữ cái đã bị bỏ theo luật
  L-008 vì quá rối để đọc). `rise-lines` đo các dòng bằng `@remotion/layout-utils`, vì cách tách dòng của SplitText chia
  một tiêu đề căn giữa thành mỗi từ một dòng trong một lần dựng Remotion. `rise-words` dùng SplitText của GSAP trên một
  timeline GSAP tạm dừng mà Remotion tua tới từng khung (`@remotion/gsap`), trong `core/renderer/gsap/`, nơi duy nhất
  được import GSAP. Một từ giữ dấu tiếng Việt trong cả chữ NFC lẫn NFD. Tiêu đề có nét đánh dấu vẽ tay thì luôn là pop.
  Remotion không chính thức hỗ trợ plugin GSAP, nên `npm run test:render` dựng nó và fail trừ khi mỗi khung giống hệt khi
  lặp lại và khi dựng song song, và các tiêu đề có chuyển động.
- **Vẽ dần** (drawing on): với `motion.drawOn` của định hướng, mỗi minh hoạ được vẽ khi nó hiện: các đường viền được lần
  lượt từng nét bằng `evolvePath` (`@remotion/paths`), từ sau ra trước theo thứ tự của SVG, phần tô của mỗi hình vào khi
  đường viền của nó đã vẽ được nửa chừng (`core/renderer/draw.ts`); mũi tên của cảnh lineup được lần từ đuôi tới đầu. Chỉ
  SVG của hoạ sĩ được vẽ dần. Hình vẽ bằng code, trước hết là bản đồ của kênh, luôn hiện nguyên vẹn, nên đất nước không
  bao giờ hiện mà thiếu các quần đảo (L-001), dù chỉ một khung hình.

Mọi thứ ngẫu nhiên (vị trí lấp lánh, confetti, nét của một mark) được gieo từ id cảnh, nên các lần dựng vẫn giống hệt.

## Thế giới 3D của dự án

Một cảnh riêng của dự án (hoặc kênh) có thể là một thế giới three.js do chính nó viết (`defineWorld`, `World`,
`core/renderer/world.tsx`). Core đưa hình vào khung, cho đồng hồ và mốc lời; phụ đề, tiêu đề và bản đồ vẫn là của core, nằm trên
hình. Cách viết, quy tắc và cách dựng nhanh: [guide/world.md](../guide/world.md); quyết định: [ADR 0030](../adr/0030-project-worlds.md).

## Cảnh và kiểm tra

Các cảnh: core có `versus`, `stamp`, `spot`, `callouts`, `lineup`, `balance`, `poll`, và các cảnh số liệu `stat` (một con
số, các chữ số lăn vào chỗ như đồng hồ công-tơ-mét) và `compare` (2–4 thanh; một thanh có thể hiện con số trước đó như
một cái bóng nét đứt mà nó mọc vượt qua hay hụt lại, và mức thay đổi theo phần trăm như một viên thuốc xanh hoặc đỏ, phải
khớp với hai con số), và `journey` (một minh hoạ đi dọc một đường vẽ từ điểm đầu tới điểm cuối: GSAP MotionPath, trong
`core/renderer/gsap/`; chỉ đường mang tính biểu tượng, địa điểm thật đi vào cảnh map), `units` (biểu đồ đơn vị, ví dụ 13
trên 40 cửa hàng: mỗi đơn vị một dấu đi vào từ giữa, xếp theo `utils.distribute` của GSAP, rồi các dấu được đếm chuyển
sang màu nhấn; cả hai con số bị giữ theo luật L-002) và `morph` (một hình bóng biến thành hình khác bằng GSAP MorphSVG;
cả hai minh hoạ phải là hình bóng một path, kiểm tra `morph-silhouette`, yêu cầu ở hoạ sĩ và kiểm khi hình được vẽ và
trong `vedee check`; tối đa một cảnh mỗi video); `map` là của riêng core (bản đồ Việt Nam, luật L-001). Một kênh thêm cảnh
qua `index` và `catalog.json` của nó, và pha storyboard khi đó chọn được. Một dự án thêm thứ chỉ nó cần (một cảnh nó thử
nghiệm, như `tableau`) qua `index` và `projects/<id>/catalog.json` riêng, chỉ được thêm tên: các tên của bản đồ vẫn là
của core (kiểm tra `core-map`).

Số liệu trên màn hình bị giữ theo luật L-002 (kiểm tra `numbers-from-claims`): catalog liệt kê, dưới `figures`, mỗi
thuộc tính số của một cảnh và thuộc tính nêu dữ kiện nó đến từ. Dữ kiện đó phải là cái biên tập trưởng đã xác nhận và
được các beat của cảnh trích, và con số (nhân `scale`: nghìn, triệu, tỷ) phải xuất hiện trong dữ kiện đó và trong lời đọc
của cảnh, đọc theo kiểu Việt ("1.234,5", "1,2 triệu", "70%"). Số được viết theo `vi-VN`; một năm trơn được viết nguyên
và không đếm.

Cùng luật đó giữ mọi con số viết trong tiêu đề và nhãn của một cảnh (kiểm tra `numbers-in-text`): mỗi prop chuỗi được vẽ
(không phải cue, tên hình hay id dữ kiện) được đọc để tìm số, và mỗi số phải có trong một dữ kiện mà các beat của cảnh
trích và trong lời đọc của cảnh ("2 xu – 5 xu" dưới lời đọc nói "vài xu" thì fail).

Luật L-004 (kiểm tra `font-glyphs`): mọi chữ trên màn hình (tiêu đề và nhãn cảnh, nhãn và câu hỏi chương, phụ đề) chỉ
dùng ký tự mà phông của kênh vẽ được. Phông là file `.ttf` hoặc `.otf` mà `index.ts` của kênh import làm `fontUrl`; bảng
ký tự của nó (`cmap`) được `core/pipeline/glyphs.mjs` đọc. Kênh không nạp file phông riêng thì không bị kiểm; kênh nạp
định dạng khác (`.woff2`) bị từ chối cho tới khi đưa `.ttf` hoặc `.otf` của cùng phông.

Luật L-002 (kiểm tra `certainty-from-verdict`): một dữ kiện biên tập trưởng chỉ xác nhận một phần (`partly`) hoặc không
kiểm được (`unverified`) thì không bao giờ được nói chắc. Câu mở không bao giờ trích một dữ kiện như vậy, và một beat
trích nó phải mang một từ rào từ `HEDGES` trong `core/renderer/hedges.mjs`, bảng duy nhất mà các kiểm tra và bộ dựng dùng
chung ("khoảng", "có lẽ", "được cho là", "tương truyền"…, khớp theo cả từ). Trên màn hình (quyết định của chủ kênh,
29/11/2026, sau nước mắm c03-s2):

- Một chữ hiện số nêu dữ kiện nó đến từ bằng `claim`, trên chính object của nó hoặc của cảnh (kiểm tra `text-claims`):
  một dữ kiện biên tập trưởng đã xác nhận, được một beat của cảnh trích, nêu con số đó, mà lời đọc của cảnh cũng nói.
- Tác nhân không bao giờ tự gõ từ rào. Với dữ kiện `partly`, bộ dựng đặt một từ trước con số đầu tiên (`hedgeStoryboard`,
  kiểm tra cấu trúc `claim-hedge`): "Một năm" được vẽ là "Khoảng một năm", một năm trơn nhận "khoảng năm"; chữ đã có từ rào
  ở đó thì để nguyên.
- Dữ kiện `unverified` không bao giờ được hiện thành con số, không có gì từ dữ kiện `partly` được hiện ở cảnh mở đầu, và
  con số của cảnh `stat`, `compare` hay `units` vẫn chỉ đến từ dữ kiện đã xác nhận đầy đủ. Một số trong tiêu đề hay nhãn
  không nêu `claim` chỉ qua khi một dữ kiện đã xác nhận đầy đủ mà cảnh trích có nêu nó.

Luật L-005 (kiểm tra `layout` và `text-halo`): chữ lớn (tiêu đề, con số của biểu đồ đơn vị) mang một quầng màu giấy,
`textHalo` trong `core/renderer/scenes/parts.tsx`, để phông cảnh của chương mờ đi trước khi chạm tới các chữ (kiểm tra
cấu trúc: tiêu đề vẽ qua nó). Trước mỗi lần dựng, `vedee layout <project>` đặt từng cảnh riêng trong một trình duyệt
(composition `Layout`) và đo nó ở các điểm kiểm ([ADR 0006](../adr/0006-layout-checkpoints.md)): nơi mỗi hoạt ảnh nó báo
kết thúc, dọc theo mỗi chuyển động, và khi đã yên. `core/pipeline/layout.mjs` rồi fail chữ bị một minh hoạ hay đồ trang
trí vẽ đè lên, hai chữ chồng nhau, chữ cách mép khung dưới 24 px, tiêu đề từ 24 ký tự trở xuống mà chia hai dòng (hoặc
bất kỳ tiêu đề nào chia ba dòng), và bất cứ thứ gì còn đang hiện lúc cắt. Một lỗi được tính khi khung đã yên cho thấy nó
hoặc nó kéo dài quá hai điểm kiểm, vì một điểm kiểm sớm có thể bắt phần tử khác còn đang đến. Số đo được giữ trong
`work/layout.json`; dự án làm trước 28/11/2026 chỉ bị cảnh báo.

`core/pipeline/scene-catalog.json` (cộng `catalog.json` của kênh) mô tả mọi cảnh: nó dùng để làm gì và JSON Schema của
props. Pha storyboard chỉ chọn được từ catalog, và `vedee check` validate props theo nó. Một cảnh mới chưa dùng được với
pipeline cho tới khi nằm trong một catalog.

Minh hoạ là code (đăng ký trong `index` của dự án hay kênh) hoặc file `.svg` trong thư mục `art/` của dự án (viewBox `0
0 400 400`, không id/chữ/liên kết; đăng ký theo tên file). Các cảnh core đặt mọi minh hoạ theo tâm của một hộp 400×400.

## Nâng lên Remotion 5.0

Remotion 5.0 đổi vài mặc định. Vedee làm gì với từng cái:

- **Không gian màu** mặc định thành `bt709`. `remotion.config.ts` ghim `Config.setColorSpace("default")`, thứ Vedee luôn
  dựng bằng, nên nâng cấp không đổi màu của video nào. Chuyển sang `bt709` là một thay đổi có chủ ý riêng: mọi video dựng
  lại sẽ khác.
- **`--gl`** mặc định thành `angle`. Video không dùng WebGL (tờ giấy được vẽ một lần với `--gl` tường minh), nhưng thiết
  lập này có thể đổi cách Chrome vẽ một khung hình: sau khi nâng cấp, dựng các ảnh tĩnh của một dự án có sẵn và so với
  phiên bản trước, và chạy `npm run test:render`.
- **`inputProps`** thành bắt buộc cho `selectComposition()` và `getCompositions()`; test dựng truyền nó.
- `@remotion/light-leaks` và `@remotion/starburst` không còn được phát hành; Vedee không dùng cái nào.
- Nâng cấp bằng `npm run upgrade` (`remotion upgrade`), rồi cả quy trình đầy đủ trong `CLAUDE.md`: `tsc`, `eslint`, `npm
  test`, `npm run test:render`, `vedee check` cho mỗi dự án.
