// Gói Nghĩa (roadmap, làn P): checks on what a whole storyboard means to the viewer, each fed the faults of the bánh
// mì review (27/11/2026) that must fail and staging like phở's that must pass. Run with node --test.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveChannel } from "../pipeline/channel.mjs";
import { captionPhrases, videoSrt } from "../pipeline/captions.mjs";
import { captionRun, CHECK_SINCE, checkOf, checkScript, checkStoryboard, loadCatalog } from "../pipeline/phases.mjs";
import { estimateSeconds } from "../pipeline/phases/words.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(path.join(ROOT, "package.json"));
const Ajv = require("ajv");
const ajv = new Ajv({ allErrors: true });
const validateProps = (schema, props) => {
  const validate = ajv.compile(schema);
  return validate(props) ? [] : validate.errors.map((e) => `${e.instancePath} ${e.message}`);
};
const TEMPLATE = path.join(ROOT, "core/workspace/template");
const catalog = loadCatalog(TEMPLATE, "example");
const channel = resolveChannel(JSON.parse(fs.readFileSync(path.join(TEMPLATE, "channels/example/channel.json"), "utf8")));

const beatOf = (id, text, role = "body") => ({ id, role, text, say: "", highlights: [], breath: "short", claimIds: [], visual: "" });
/** One chapter per text, one beat each: c1/b1, c2/b2, … */
const story = (texts) => ({
  publish: { title: "t" },
  chapters: texts.map((text, i) => ({ id: `c${i + 1}`, label: "", question: "Vì sao?", beats: [beatOf(`b${i + 1}`, text, i === 0 ? "hook" : i === texts.length - 1 ? "cta" : "body")] })),
});
const scene = (id, type, beats, props) => ({ id, type, beats, props });
const spot = (n, art = `art${n}`, word = "Phở") => scene(`s${n}`, "spot", [`b${n}`], { art, word });
const stamp = (n, word = "Phở") => scene(`s${n}`, "stamp", [`b${n}`], { word, chips: [] });
const ART = new Set(Array.from({ length: 20 }, (_, i) => `art${i + 1}`));
/** The problems a storyboard gets from check `name`. */
const found = (name, scenes, texts, artParts = null) =>
  checkStoryboard({ scenes }, story(texts), catalog, validateProps, { knownArt: ART, artParts }).filter((p) => checkOf(p) === name);
const filler = (n) => Array.from({ length: n }, (_, i) => `Câu số ${i + 1} kể tiếp chuyện.`);

test("every check of the pack blocks new work only, from the day it came in", () => {
  for (const name of ["caption-split", "hook-short", "hook-not-spot", "title-in-narration", "spot-share", "spot-numbers", "art-reuse", "chapter-opens-drawn", "stamp-share"]) assert.ok(CHECK_SINCE[name], name);
});

describe("caption-split (law L-002)", () => {
  // The renderer never ends a phrase on a leaning word when another cut exists (core/renderer/phrases.mjs); this
  // check is the net under that, so what fails is a clause that leaves no other cut.
  const split = (text) => checkScript(story([text, "Bạn nghĩ sao?"]), null, channel).filter((p) => checkOf(p) === "caption-split");
  const cut = (text) => captionPhrases(text.split(/\s+/).map((w) => ({ w }))).map((p) => p.map((x) => x.w).join(" "));
  test("the captions are cut before \"vẫn chưa\", so the beat passes", () => {
    const text = "Nguồn gốc của chiếc bánh này đến nay vẫn chưa được xác minh.";
    assert.deepEqual(cut(text), ["Nguồn gốc của chiếc bánh", "này đến nay", "vẫn chưa được xác minh."]);
    assert.deepEqual(split(text), []);
  });
  test("a clause with no cut but after a leaning word fails, naming the word and both phrases", () => {
    const p = split("Và của là những các một chưa xong.");
    assert.equal(p.length, 1);
    assert.match(p[0], /beat b1: a caption ends on "những" \("Và của là những" \| "các một chưa xong\."\), so the next one reads alone \[law L-002\] \[check caption-split\]/);
  });
  test("a closing quote or bracket after the word does not hide it", () => {
    assert.match(split("Và của là “những” các một chưa xong.").join(), /ends on "“những" \("Và của là “những”"/);
    assert.match(split("Và của là (những) các một chưa xong.").join(), /ends on "\(những"/);
  });
  test("beats of one scene are cut together, as the video cuts them, and the fault goes to the beat it ends in", () => {
    const s = story(["Và của là những", "các một chưa xong.", "Bạn nghĩ sao?"]);
    assert.deepEqual(checkScript(s, null, channel).filter((p) => checkOf(p) === "caption-split"), [], "each beat alone cuts fine");
    const scenes = [{ id: "s1", type: "stamp", beats: ["b1", "b2"], props: { word: "Phở", chips: [] } }, stamp(3)];
    const p = checkStoryboard({ scenes }, s, catalog, validateProps, {}).filter((x) => checkOf(x) === "caption-split");
    assert.equal(p.length, 1);
    assert.match(p[0], /^scene s1: beat b1: a caption ends on "những" \("Và của là những" \| "các một chưa xong\."\)/);
    assert.deepEqual(checkStoryboard({ scenes: [stamp(1), stamp(2), stamp(3)] }, s, catalog, validateProps, {}).filter((x) => checkOf(x) === "caption-split"), [], "in two scenes they are cut apart");
  });
  test("ordinary sentences pass: phrases cut at commas, full stops, or after a word that can end one", () => {
    assert.deepEqual(split("Phở ra đời ở miền Bắc, rồi theo người đi khắp nơi."), []);
    assert.deepEqual(split("Sau đó có hai trường phái lớn là phở Hà Nội và phở Nam Định."), []);
    assert.deepEqual(split("Người Sài Gòn ăn bánh mì với pa tê và chả lụa mỗi sáng."), []);
    assert.deepEqual(split("Ông nói: “Nguồn gốc bánh mì đến nay vẫn chưa rõ.” Rồi ông im lặng hồi lâu."), []);
    assert.deepEqual(split("Có phải phở gà không? Không."), []);
  });
});

describe("a chapter's hold", () => {
  const held = (hold) => { const s = story(["Đêm có người gọi.", "Bạn nghĩ sao?"]); s.chapters[0].hold = hold; return s; };
  test("a silence within the limit passes; an empty, negative or endless one does not", () => {
    const found = (hold) => checkScript(held(hold), null, channel).filter((p) => p.includes("hold is"));
    assert.deepEqual([2.5, 15].flatMap(found), []);
    for (const bad of [0, -1, 15.5]) assert.equal(found(bad).length, 1, String(bad));
  });
  test("it counts in the estimated length", () => {
    const plain = story(["Đêm có người gọi.", "Bạn nghĩ sao?"]);
    assert.equal(estimateSeconds(held(4), channel).seconds, estimateSeconds(plain, channel).seconds + 4);
  });
});

describe("hook-short and hook-not-spot", () => {
  const hook = (text) => checkScript(story([text, "Bạn nghĩ sao?"]), null, channel).filter((p) => checkOf(p) === "hook-short");
  test("an opening sentence over 12 words fails", () => {
    assert.match(hook("Hơn một trăm năm trước, chiếc bánh mì đầu tiên được nướng ở Sài Gòn.").join(), /is 15 words; .* at most 12 \[check hook-short\]/);
  });
  test("12 words pass, and only the first sentence counts", () => {
    assert.deepEqual(hook("Trăm năm trước, bánh mì đầu tiên được nướng ở Sài Gòn."), []);
    assert.deepEqual(hook("Bánh mì đến từ đâu? Người ta kể rằng nó đến cùng những người lính Pháp và ở lại."), []);
  });
  test("an opening spot scene fails; another type passes, and a spot later is not the opening", () => {
    assert.match(found("hook-not-spot", [spot(1), stamp(2)], filler(2)).join(), /scene s1 opens the video with a spot scene/);
    assert.deepEqual(found("hook-not-spot", [stamp(1), spot(2)], filler(2)), []);
  });
});

describe("chapter-opens-drawn and stamp-share", () => {
  test("a chapter that opens on a card of text or a figure fails, the hook included, naming the scene and its chapter", () => {
    assert.match(found("chapter-opens-drawn", [stamp(1), spot(2)], filler(2)).join(), /scene s1 opens chapter c1 with a stamp/);
    const stat = scene("s2", "stat", ["b2"], { value: 5, label: "tô" });
    assert.match(found("chapter-opens-drawn", [spot(1), stat], filler(2)).join(), /scene s2 opens chapter c2 with a stat/);
  });
  test("a picture first and the card after it in the same chapter passes", () => {
    const s = story(filler(2));
    s.chapters[1].beats.push(beatOf("b3", "Câu số ba kể tiếp chuyện."));
    const p = checkStoryboard({ scenes: [spot(1), spot(2), stamp(3)] }, s, catalog, validateProps, { knownArt: ART });
    assert.deepEqual(p.filter((x) => checkOf(x) === "chapter-opens-drawn"), []);
  });
  const video = (n, stamps) => Array.from({ length: n }, (_, i) => (stamps.includes(i + 1) ? stamp(i + 1) : spot(i + 1)));
  test("more than a fifth of the scenes as stamps fails; a fifth passes, and one always may", () => {
    assert.match(found("stamp-share", video(10, [3, 6, 9]), filler(10)).join(), /3 of 10 scenes are stamps \(s3, s6, s9\); at most 2 \(20%\)/);
    assert.deepEqual(found("stamp-share", video(10, [3, 6]), filler(10)), []);
    assert.deepEqual(found("stamp-share", video(3, [2]), filler(3)), []);
  });
});

describe("title-in-narration", () => {
  const lineup = (title) => [scene("s1", "lineup", ["b1"], { title, items: [{ art: "art1", label: "Pháp" }, { art: "art2", label: "Việt" }] })];
  test("a title with words the scene does not say fails, naming them", () => {
    assert.match(found("title-in-narration", lineup("Ba giả thuyết"), ["Có hai cách kể về nguồn gốc."]).join(), /is mostly words its narration does not say \(ba, giả, thuyết\)/);
  });
  test("the closing call to comment may title itself its own way; the outro's other scenes may not", () => {
    const poll = (title, beat) => [scene("s2", "poll", [beat], { title, left: { art: "art1", label: "Có" }, right: { art: "art2", label: "Không" } })];
    const texts = ["Câu mở đầu.", "Còn bạn thì nghĩ sao?"];
    assert.deepEqual(found("title-in-narration", poll("Bình luận nhé!", "b2"), texts), []);
    assert.match(found("title-in-narration", [scene("s1", "lineup", ["b1"], { title: "Đổi tên, đổi dáng", items: [{ art: "art1", label: "Pháp" }, { art: "art2", label: "Việt" }] })], texts).join(), /Đổi tên, đổi dáng/);
  });
  test("a title in the narration's words passes, case and punctuation aside", () => {
    assert.deepEqual(found("title-in-narration", lineup("Hai cách kể"), ["Có hai cách kể về nguồn gốc."]), []);
    assert.deepEqual(found("title-in-narration", lineup("Ra đường"), ["Bánh mì bắt đầu đi khắp đường phố."]), [], "half the words said is enough");
  });
});

describe("spot-numbers (law L-002) and spot-share", () => {
  test("a number as a spot's word fails; a year belongs on a stamp", () => {
    assert.match(found("spot-numbers", [stamp(1), spot(2, "art2", "1859")], filler(2)).join(), /spot word "1859" is a number/);
    assert.deepEqual(found("spot-numbers", [stamp(1), spot(2)], filler(2)), []);
  });
  const video = (n, spotAt) => Array.from({ length: n }, (_, i) => (spotAt.includes(i + 1) ? spot(i + 1) : stamp(i + 1)));
  test("7 spot scenes of 15 fail", () => {
    assert.match(found("spot-share", video(15, [2, 4, 6, 8, 10, 12, 14]), filler(15)).join(), /7 of 15 scenes are spot .* at most 3 \(25%\)/);
  });
  test("phở: 2 of 16 pass; a quarter is the limit, and a short video may have one", () => {
    assert.deepEqual(found("spot-share", video(16, [5, 11]), filler(16)), []);
    assert.deepEqual(found("spot-share", video(8, [3, 6]), filler(8)), []);
    assert.equal(found("spot-share", video(8, [2, 4, 6]), filler(8)).length, 1);
    assert.deepEqual(found("spot-share", video(3, [2]), filler(3)), []);
  });
});

describe("art-reuse (law L-009)", () => {
  test("two scenes in a row on one picture fail", () => {
    const scenes = [spot(1, "art1", "Bánh mì"), scene("s2", "callouts", ["b2"], { art: "art1", callouts: [{ text: "Vỏ" }] })];
    assert.match(found("art-reuse", scenes, filler(2)).join(), /scenes s1 and s2, one after the other, both show "art1"/);
  });
  test("one picture in 6 scenes fails; in 3 it passes", () => {
    const at = (n, k) => Array.from({ length: n }, (_, i) => (i % 2 === 0 && i / 2 < k ? spot(i + 1, "art1", "Bánh mì") : stamp(i + 1)));
    assert.match(found("art-reuse", at(12, 6), filler(12)).join(), /illustration "art1" is in 6 scenes \(s1, s3, s5, s7, s9, s11\); at most 3/);
    assert.deepEqual(found("art-reuse", at(12, 3), filler(12)), []);
  });
  test("a picture among a lineup's items counts as shown, but only one-picture scenes count as in a row", () => {
    const items = (n, a) => scene(`s${n}`, "lineup", [`b${n}`], { items: [{ art: a, label: "Pháp" }, { art: `art${n + 10}`, label: "Việt" }] });
    assert.deepEqual(found("art-reuse", [items(1, "art1"), items(2, "art1")], filler(2)), []);
    assert.match(found("art-reuse", [items(1, "art1"), items(2, "art1"), items(3, "art1"), items(4, "art1")], filler(4)).join(), /in 4 scenes/);
  });
});

describe("art-parts-named (law L-009), on spot and lineup", () => {
  test("one picture under two labels fails: it shows two things as one", () => {
    const scenes = [spot(1, "art1", "Pa tê"), stamp(2), spot(3, "art1", "Chả lụa")];
    assert.match(found("art-parts-named", scenes, filler(3)).join(), /illustration "art1" is labelled as 2 different things \("Pa tê" in s1, "Chả lụa" in s3\)/);
  });
  test("a label that is not one of the picture's parts fails", () => {
    const scenes = [scene("s1", "lineup", ["b1"], { items: [{ art: "art1", label: "Nhân thịt" }, { art: "art2", label: "Rau" }] })];
    const p = found("art-parts-named", scenes, filler(1), new Map([["art1", ["Ổ bánh"]], ["art2", null]]));
    assert.equal(p.length, 1);
    assert.match(p[0], /items\.0\.label "Nhân thịt" is not what "art1" shows \(Ổ bánh\)/);
  });
  test("one label that contains the other names the same thing", () => {
    assert.deepEqual(found("art-parts-named", [spot(1, "art1", "Ổ ngắn"), stamp(2), spot(3, "art1", "Ổ ngắn vừa tay")], filler(3)), []);
    assert.match(found("art-parts-named", [spot(1, "art1", "Bánh"), stamp(2), spot(3, "art1", "Bánh tây")], filler(3)).join(), /labelled as 2 different things/, "a one-word label is not merged");
  });
  test("the same label on the same picture, or a picture without listed parts, passes", () => {
    const scenes = [spot(1, "art1", "Phở"), stamp(2), spot(3, "art1", "phở ")];
    assert.deepEqual(found("art-parts-named", scenes, filler(3), new Map([["art1", null]])), []);
  });
});

describe("the check cuts captions exactly as the video does", () => {
  // The .srt is cut like the video (captions.mjs: the same captionPhrases on each scene's timed words, which voice.py
  // makes from `text` split on spaces). A timeline built from the text alone gives the same words, so the phrases of
  // the .srt must be the phrases the check judges, scene by scene.
  for (const id of fs.readdirSync(path.join(ROOT, "core/tests/fixtures/synthetic"))) {
    test(`${id}: every phrase of the .srt is a phrase the check judges`, () => {
      const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, "core/tests/fixtures/synthetic", id, f), "utf8"));
      const script = read("4-script.json");
      const sb = read("6-storyboard.json");
      const beats = {};
      const clips = {};
      let t = 0;
      for (const ch of script.chapters) {
        const start = t;
        for (const b of ch.beats) beats[b.id] = { words: b.text.split(/\s+/).filter(Boolean).map((w) => ({ w, start: (t += 0.3) - 0.3, end: t })) };
        clips[ch.id] = { duration: t - start };
        t = 0;
      }
      const srt = videoSrt(script, sb.scenes, { beats, clips }, channel);
      const fromSrt = srt.trim().split(/\n\s*\n/).map((block) => block.split("\n").slice(2).join(" ").trim());
      const byId = new Map(script.chapters.flatMap((ch) => ch.beats.map((b) => [b.id, b])));
      const fromCheck = script.chapters.flatMap((ch) =>
        sb.scenes.filter((sc) => ch.beats.some((b) => b.id === sc.beats[0])).flatMap((sc) => captionRun(sc.beats.map((b) => byId.get(b))).map((p) => p.map((w) => w.w).join(" "))),
      );
      assert.deepEqual(fromCheck, fromSrt);
    });
  }
});

describe("whole storyboards (synthetic, core/tests/fixtures/synthetic)", () => {
  const studio = (id) => {
    const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, "core/tests/fixtures/synthetic", id, f), "utf8"));
    const sb = read("6-storyboard.json");
    const s = read("4-script.json");
    const artParts = new Map(read("6-art-brief.json").art.map((a) => [a.name, a.parts ?? null]));
    const all = [...checkScript(s, null, channel), ...checkStoryboard(sb, s, catalog, () => [], { artParts })];
    return (name) => all.filter((p) => checkOf(p) === name);
  };
  const alpha = studio("alpha");
  const delta = studio("delta");
  test("a clause that leans on its next words (\"…đến nay\" | \"vẫn chưa được xác minh.\") is cut so the net stays quiet", () => {
    assert.ok(!alpha("caption-split").some((p) => p.startsWith("beat c05-b3:")));
  });
  test("7 of 15 spot, c01-s1 and c01-s2 on one picture, long-bar-on-paper in 6 scenes", () => {
    assert.match(alpha("spot-share").join(), /7 of 15 scenes are spot/);
    assert.match(alpha("art-reuse").join(), /scenes c01-s1 and c01-s2, one after the other/);
    assert.match(alpha("art-reuse").join(), /"long-bar-on-paper" is in 6 scenes/);
  });
  test("labels on pictures that show no such parts; one picture under three labels", () => {
    const named = alpha("art-parts-named").join("\n");
    assert.match(named, /scene c02-s1: .*lists no parts/);
    assert.match(named, /scene c05-s2: .*lists no parts/);
    assert.match(named, /"long-bar-on-paper" is labelled as 3 different things/);
  });
  test("a clean storyboard passes the caption, spot-share and art-reuse checks", () => {
    for (const name of ["caption-split", "spot-share", "art-reuse"]) assert.deepEqual(delta(name), [], name);
  });
});
