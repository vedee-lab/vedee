// How captions are cut into phrases (core/renderer/phrases.mjs): one rule for the video and its .srt. The cut never
// falls after a word that leans on the next one when another cut exists (law L-014; bánh mì c05-s2, 27/11/2026),
// which the caption-split check then only has to catch where no other cut exists.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { bound, canEndPhrase, captionPhrases, PHRASE_WORDS } from "../renderer/phrases.mjs";
import { captionPhrases as srtPhrases } from "../pipeline/captions.mjs";

const cut = (text) => captionPhrases(text.split(" ").map((w) => ({ w }))).map((p) => p.map((x) => x.w).join(" "));

describe("caption phrases", () => {
  test("cà phê trứng outro-s1: \"nước ngoài\" is not cut in two, and a phrase does not open with a trailing particle", () => {
    // main cut "…nước" | "ngoài gọi là tiramisu dạng lỏng."
    for (const text of ["Một trang ẩm thực nước ngoài gọi là tiramisu dạng lỏng.", "Trên một trang ẩm thực nước ngoài gọi là tiramisu dạng lỏng.", "Có trang ẩm thực nước ngoài gọi là tiramisu dạng lỏng."]) {
      const phrases = cut(text);
      assert.equal(phrases.join(" "), text);
      for (const [i, p] of phrases.slice(0, -1).entries()) {
        const [a, b] = [p.split(" ").at(-1), phrases[i + 1].split(" ")[0]];
        assert.ok(!bound(a, b), `"${p}" | "${phrases[i + 1]}" cuts a word apart`);
      }
    }
    for (const text of ["Cậu ấy làm việc chăm chỉ mãi rồi quá lắm rồi", "Món này ngon đấy nhé"]) {
      const phrases = cut(text);
      assert.equal(phrases.join(" "), text);
      for (const p of phrases.slice(1)) assert.ok(!["lắm", "nhé", "đấy", "quá"].includes(p.split(" ")[0]) || phrases.length === 1, `"${p}" opens with a trailing particle`);
    }
  });

  test("cà phê trứng outro-s2: the syllables of one word are never cut apart", () => {
    assert.ok(bound("phô", "mai") && bound("Cà", "phê,") && bound("cô", "la") && !bound("phô", "bò") && !bound("mai", undefined));
    // Six words and a seventh: the even cut would fall between "phô" and "mai".
    for (const text of ["Nó dùng nhiều phô mai kem tươi nhé", "Họ trộn trứng với phô mai rồi đánh bông lên", "Nó có vị ngọt béo như phô mai kem tươi mới làm xong"]) {
      const phrases = cut(text);
      assert.equal(phrases.join(" "), text);
      for (const [i, p] of phrases.slice(0, -1).entries()) assert.ok(!bound(p.split(" ").at(-1), phrases[i + 1].split(" ")[0]), `"${p}" | "${phrases[i + 1]}" cuts a word apart`);
    }
  });

  test("bánh mì c05-s2: \"vẫn chưa\" stays with \"được xác minh.\"", () => {
    assert.deepEqual(cut("Nguồn gốc của chiếc bánh này đến nay vẫn chưa được xác minh."), ["Nguồn gốc của chiếc bánh", "này đến nay", "vẫn chưa được xác minh."]);
  });

  test("no phrase ends on a leaning word when another cut exists, and none is longer than six words", () => {
    for (const text of [
      "Câu chuyện bánh mì có từ thời Pháp nhưng chưa được xác minh.",
      "Người Sài Gòn ăn bánh mì mỗi sáng và mỗi tối trong suốt nhiều năm liền không chán.",
      "Ai cũng nhớ mùi của ổ bánh mì nóng giòn buổi sáng ở góc phố quen.",
    ]) {
      const phrases = cut(text);
      assert.equal(phrases.join(" "), text, "no word lost or moved");
      for (const p of phrases) assert.ok(p.split(" ").length <= PHRASE_WORDS, p);
      for (const p of phrases.slice(0, -1)) assert.ok(canEndPhrase(p.split(" ").at(-1)), `"${p}" ends on a leaning word`);
    }
  });

  test("a clause of six words or fewer is one phrase; punctuation still cuts", () => {
    assert.deepEqual(cut("Phở ra đời ở miền Bắc, rồi theo người đi khắp nơi."), ["Phở ra đời ở miền Bắc,", "rồi theo người đi khắp nơi."]);
  });

  test("an ellipsis, and a stop before a closing quote, end a clause", () => {
    assert.deepEqual(cut("Người ta kể rằng… Phở có từ thời ấy."), ["Người ta kể rằng…", "Phở có từ thời ấy."]);
    assert.deepEqual(cut("Ông nói: “Chưa ai biết rõ.” Rồi ông im lặng hồi lâu."), ["Ông nói: “Chưa ai biết rõ.”", "Rồi ông im lặng hồi lâu."]);
  });

  test("a leaning word that ends a clause with punctuation may end a phrase", () => {
    assert.ok(canEndPhrase("không?"));
    assert.ok(canEndPhrase("rằng…"));
    assert.ok(!canEndPhrase("chưa”"));
    assert.ok(!canEndPhrase("chưa"));
    assert.ok(!canEndPhrase("Của"));
  });

  test("the .srt uses the same rule as the video", () => {
    assert.equal(srtPhrases, captionPhrases);
  });
});
