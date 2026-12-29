/* global Buffer */
/* eslint-disable @remotion/non-pure-animation -- "transition" here is storyboard data under test; nothing in this file animates */
// `npm test`: the machine checks that enforce the laws (core's base laws and the channel's own), each fed cases
// that must pass and cases that must fail. A check that quietly stops catching its fault would let that fault back
// into a video, so these run after every change (CLAUDE.md). Run with node's own test runner: node --test.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveChannel } from "../pipeline/channel.mjs";
import { MAX_MOVING_PARTS, moveOffset, flipIndex, moveProblems, moveTransform, pivotOf } from "../renderer/moves.mjs";
import { channelFontFile, channelGlyphs, fontRanges, missingGlyphs, projectTitleFontFile, titleFontProblems } from "../pipeline/glyphs.mjs";
import { checkPlace, CAPTIONS_FROM } from "../pipeline/phases/open-stage.mjs";
import { checkRasterImage, checkRasterPixels, decodeRgbPng, RASTER_RULES, SAMPLE } from "../pipeline/raster.mjs";
import { svgPartsOf } from "../pipeline/phases/storyboard.mjs";
import { makePng, subjectOn } from "./make-png.mjs";
import { hasNumber, hedgeStoryboard, hedgeText, kindOf, startsNumber } from "../renderer/hedges.mjs";
import { checkArtBrief, checkDirection, checkScript, HEDGES, isHedged, checkNames, checkOf, loadBaseLaws, STRUCTURAL_CHECKS, unknownChecks, splitBySince, withParts, checkMapNames, checkSilhouette, checkStoryboard, checkSvg, checkVoiceOverMusic, checkVoicePace, classifyReview, cleanSvg, figuresIn, loadCatalog, projectVoice } from "../pipeline/phases.mjs";
import { checkTableau } from "../pipeline/phases/tableau.mjs";
import { checkRepeatedLine } from "../pipeline/phases/words.mjs";
import { brandsIn, checkBrandNames } from "../pipeline/brands.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(path.join(ROOT, "package.json"));
const Ajv = require("ajv");
const ajv = new Ajv({ allErrors: true });
const validateProps = (schema, props) => {
  const validate = ajv.compile(schema);
  return validate(props) ? [] : validate.errors.map((e) => `${e.instancePath} ${e.message}`);
};
// The template channel stands in for a channel, so these tests need nothing outside Vedee itself.
const TEMPLATE = path.join(ROOT, "core/workspace/template");
const catalog = loadCatalog(TEMPLATE, "example");
const fixtureDirection = JSON.parse(fs.readFileSync(path.join(ROOT, "core/pipeline/test-fixtures/direction.json"), "utf8"));

// One chapter whose beats say the things the cases below need.
const script = {
  chapters: [
    {
      id: "c1",
      beats: [
        { id: "b1", text: "Năm 1913, mỗi bát phở giá 2 xu.", claimIds: ["c1"] },
        { id: "b2", text: "Nay có khoảng 1,2 triệu người ăn phở, 70% là người trẻ.", claimIds: ["c2"] },
        { id: "b3", text: "Hôm nay, 13 trong 40 quán vẫn bán phở gánh.", claimIds: ["c3"] },
        { id: "b4", text: "Từ gánh rong trên phố, phở dần vào quán và có biển hiệu riêng.", claimIds: [] },
        { id: "b5", text: "Nhìn kỹ cái nồi nước dùng, rồi chuyện năm 2024.", claimIds: [] },
        { id: "b6", text: "Hồi đó một bát phở chỉ vài xu.", claimIds: ["c1"] },
        { id: "b7", text: "Gần đây, phở được ghi danh là di sản.", claimIds: ["c4"] },
        { id: "b8", text: "Quán bán từ 600 tỷ lên 795 tỷ, tăng 32,5%; xe gánh từ 150 tỷ xuống 120 tỷ, giảm 20%.", claimIds: ["c5"] },
      ],
    },
  ],
};
const claims = [
  { id: "c1", text: "Năm 1913 mỗi bát phở giá 2 xu, có bát 3 xu." },
  { id: "c2", text: "Khoảng 1.200.000 người ăn phở mỗi ngày; 70% dưới 35 tuổi." },
  { id: "c3", text: "Khảo sát: 13 trong 40 quán vẫn bán phở gánh." },
  { id: "c4", text: "Tháng 8/2024, phở được ghi danh là di sản phi vật thể quốc gia." },
  { id: "c9", text: "Có 999 quán." },
  { id: "c5", text: "Doanh thu quán: 600 tỷ năm trước, 795 tỷ năm nay (tăng 32,5%); xe gánh: 150 tỷ còn 120 tỷ (giảm 20%)." },
];

// Checks on how a whole storyboard reads (gói Nghĩa); the cases below that are about something else use a few spot
// scenes on one picture, so these are left to their own cases ("meaning: …").
const MEANING_CHECKS = ["hook-not-spot", "title-in-narration", "spot-share", "spot-numbers", "art-reuse", "scene-share", "chapter-opens-drawn", "stamp-share"];
/** The problems a storyboard of these scenes gets, without the beat-coverage ones (the cases cover only some beats). */
const problemsOf = (scenes, { claimList = claims } = {}) =>
  checkStoryboard({ scenes }, script, catalog, validateProps, { claims: claimList, knownArt: new Set(["a", "b", "vietnam"]) }).filter(
    (p) => !p.includes("must cover the script") && !p.includes("cover the script's") && !MEANING_CHECKS.includes(checkOf(p)),
  );
const scene = (id, type, beats, props, extra = {}) => ({ id, type, beats, props, ...extra });
const directionProblems = (motion, palette = {}) =>
  checkDirection({ ...fixtureDirection, backdrops: [], palette: { ...fixtureDirection.palette, ...palette }, motion: { ...fixtureDirection.motion, ...motion } }, catalog, [], script);

describe("figuresIn: numbers read the Vietnamese way", () => {
  test("thousands dot, decimal comma, scale words, percent", () => {
    assert.deepEqual(figuresIn("1.234,5 tấn, 5.000 đồng, 1,2 triệu người, 2 tỷ USD, 70%, 45 phần trăm"), [
      { value: 1234.5, percent: false },
      { value: 5000, percent: false },
      { value: 1200000, percent: false },
      { value: 2000000000, percent: false },
      { value: 70, percent: true },
      { value: 45, percent: true },
    ]);
  });
  test("years and ranges stay separate numbers", () => {
    assert.deepEqual(figuresIn("khoảng 1907–1910, tháng 8/2024").map((f) => f.value), [1907, 1910, 8, 2024]);
  });
});

describe("numbers-from-claims (law L-002)", () => {
  const stat = (props, beats = ["b1"]) => [scene("s1", "stat", beats, { label: "giá một bát", ...props })];
  test("a figure the claim and the narration both state passes", () => {
    assert.deepEqual(problemsOf(stat({ value: 2, unit: "xu", claim: "c1" })), []);
    assert.deepEqual(problemsOf(stat({ value: 1.2, scale: "triệu", claim: "c2" }, ["b2"])), []);
    assert.deepEqual(problemsOf(stat({ value: 1913, claim: "c1" })), []);
  });
  test("a rounded figure is caught", () => {
    assert.match(problemsOf(stat({ value: 2.5, unit: "xu", claim: "c1" })).join(), /not in claim c1.*L-002/);
  });
  test("a percentage that is not one is caught", () => {
    assert.match(problemsOf(stat({ value: 2, unit: "%", claim: "c1" })).join(), /L-002/);
  });
  test("a claim the scene's beats do not cite is caught", () => {
    assert.match(problemsOf(stat({ value: 999, claim: "c9" })).join(), /not cited by the beats of this scene/);
  });
  test("an unknown claim is caught", () => {
    assert.match(problemsOf(stat({ value: 2, claim: "c7" })).join(), /not one the editor confirmed/);
  });
  test("a figure in the claim but not said is caught", () => {
    assert.match(problemsOf(stat({ value: 3, unit: "xu", claim: "c1" })).join(), /not said in this scene's narration/);
  });
  test("no research, no figures", () => {
    assert.match(problemsOf(stat({ value: 2, claim: "c1" }), { claimList: null }).join(), /no confirmed research/);
  });
  test("a unit chart checks both figures, and value against total", () => {
    const units = (props) => [scene("s1", "units", ["b3"], { total: 40, value: 13, label: "vẫn bán phở gánh", claim: "c3", ...props })];
    assert.deepEqual(problemsOf(units({})), []);
    assert.match(problemsOf(units({ value: 12 })).join(), /figure value = 12.*L-002/);
    assert.match(problemsOf(units({ value: 41 })).join(), /more than its total/);
  });
  describe("a bar with a ghost and a change", () => {
    const bars = (first = {}, second = {}) => [
      scene("s1", "compare", ["b8"], {
        scale: "tỷ",
        wasLabel: "năm trước",
        bars: [
          { label: "Quán", value: 795, was: 600, change: 32.5, claim: "c5", ...first },
          { label: "Xe gánh", value: 120, was: 150, change: -20, claim: "c5", ...second },
        ],
      }),
    ];
    test("was and a signed change, both in the claim and said, pass", () => {
      assert.deepEqual(problemsOf(bars()), []);
    });
    test("a change is a percentage, not a figure in the scene's scale", () => {
      assert.match(problemsOf(bars({ change: 600 })).join(), /bars\.0\.change = 600%.*L-002/);
    });
    test("an earlier figure that is not in the claim is caught", () => {
      assert.match(problemsOf(bars({ was: 610, change: 30.3 })).join(), /bars\.0\.was = 610 tỷ: that figure is not in claim c5/);
    });
    test("a change that disagrees with its bar is caught, even when each figure is in the claim", () => {
      assert.match(problemsOf(bars({}, { change: 32.5 })).join(), /bar 1 shows a change of 32.5% but goes from 150 to 120, a change of -20.0%/);
    });
  });
});

describe("numbers-in-text (law L-002)", () => {
  const inText = (scenes, opts) => problemsOf(scenes, opts).filter((p) => checkOf(p) === "numbers-in-text");
  const stamp = (beats, word, chips = []) => [scene("s1", "stamp", beats, { word, chips })];
  test("a number in a title or label that the cited claim states and the narration says passes", () => {
    assert.deepEqual(inText(stamp(["b1"], "Năm 1913", [{ text: "2 xu một bát" }])), []);
    assert.deepEqual(inText(stamp(["b2"], "70% người trẻ", [{ text: "1,2 triệu người" }])), []);
  });
  test("phở: the label \"2 xu – 5 xu\" under narration that says \"vài xu\" fails, for both numbers", () => {
    const p = inText(stamp(["b6"], "Vài xu", [{ text: "2 xu – 5 xu" }]));
    assert.equal(p.length, 2);
    assert.match(p[0], /chips\.0\.text "2 xu – 5 xu" shows 2, which this scene's narration does not say \[law L-002\]/);
    assert.match(p[1], /shows 5, which is in no confirmed claim the scene's beats cite \(c1\)/);
  });
  test("phở: the title \"8/2024\" fails when the narration does not say it, and when no cited claim states it", () => {
    assert.equal(inText(stamp(["b7"], "8/2024")).length, 2);
    assert.match(inText(stamp(["b7"], "8/2024"))[0], /shows 8, which this scene's narration does not say/);
    assert.match(inText(stamp(["b5"], "8/2024")).join(), /shows 8, which is in no confirmed claim the scene's beats cite \(none\)/);
  });
  test("a percentage on screen must be one in the claim and the narration", () => {
    assert.match(inText(stamp(["b3"], "13% quán")).join(), /shows 13%, which is in no confirmed claim/);
  });
  test("no research, no numbers in text", () => {
    assert.match(inText(stamp(["b1"], "Năm 1913"), { claimList: null }).join(), /no confirmed research/);
  });
  test("cues, art names and claim ids are not on screen, so their digits are not read", () => {
    assert.deepEqual(inText([scene("s1", "stat", ["b1"], { value: 2, unit: "xu", label: "giá một bát", claim: "c1", at: "Năm 1913" })]), []);
    assert.deepEqual(inText([scene("s1", "spot", ["b4"], { art: "a", word: "Gánh rong" })]), []);
  });
  test("a project made before the check came in gets a warning", () => {
    const p = inText(stamp(["b6"], "2 xu"));
    assert.deepEqual(splitBySince(p, "2026-11-27"), { problems: [], warnings: p });
  });
});

describe("font-glyphs (law L-004)", () => {
  // 27/11/2026: 粿條 on screen, outside Lexend, drawn by the machine's fallback font.
  const font = channelFontFile(TEMPLATE, "example");
  const draws = channelGlyphs(TEMPLATE, "example");
  const glyphProblems = (scenes, s = script) =>
    checkStoryboard({ scenes }, s, catalog, validateProps, { claims, knownArt: new Set(["a", "b", "vietnam"]), glyphs: draws }).filter((p) => checkOf(p) === "font-glyphs");
  test("the channel font is the file its index.ts loads as fontUrl", () => {
    assert.equal(path.basename(font), "Lexend.ttf");
    assert.equal(fontRanges(Buffer.from("not a font at all")), null);
  });
  test("Vietnamese, digits and the punctuation of a title are drawn", () => {
    assert.deepEqual(missingGlyphs("Hủ tiếu Nam Vang – “ngon” 1.200 ₫, 70%! Ạ ặ ữ ỹ Đ đ", draws), []);
    // Decomposed letters (NFD) are read as the letters they make.
    assert.deepEqual(missingGlyphs("Phở bò".normalize("NFD"), draws), []);
  });
  test("characters outside the font (粿條) in a scene's title fail, naming each character", () => {
    const p = glyphProblems([scene("s1", "stamp", ["b4"], { word: "Hủ tiếu 粿條", chips: [] })]);
    assert.equal(p.length, 1);
    assert.match(p[0], /scene s1: word "Hủ tiếu 粿條" has "粿" \(U\+7CBF\), "條" \(U\+689D\), which the channel font cannot draw \[law L-004\]/);
  });
  test("the script's words on screen are checked too: chapter questions and captions", () => {
    const s = { chapters: [{ ...script.chapters[0], question: "粿條 là gì?", beats: [...script.chapters[0].beats, { id: "b9", text: "Ngon 😋", claimIds: [] }] }] };
    const p = glyphProblems([], s);
    assert.equal(p.length, 2);
    assert.match(p[0], /chapter c1: question "粿條 là gì\?"/);
    assert.match(p[1], /beat b9: caption "Ngon 😋" has "😋"/);
  });
  test("a channel with no font file of its own is not checked; no glyph set, no check", () => {
    assert.equal(channelGlyphs(fs.mkdtempSync(path.join(os.tmpdir(), "vedee-font-")), "none"), null);
    assert.deepEqual(checkStoryboard({ scenes: [scene("s1", "stamp", ["b4"], { word: "粿條", chips: [] })] }, script, catalog, validateProps, {}).filter((p) => checkOf(p) === "font-glyphs"), []);
  });
});

describe("art: parts that move (data-move)", () => {
  const svg = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect x="40" y="200" width="320" height="150" fill="#c00"/><circle cx="200" cy="120" r="60" fill="#0a0"/>${inner}</svg>`;
  test("bob and drift are allowed, up to the limit", () => {
    assert.deepEqual(checkSvg("lamp", svg('<g data-move="bob"><circle cx="9" cy="9" r="9"/></g><g data-move="drift"><rect x="1" y="1" width="9" height="9"/></g>')), []);
  });
  test("an unknown move and too many moving parts are refused", () => {
    assert.match(checkSvg("lamp", svg('<g data-move="spin"><circle cx="9" cy="9" r="9"/></g>')).join(), /data-move="spin" is not one of bob, drift, sway, pulse/);
    assert.match(moveProblems("lamp", '<g data-move="bob"/>'.repeat(MAX_MOVING_PARTS + 1)).join(), /4 parts move; at most 3/);
  });
  test("a move is calm: small, one axis, periodic, and the same every time", () => {
    for (const kind of ["bob", "drift"]) {
      const seen = Array.from({ length: 200 }, (_, i) => moveOffset(kind, i / 10, 1));
      assert.ok(seen.every((o) => Math.hypot(o.dx, o.dy) <= 7.0001), `${kind} stays within 7 units`);
      assert.ok(seen.some((o) => Math.hypot(o.dx, o.dy) > 1), `${kind} does move`);
      assert.deepEqual(moveOffset(kind, 1.234, 2), moveOffset(kind, 1.234, 2));
    }
    assert.deepEqual(moveOffset("bob", 0.5, 0).dx, 0);
    assert.deepEqual(moveOffset("nonsense", 1), { dx: 0, dy: 0 });
  });
  test("a flip group shows its frames one after another and loops; bad seconds and a second group are refused", () => {
    assert.deepEqual([0, 0.4, 0.5, 1.1, 1.6, 2.2].map((t) => flipIndex(0.5, 3, t)), [0, 0, 1, 2, 0, 1]);
    assert.equal(flipIndex(0.5, 3, -1), 0);
    assert.deepEqual(moveProblems("pot", '<g data-flip="0.6"><g/><g/></g>'), []);
    assert.match(moveProblems("pot", '<g data-flip="0.01"><g/><g/></g>').join(), /seconds per frame from 0.2 to 3/);
    assert.match(moveProblems("pot", '<g data-flip="1"><g/><g/></g><g data-flip="1"><g/><g/></g>').join(), /2 flip groups; at most 1/);
    assert.match(moveProblems("pot", '<g data-flip="1"><g/><g/></g>' + '<g data-move="bob"/>'.repeat(3)).join(), /4 parts move or flip/);
  });
  test("sway turns and pulse swells about the part's pivot, calmly, and the same every time", () => {
    assert.deepEqual(pivotOf("330 120"), [330, 120]);
    assert.deepEqual(pivotOf("x"), [200, 200]);
    assert.deepEqual(pivotOf(null), [200, 200]);
    const angles = Array.from({ length: 200 }, (_, i) => Number(/rotate\((-?[\d.]+) /.exec(moveTransform("sway", i / 10, 1, [330, 120]))[1]));
    assert.ok(angles.every((a) => Math.abs(a) <= 4.0001) && angles.some((a) => Math.abs(a) > 1), "sway stays within 4 degrees and does move");
    const sizes = Array.from({ length: 200 }, (_, i) => Number(/scale\(([\d.]+)\)/.exec(moveTransform("pulse", i / 10, 1, [200, 340]))[1]));
    assert.ok(sizes.every((k) => Math.abs(k - 1) <= 0.0301) && sizes.some((k) => Math.abs(k - 1) > 0.01), "pulse stays within 3% and does move");
    assert.equal(moveTransform("sway", 1.2, 2, [10, 20]), moveTransform("sway", 1.2, 2, [10, 20]));
    assert.equal(moveTransform("nonsense", 1), "");
    assert.deepEqual(checkSvg("lamp", svg('<g data-move="sway" data-pivot="200 40"><rect x="1" y="1" width="9" height="9"/></g>')), []);
  });
});

describe("font-glyphs: a project's own title font", () => {
  const projectWith = (index, files = {}) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-title-font-"));
    fs.writeFileSync(path.join(dir, "index.tsx"), index);
    for (const [name, data] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), data);
    return dir;
  };
  const lexend = fs.readFileSync(channelFontFile(TEMPLATE, "example"));
  const INDEX = 'import titleUrl from "./title.ttf";\nconst project = { scenes: {}, art: {}, titleFont: { family: "Title", url: titleUrl } };\nexport default project;\n';
  test("no title font, no check", () => {
    assert.equal(projectTitleFontFile(projectWith("export default { scenes: {}, art: {} };")), null);
    assert.deepEqual(titleFontProblems(projectWith("export default { scenes: {}, art: {} };"), "p"), []);
  });
  test("a font that draws all of Vietnamese passes", () => {
    const dir = projectWith(INDEX, { "title.ttf": lexend });
    assert.equal(path.basename(projectTitleFontFile(dir)), "title.ttf");
    assert.deepEqual(titleFontProblems(dir, "p"), []);
  });
  test("a file that is not a font, or is missing, fails", () => {
    assert.match(titleFontProblems(projectWith(INDEX, { "title.ttf": "not a font" }), "p").join(), /not a TrueType or OpenType font.*\[check font-glyphs\]/);
    assert.match(titleFontProblems(projectWith(INDEX), "p").join(), /does not exist.*\[check font-glyphs\]/);
  });
  test("a font missing Vietnamese letters is refused, naming them", () => {
    assert.deepEqual(missingGlyphs("Phở ữ", () => false).sort(), ["P", "h", "ở", "ữ"].sort());
  });
});

describe("certainty-from-verdict (law L-002)", () => {
  // 27/11/2026: a hook that stated a date firmly on a "partly" claim.
  // Another video: the stamp "8/2024" on a claim the editor allowed only as "năm 2024".
  const channel = resolveChannel(JSON.parse(fs.readFileSync(path.join(TEMPLATE, "channels/example/channel.json"), "utf8")));
  const research = { claims: [{ id: "c1", text: "Bánh mì đến cùng quân Pháp năm 1859.", sourceIds: ["s1"], confidence: "high" }, { id: "c2", text: "Bánh mì được làm để nuôi lính Pháp.", sourceIds: ["s1"], confidence: "medium" }, { id: "c3", text: "Phở thành di sản quốc gia tháng 8/2024.", sourceIds: ["s1"], confidence: "high" }] };
  const verification = { claims: [{ id: "c1", verdict: "supported", note: "" }, { id: "c2", verdict: "partly", note: "chỉ nói: nuôi lính" }, { id: "c3", verdict: "unverified", note: "chỉ nói: năm 2024" }] };
  const beatOf = (id, text, claimIds, role = "body") => ({ id, role, text, say: "", highlights: [], breath: "short", claimIds, visual: "" });
  const scriptOf = (hook, body) => ({
    publish: { title: "t" },
    chapters: [
      { id: "hook", label: "", question: "Vì sao?", beats: [{ ...hook, role: "hook" }] },
      { id: "c01", label: "Một", question: "Rồi sao?", beats: [body, beatOf("outro-b1", "Bạn nghĩ sao?", [], "cta")] },
    ],
  });
  const certainty = (s) => checkScript(s, research, channel, verification).filter((p) => checkOf(p) === "certainty-from-verdict");
  test("the hook never cites a claim the editor confirmed only in part", () => {
    const p = certainty(scriptOf(beatOf("hook-b1", "Hơn 150 năm trước, bánh mì là đồ ăn của lính.", ["c1", "c2"]), beatOf("c01-b1", "Khoảng năm 1859, bánh mì đến.", ["c1"])));
    assert.equal(p.length, 1);
    assert.match(p[0], /beat hook-b1 is in the hook.*claim c2 is "partly" \(chỉ nói: nuôi lính\) \[law L-002\]/);
  });
  test("a beat on a partly or unverified claim must carry a hedge", () => {
    const firm = certainty(scriptOf(beatOf("hook-b1", "Bánh mì đến năm 1859.", ["c1"]), beatOf("c01-b1", "Đến tháng 8 năm 2024, phở thành di sản.", ["c3"])));
    assert.match(firm.join(), /beat c01-b1 states .* firmly, but claim c3 is "unverified"/);
    assert.deepEqual(certainty(scriptOf(beatOf("hook-b1", "Bánh mì đến năm 1859.", ["c1"]), beatOf("c01-b1", "Người ta kể, bánh được làm để nuôi lính.", ["c2"]))), []);
  });
  test("a supported claim needs no hedge, and a script without verdicts is not held to it", () => {
    const s = scriptOf(beatOf("hook-b1", "Bánh mì đến năm 1859.", ["c1"]), beatOf("c01-b1", "Bánh được làm để nuôi lính.", ["c2"]));
    assert.deepEqual(checkScript(s, research, channel, null).filter((p) => checkOf(p) === "certainty-from-verdict"), []);
    assert.deepEqual(certainty(scriptOf(beatOf("hook-b1", "Bánh mì đến năm 1859.", ["c1"]), beatOf("c01-b1", "Bánh mì đến năm 1859.", ["c1"]))), []);
  });
  test("question captions are on every chapter or on none", () => {
    const missing = (s) => checkScript(s, research, channel, null).filter((p) => p.includes("has no question"));
    const s = scriptOf(beatOf("hook-b1", "Bánh mì đến năm 1859.", ["c1"]), beatOf("c01-b1", "Bánh mì đến năm 1859.", ["c1"]));
    assert.deepEqual(missing(s), []);
    assert.deepEqual(missing({ ...s, chapters: s.chapters.map((c) => ({ ...c, question: "" })) }), []);
    assert.equal(missing({ ...s, chapters: [s.chapters[0], { ...s.chapters[1], question: "" }] }).length, 1);
  });
  test("hedges are whole words: \"gần đây\" or \"theo quân Pháp\" hedge nothing", () => {
    for (const h of HEDGES) assert.ok(isHedged(`Xưa kia, ${h} là vậy.`), h);
    assert.ok(isHedged("CÓ LẼ là vậy"));
    assert.ok(!isHedged("Gần đây, bánh mì theo quân Pháp đến."));
    assert.ok(!isHedged("Nhiều nguồ"));
  });
  // On screen: claims as checkStoryboard gets them (usableClaimsOf), each with the editor's verdict.
  const weakClaims = claims.map((c) => (c.id === "c4" ? { ...c, editor: { verdict: "partly", note: "chỉ nói: năm 2024" } } : c));
  const onScreen = (scenes) => problemsOf(scenes, { claimList: weakClaims }).filter((p) => checkOf(p) === "certainty-from-verdict");
  test("phở c06: a number only a partly claim states stays off the screen, even when the narration says it", () => {
    const b8 = { chapters: [{ id: "c1", beats: [{ id: "b8", text: "Đến tháng 8 năm 2024, phở thành di sản.", claimIds: ["c4"] }] }] };
    const p = checkStoryboard({ scenes: [scene("s1", "stamp", ["b8"], { word: "8/2024", chips: [] })] }, b8, catalog, validateProps, { claims: weakClaims }).filter((x) => checkOf(x) === "certainty-from-verdict");
    assert.equal(p.length, 2);
    assert.match(p[0], /word "8\/2024" shows 8, which only claim c4 \("partly"\) states, .*\[law L-002\]/);
  });
  test("a figure on a partly claim fails; one a supported claim also states passes", () => {
    const weakC1 = claims.map((c) => (c.id === "c1" ? { ...c, editor: { verdict: "partly", note: "" } } : c));
    const stat = [scene("s1", "stat", ["b1"], { value: 2, unit: "xu", label: "giá một bát", claim: "c1" })];
    assert.match(problemsOf(stat, { claimList: weakC1 }).join(), /claim c1 is "partly", so its figure is not shown on screen \[law L-002\]/);
    assert.deepEqual(onScreen([scene("s1", "stamp", ["b1"], { word: "Năm 1913", chips: [] })]), []);
  });
});

describe("distinct-art-in-scene (law L-009)", () => {
  // Phở, 26/11/2026: three origin stories shown with the same covered bowl.
  const lineup = (arts) => [scene("s1", "lineup", ["b4"], { items: arts.map((art, i) => ({ art, label: `Giả thuyết ${i + 1}` })) })];
  test("two items of one scene sharing an illustration fail", () => {
    assert.match(problemsOf(lineup(["a", "b", "a"])).join(), /illustration "a" is used for more than one item \[law L-009\]/);
  });
  test("each item with its own illustration passes", () => {
    assert.ok(!problemsOf(lineup(["a", "b"])).some((p) => p.includes("L-009")));
  });
});

describe("art-parts-named (law L-009)", () => {
  // 27/11/2026: one scene had four labels on a plain picture, another six labels on a picture drawn with a few dots.
  const callouts = (art, labels) => [scene("s1", "callouts", ["b4"], { art, callouts: labels.map((text) => ({ text })) })];
  const partsProblems = (scenes, artParts) =>
    checkStoryboard({ scenes }, script, catalog, validateProps, { knownArt: new Set(["a", "b", "vietnam"]), artParts })
      .filter((p) => !p.includes("cover the script"))
      .filter((p) => checkOf(p) === "art-parts-named");
  test("every label is a part the picture was asked to show (case and spacing aside)", () => {
    assert.deepEqual(partsProblems(callouts("a", ["Gánh rong", "biển hiệu "]), new Map([["a", ["gánh rong", "Biển hiệu", "Nồi"]]])), []);
  });
  test("a label the picture does not show fails", () => {
    const p = partsProblems(callouts("a", ["Gánh rong", "Nước tương"]), new Map([["a", ["Gánh rong", "Biển hiệu"]]]));
    assert.equal(p.length, 1);
    assert.match(p[0], /label "Nước tương" is not one of the parts "a" shows/);
  });
  test("an illustration with no parts fails: its labels point at nothing", () => {
    assert.match(partsProblems(callouts("a", ["1861", "Bài văn tế"]), new Map([["a", null]]))[0], /lists no parts/);
    assert.match(partsProblems(callouts("a", ["1861"]), new Map([["a", []]]))[0], /lists no parts/);
  });
  test("callouts on shared art fail: nobody asked that picture for these parts", () => {
    assert.match(partsProblems(callouts("b", ["Gánh rong"]), new Map([["a", ["Gánh rong"]]]))[0], /not this video's own illustration/);
  });
  test("only callouts scenes are held to it, and only when the parts are known", () => {
    assert.deepEqual(partsProblems([scene("s1", "spot", ["b4"], { art: "a", word: "Phở" })], new Map([["a", null]])), []);
    assert.deepEqual(partsProblems(callouts("a", ["Gánh rong"]), null), []);
  });
  test("the illustrator is asked for the parts, once, and a redone storyboard's newer list replaces the older one", () => {
    const a = withParts({ name: "a", description: "A street stall.", parts: ["Gánh rong", "Nồi"] });
    assert.equal(a.description, "A street stall. It must clearly show, each as its own distinct and recognisable element: Gánh rong; Nồi.");
    assert.equal(withParts({ ...a, parts: ["Nồi"] }).description, "A street stall. It must clearly show, each as its own distinct and recognisable element: Nồi.");
    assert.equal(withParts({ name: "c", description: "a box", parts: ["Bạn nghĩ sao?"] }).description, "a box. It must clearly show, each as its own distinct and recognisable element: Bạn nghĩ sao?");
    const plain = { name: "b", description: "A bowl." };
    assert.equal(withParts(plain), plain);
  });
  test("a project made before the check came in gets a warning, not a problem; other checks still block it", () => {
    const newer = 'scene s1: label "X" is not one of the parts [law L-009] [check art-parts-named]';
    const older = 'scene s1: illustration "a" is used for more than one item [law L-009]';
    assert.deepEqual(splitBySince([newer, older], "2026-11-27"), { problems: [older], warnings: [newer] });
    assert.deepEqual(splitBySince([newer, older], "2026-11-28"), { problems: [newer, older], warnings: [] });
    assert.deepEqual(splitBySince([newer], undefined), { problems: [newer], warnings: [] });
  });
});

describe("callout-part", () => {
  // 29/11/2026: labels on a vat's cross-section with no way to tell which part each named.
  const callouts = (items) => [scene("s1", "callouts", ["b4"], { art: "a", callouts: items })];
  const partProblems = (scenes, svgParts) =>
    checkStoryboard({ scenes }, script, catalog, validateProps, { knownArt: new Set(["a", "b", "vietnam"]), svgParts })
      .filter((p) => !p.includes("cover the script"))
      .filter((p) => checkOf(p) === "callout-part");
  const drawn = new Map([["a", svgPartsOf('<svg><g data-part="pin"><rect/></g><rect data-part="rattan"/></svg>')]]);
  test("parts tagged in the drawing pass, and a label with no part is left as it was", () => {
    assert.deepEqual(partProblems(callouts([{ text: "Chốt", part: "pin" }, { text: "Mây", part: "rattan" }, { text: "Gỗ" }]), drawn), []);
  });
  test("a part tagged with single quotes is read the same as with double quotes (the renderer's XML parser takes both)", () => {
    assert.deepEqual([...svgPartsOf("<svg><g data-part='pin'><rect/></g><rect  data-part = \"rattan\"/></svg>")], ["pin", "rattan"]);
    assert.deepEqual(partProblems(callouts([{ text: "Chốt", part: "pin" }]), new Map([["a", svgPartsOf("<svg><g data-part='pin'><rect/></g></svg>")]])), []);
  });
  test("one naming: a label's part must be in the picture's parts (art-parts-named), not its text", () => {
    const run = (parts) => checkStoryboard({ scenes: callouts([{ text: "Chốt", part: "pin" }]) }, script, catalog, validateProps, { knownArt: new Set(["a"]), artParts: new Map([["a", parts]]) }).filter((p) => checkOf(p) === "art-parts-named");
    assert.deepEqual(run(["pin", "rattan"]), []);
    assert.match(run(["Chốt"])[0], /part "pin"\) is not one of the parts "a" shows/);
  });
  test("a part the drawing does not tag fails", () => {
    const p = partProblems(callouts([{ text: "Chốt", part: "peg" }]), drawn);
    assert.equal(p.length, 1);
    assert.match(p[0], /part "peg", which is not in the drawing "a" \(it tags: pin, rattan\)/);
  });
  test("a drawing not yet made is not guessed at; two labels on one part fail", () => {
    assert.deepEqual(partProblems(callouts([{ text: "Chốt", part: "peg" }]), null), []);
    assert.match(partProblems(callouts([{ text: "Chốt", part: "pin" }, { text: "Đinh", part: "pin" }]), null)[0], /two labels point at part "pin"/);
  });
  test("a part is English kebab-case (the catalog's schema)", () => {
    const bad = checkStoryboard({ scenes: callouts([{ text: "Chốt", part: "Thanh chốt" }]) }, script, catalog, validateProps, { knownArt: new Set(["a"]) });
    assert.ok(bad.some((p) => /callouts\[0\]\.part|part/.test(p)));
  });
});

describe("marks", () => {
  const stamp = (marks) => [scene("s1", "stamp", ["b1"], { word: "1913", at: "Năm 1913", claim: "c1", chips: [{ text: "2 xu", at: "2 xu" }] }, { marks })];
  test("a mark on a markable text, in a style its kind allows, on a later cue, passes", () => {
    assert.deepEqual(problemsOf(stamp([{ target: "word", style: "circle", at: "Năm 1913" }])), []);
  });
  test("each fault is caught", () => {
    const all = problemsOf(
      stamp([
        { target: "chips.0.text", style: "box", at: "2 xu" },
        { target: "word", style: "strike", at: "Năm 1913" },
        { target: "chips.3.text", style: "circle", at: "2 xu" },
      ]),
    ).join("\n");
    assert.match(all, /3 marks; at most 2 in a scene/);
    assert.match(all, /"box" cannot be used on text on a paper chip/);
    assert.match(all, /"strike" cannot be used on the stamped word/);
    assert.match(all, /the scene has no such text/);
  });
  test("a mark before its text appears, or on an unspoken cue, is caught", () => {
    assert.match(problemsOf(stamp([{ target: "chips.0.text", style: "circle", at: "Năm 1913" }])).join(), /comes before the text appears/);
    assert.match(problemsOf(stamp([{ target: "word", style: "circle", at: "không có" }])).join(), /not a phrase in the text of its beats/);
  });
  test("a scene type with nothing markable is caught", () => {
    assert.match(problemsOf([scene("s1", "map", ["b1"], { view: "vietnam" }, { marks: [{ target: "view", style: "circle", at: "Năm 1913" }] })]).join(), /no texts that can be marked/);
  });
});

describe("calm-motion (law L-008)", () => {
  const spot = (id, beats, extra) => scene(id, "spot", beats, { art: "a", word: "Phở" }, extra);
  test("a special transition is never a direction's default", () => {
    assert.match(directionProblems({ chapterTransition: "paper-tear" }).join(), /special transition.*L-008/);
    assert.deepEqual(directionProblems({ sceneTransition: "fade", chapterTransition: "push-left" }).filter((p) => p.includes("L-008")), []);
  });
  test("removed transitions are unknown", () => {
    for (const t of ["page-turn", "blinds", "whip", "clock"]) assert.match(directionProblems({ sceneTransition: t }).join(), /is not one of/);
    assert.match(problemsOf([spot("s1", ["b1"], { transition: "blinds" })]).join(), /unknown transition "blinds"/);
  });
  test("one special transition in a video passes, two are caught", () => {
    assert.deepEqual(problemsOf([spot("s1", ["b1"], { transition: "iris" })]), []);
    assert.match(problemsOf([spot("s1", ["b1"], { transition: "iris" }), spot("s2", ["b2"], { transition: "paper-tear" })]).join(), /at most one scene in the video may \[law L-008\]/);
  });
  test("two focus moves pass, three are caught", () => {
    const focus = { focus: { target: "center", zoom: 1.5 } };
    assert.deepEqual(problemsOf([spot("s1", ["b1"], focus), spot("s2", ["b2"], focus)]), []);
    assert.match(problemsOf([spot("s1", ["b1"], focus), spot("s2", ["b2"], focus), spot("s3", ["b3"], focus)]).join(), /at most two in a video \[law L-008\]/);
  });
  test("one morph passes, two are caught", () => {
    const morph = (id, beats) => scene(id, "morph", beats, { from: { art: "a", label: "Gánh" }, to: { art: "b", label: "Quán" } });
    assert.deepEqual(problemsOf([morph("s1", ["b4"])]), []);
    assert.match(problemsOf([morph("s1", ["b4"]), morph("s2", ["b5"])]).join(), /at most one in a video \[law L-008\]/);
  });
  test("the viral profile allows more special transitions; the default profile is unchanged", () => {
    const two = [spot("s1", ["b1"], { transition: "iris" }), spot("s2", ["b2"], { transition: "paper-tear" })];
    const run = (profile) => checkStoryboard({ scenes: two }, script, catalog, validateProps, { claims, knownArt: new Set(["a", "b", "vietnam"]), pace: { ...resolveChannel({ id: "t", name: "t", editorial: {} }), profile } }).filter((p) => p.includes("L-008"));
    assert.deepEqual(run("viral"), []);
    assert.match(run("guide").join(), /at most one scene/);
    assert.match(run(undefined).join(), /at most one scene/);
  });
  test("the glitch effect is for the viral profile only", () => {
    const sc = [spot("s1", ["b1"], { effects: [{ type: "glitch" }] })];
    const run = (profile) => checkStoryboard({ scenes: sc }, script, catalog, validateProps, { claims, knownArt: new Set(["a", "b", "vietnam"]), pace: { ...resolveChannel({ id: "t", name: "t", editorial: {} }), profile } }).filter((p) => p.includes("glitch"));
    assert.deepEqual(run("viral"), []);
    assert.match(run("guide").join(), /viral profile.*\[law L-008\]/);
    assert.match(run(undefined).join(), /viral profile/);
  });
  test("removed feels and title styles are unknown", () => {
    assert.match(directionProblems({ feel: "wobbly" }).join(), /motion.feel "wobbly"/);
    for (const style of ["wave", "type-chars"]) assert.match(directionProblems({ titleStyle: style }).join(), /motion.titleStyle/);
    assert.deepEqual(directionProblems({ feel: "soft", titleStyle: "rise-lines" }).filter((p) => p.includes("motion.")), []);
  });
});

describe("focus, morph and journeys", () => {
  test("a focus needs a known target, a zoom of 1.2 to 2, and a spoken cue", () => {
    const all = problemsOf([scene("s1", "spot", ["b5"], { art: "a", word: "Nồi" }, { focus: { target: "corner", zoom: 3, at: "cái bát" } })]).join("\n");
    assert.match(all, /focus target "corner"/);
    assert.match(all, /focus zoom 3 must be between 1.2 and 2/);
    assert.match(all, /focus cue "cái bát"/);
  });
  test("a morph never uses shared art (the map above all) and needs two silhouettes", () => {
    const morph = (from, to) => [scene("s1", "morph", ["b4"], { from: { art: from, label: "A" }, to: { art: to, label: "B" } })];
    assert.match(problemsOf(morph("vietnam", "b")).join(), /shared art/);
    assert.match(problemsOf(morph("a", "a")).join(), /two different silhouettes/);
  });
  test("morph-silhouette: one path passes, anything more is caught", () => {
    assert.deepEqual(checkSilhouette("a", '<svg viewBox="0 0 400 400"><path d="M0 0 L10 10 Z" fill="#000"/></svg>'), []);
    assert.match(checkSilhouette("b", '<svg><path d="M0 0"/><circle r="3"/></svg>').join(), /exactly one <path>/);
    assert.match(checkSilhouette("c", '<svg><rect width="3" height="3"/></svg>').join(), /exactly one <path>/);
  });
  test("a journey ends after it starts", () => {
    const journey = (at, until) => [scene("s1", "journey", ["b4"], { art: "a", path: "climb", from: { label: "Gánh rong" }, to: { label: "Quán phở" }, at, until })];
    assert.deepEqual(problemsOf(journey("gánh rong", "biển hiệu")), []);
    assert.match(problemsOf(journey("biển hiệu", "gánh rong")).join(), /"until" cue "gánh rong" must come after/);
    assert.match(problemsOf([scene("s1", "journey", ["b4"], { art: "a", path: "zigzag", from: { label: "A" }, to: { label: "B" } })]).join(), /props\/path must be equal to one of the allowed values/);
  });
});

describe("direction checks", () => {
  test("the test fixture's direction passes", () => {
    assert.deepEqual(directionProblems({}), []);
  });
  test("paper amount and kind are bounded, and captions stay readable under it", () => {
    assert.match(directionProblems({ paper: { kind: "paper", amount: 0.6 } }).join(), /motion.paper.amount must be between 0 and 0.4/);
    assert.match(directionProblems({ paper: { kind: "notebook", amount: 0.2 } }).join(), /motion.paper.kind "notebook"/);
    // Ink barely darker than the paper: readable on its own (contrast just above 7) but not under a strong texture.
    assert.match(directionProblems({ paper: { kind: "paper", amount: 0.4 } }, { paper: "#ffffff", paperDark: "#f2f2f2", card: "#ffffff", ink: "#555555" }).join(), /under the paper texture/);
  });
  test("mark roughness is bounded", () => {
    assert.match(directionProblems({ markRoughness: 4 }).join(), /markRoughness must be between 0 and 3/);
  });
  test("the print finish is one the catalog knows", () => {
    assert.match(directionProblems({ finish: "woodcut" }).join(), /motion.finish "woodcut" is not one of none, misprint/);
    assert.equal(directionProblems({ finish: "misprint" }).join(), "");
  });
});

describe("every law's check is real (Q7)", () => {
  // The code a check can live in: everything Vedee ships except its tests and the laws themselves.
  const sources = {};
  const collect = (dir) => {
    for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      const rel = path.posix.join(dir, e.name);
      if (e.isDirectory()) {
        if (!["tests", "node_modules", "__pycache__", "test-fixtures"].includes(e.name)) collect(rel);
      } else if (/\.(mjs|ts|tsx|py)$/.test(e.name)) sources[rel] = fs.readFileSync(path.join(ROOT, rel), "utf8");
    }
  };
  collect("core");
  const channelLaws = JSON.parse(fs.readFileSync(path.join(TEMPLATE, "channels/example/laws.json"), "utf8")).laws;

  test("each name in a base or template law's check field is held by code", () => {
    assert.deepEqual(unknownChecks([...loadBaseLaws(), ...channelLaws], sources), []);
  });
  test("a law pointing at a check that does not exist fails", () => {
    assert.deepEqual(unknownChecks([{ id: "L-099", check: "contrast, no-such-check" }], sources), ["no-such-check"]);
  });
  test("a structural check fails when its file no longer holds its code", () => {
    const name = Object.keys(STRUCTURAL_CHECKS)[0];
    const gone = { ...sources, [STRUCTURAL_CHECKS[name].file]: "" };
    assert.deepEqual(unknownChecks([{ id: "L-099", check: name }], gone), [name]);
  });
  test("a law with no check names nothing; a list is split on commas", () => {
    assert.deepEqual(checkNames({ check: null }), []);
    assert.deepEqual(checkNames({ check: "a, b" }), ["a", "b"]);
  });
});

describe("no-illustrated-maps (law L-001)", () => {
  test("an illustration that asks for the country's map or outline fails", () => {
    for (const description of ["Bản đồ Việt Nam với các tỉnh", "a map of the coast", "hình chữ S của đất nước", "outline of Vietnam in red"])
      assert.match(checkArtBrief([{ name: "x", description }]).join(), /asks for a map or outline of the country \[law L-001\]/, description);
  });
  test("an object that is only used on a map, or nothing to do with one, passes", () => {
    assert.deepEqual(checkArtBrief([{ name: "pin", description: "một chiếc ghim đỏ để cắm trên bản đồ" }, { name: "bowl", description: "a bowl of phở" }]), []);
  });
});

describe("contrast (law L-004)", () => {
  test("the fixture's palette passes", () => {
    assert.ok(!directionProblems({}).some((p) => /has contrast/.test(p)));
  });
  test("captions too faint on the background fail", () => {
    assert.match(directionProblems({}, { ink: "#9a9a9a", paper: "#ffffff" }).join(), /palette: ink on paper has contrast [\d.]+, needs 7/);
  });
  test("titles in an accent too pale for the background fail", () => {
    assert.match(directionProblems({}, { red: "#f4c9c9" }).join(), /palette: red on paper has contrast [\d.]+, needs 3/);
  });
  test("labels on a highlight mark that would sink into it fail", () => {
    assert.match(directionProblems({}, { red: "#000000", ink: "#444444" }).join(), /ink on a highlight mark/);
  });
});

describe("illustration SVG check", () => {
  const body = `<g>${'<circle cx="200" cy="200" r="120" fill="#F8F6EE" stroke="#102E2A" stroke-width="6"/>'.repeat(2)}</g>`;
  const svg = (box) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${body}</svg>`;
  test("a plain drawing in the asked box passes, whatever the number format", () => {
    assert.deepEqual(checkSvg("a", svg("0 0 400 400")), []);
    assert.deepEqual(checkSvg("a", svg("0,0,400,400")), []);
    assert.deepEqual(checkSvg("a", svg("0 0 400.0 400")), []);
    assert.deepEqual(checkSvg("bd", svg("0 0 1080 1920"), "0 0 1080 1920"), []);
  });
  test("an XML declaration, doctype or comments around the drawing are dropped, not fatal", () => {
    const wrapped = `<?xml version="1.0" encoding="UTF-8"?>\n<!-- drawn for vedee -->\n${svg("0 0 400 400")}\n<!-- end -->`;
    assert.deepEqual(checkSvg("a", wrapped), []);
    assert.equal(cleanSvg(wrapped), svg("0 0 400 400"));
  });
  test("the wrong box, a second element or forbidden content is caught", () => {
    assert.equal(checkSvg("bd", svg("0 0 400 400"), "0 0 1080 1920").length, 1);
    assert.equal(checkSvg("a", `${svg("0 0 400 400")}<p>x</p>`).length, 1);
    assert.equal(checkSvg("a", svg("0 0 400")).length, 1);
    assert.ok(checkSvg("a", svg("0 0 400 400").replace("<g>", "<g><text>Hà Nội</text>")).some((p) => p.includes("forbidden")));
    assert.ok(checkSvg("a", `<svg viewBox="0 0 400 400"><g/></svg>`).some((p) => p.includes("empty")));
  });
  test("an illustration that animates itself or moves by a CSS transform is caught (Q8)", () => {
    for (const smil of ['<animate attributeName="r" values="1;2" dur="1s"/>', '<animateTransform attributeName="transform" type="rotate"/>', '<animateMotion path="M0 0L9 9"/>', '<set attributeName="fill" to="red"/>'])
      assert.ok(checkSvg("a", svg("0 0 400 400").replace("<g>", `<g>${smil}`)).some((p) => p.includes("SMIL")), smil);
    assert.ok(checkSvg("a", svg("0 0 400 400").replace("<g>", '<g style="transform: rotate(10deg)">')).some((p) => p.includes("CSS transform")));
    assert.ok(checkSvg("a", svg("0 0 400 400").replace("<g>", "<g style='fill:red;transform:translateZ(0)'>")).some((p) => p.includes("CSS transform")));
    // The transform attribute itself is how a drawing places its parts, and stays allowed.
    assert.deepEqual(checkSvg("a", svg("0 0 400 400").replace("<g>", '<g transform="rotate(10 200 200)" style="fill:red">')), []);
  });
});

describe("the director's verdict on a video", () => {
  const scene = (id, severity, fix) => ({ id, ok: severity === "none", severity, fix, note: severity === "none" ? "" : "x" });
  test("no blocker: accepted, nothing returned", () => {
    const r = classifyReview([scene("s1", "none", "none"), scene("s2", "minor", "storyboard")]);
    assert.equal(r.open.length, 0);
    assert.equal(r.returned.length, 0);
  });
  test("blockers a maker can fix are returned and stay open until fixed", () => {
    const r = classifyReview([scene("s1", "blocker", "storyboard"), scene("s2", "blocker", "art")]);
    assert.deepEqual(r.returned.map((x) => x.id), ["s1", "s2"]);
    assert.equal(r.open.length, 2);
  });
  test("a blocker in the renderer's code is not returned but keeps the video unaccepted", () => {
    for (const fix of ["code", "none"]) {
      const r = classifyReview([scene("s1", "blocker", fix)]);
      assert.equal(r.returned.length, 0);
      assert.equal(r.open.length, 1);
      assert.equal(r.inCode.length, 1);
    }
  });
});

describe("a blocker with fix none is a fault of the answer", () => {
  const scene = (id, severity, fix) => ({ id, ok: severity === "none", severity, fix, note: severity === "none" ? "" : "x" });
  test("classifyReview lists it as invalid; a minor with fix none and a blocker with a fix are not", () => {
    const r = classifyReview([scene("s1", "blocker", "none"), scene("s2", "minor", "none"), scene("s3", "blocker", "code"), scene("s4", "blocker", "art")]);
    assert.deepEqual(r.invalid.map((x) => x.id), ["s1"]);
  });
});

describe("backdrop-name", () => {
  const backdrop = (name) => ({ name, chapters: ["c1"], description: "Mái nhà xa" });
  const problems = (name) => checkDirection({ ...fixtureDirection, backdrops: [backdrop(name)] }, catalog, [], script).filter((p) => checkOf(p) === "backdrop-name");
  test("a name written without the prefix passes", () => {
    assert.deepEqual(problems("hanoi-old-quarter-night"), []);
  });
  test("a name that already carries the prefix fails, saying what to write", () => {
    assert.match(problems("backdrop-hanoi-old-quarter-night").join(), /starts with "backdrop-".*write "hanoi-old-quarter-night" \[check backdrop-name\]/);
  });
  test("it holds new directions only", () => {
    const p = problems("backdrop-x")[0];
    // Dated the day after every project that exists (an approved one was made on 28/11 with prefixed names): a
    // project made on 28/11 only warns, one made on 29/11 is blocked.
    assert.equal(splitBySince([p], "2026-11-20").problems.length, 0);
    assert.equal(splitBySince([p], "2026-11-28").problems.length, 0);
    assert.equal(splitBySince([p], "2026-11-29").problems.length, 1);
  });
});

describe("the narrator", () => {
  const channel = resolveChannel(JSON.parse(fs.readFileSync(path.join(TEMPLATE, "channels/example/channel.json"), "utf8")));
  const voiceProblems = (voice) => checkDirection({ ...fixtureDirection, backdrops: [], voice }, catalog, [], script, channel).filter((p) => p.startsWith("voice"));
  test("the channel's default is one of its voices", () => {
    assert.ok(channel.voices.some((v) => v.name === channel.voice));
  });
  test("the director may pick any of the channel's voices, and nothing else", () => {
    for (const v of channel.voices) assert.deepEqual(voiceProblems(v.name), []);
    assert.equal(voiceProblems("Mai Anh").length, 1);
    assert.equal(voiceProblems("").length, 1);
  });
  test("a project narrates in the director's choice, else in the channel's default", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-voice-test-"));
    try {
      assert.equal(projectVoice(dir, channel), channel.voice);
      fs.writeFileSync(path.join(dir, "5-direction.json"), JSON.stringify({ voice: "Thiện Minh" }));
      assert.equal(projectVoice(dir, channel), "Thiện Minh");
      fs.writeFileSync(path.join(dir, "5-direction.json"), JSON.stringify({ voice: "Mai Anh" }));
      assert.equal(projectVoice(dir, channel), channel.voice);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("core-map (law L-001)", () => {
  const owned = JSON.parse(fs.readFileSync(path.join(ROOT, "core/renderer/vietnam/owned.json"), "utf8"));
  const coreCatalog = JSON.parse(fs.readFileSync(path.join(ROOT, "core/pipeline/scene-catalog.json"), "utf8"));

  test("the protected names are core's own map scene and art", () => {
    for (const n of owned.scenes) assert.ok(n in coreCatalog.scenes, n);
    for (const n of owned.art) assert.ok(n in coreCatalog.art, n);
  });

  test("an illustration named like core's map is refused, even with an innocent description", () => {
    assert.match(checkArtBrief([{ name: "vietnam", description: "lá cờ đỏ sao vàng" }]).join(), /would replace core's map of Vietnam \[law L-001\]/);
  });

  test("other illustration names pass", () => {
    assert.deepEqual(checkArtBrief([{ name: "vietnam-flag", description: "lá cờ đỏ sao vàng" }, { name: "field", description: "ruộng lúa" }]), []);
  });

  test("a channel scene or art taking the map's names is refused; other names pass", () => {
    assert.equal(checkMapNames({ scenes: ["map"], art: ["vietnam"] }, "channel demo:").length, 2);
    assert.deepEqual(checkMapNames({ scenes: ["market"], art: ["field"] }, "channel demo:"), []);
  });

  test("a channel catalog cannot redefine the map scene or art: core's entries win", () => {
    const ws = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-map-"));
    fs.mkdirSync(path.join(ws, "channels", "demo"), { recursive: true });
    fs.writeFileSync(
      path.join(ws, "channels", "demo", "catalog.json"),
      JSON.stringify({ scenes: { map: { use: "my own map", props: {} } }, art: { vietnam: "bare outline" }, sounds: {} }),
    );
    const c = loadCatalog(ws, "demo");
    assert.deepEqual(c.scenes.map, coreCatalog.scenes.map);
    assert.equal(c.art.vietnam, coreCatalog.art.vietnam);
  });
});

describe("tableau (a scene of things that live through steps)", () => {
  // b4: "Từ gánh rong trên phố, phở dần vào quán và có biển hiệu riêng." (words 1 "gánh", 5 "phở dần", 11 "biển hiệu")
  const good = () => ({
    cast: [{ name: "a", art: "a" }, { name: "dots", token: "dot", count: 6 }],
    steps: [
      { at: "gánh", who: ["a"], layout: "hero", move: "pop", labels: ["Một gánh"] },
      { at: "phở dần", who: ["dots"], layout: "row", move: "slide", accent: { count: 2 } },
      { at: "biển hiệu", who: ["dots"], move: "vanish", layout: "row", accent: { count: 1 } },
    ],
  });
  const run = (props, extra = { motion: "none" }, opts = {}) =>
    checkStoryboard({ scenes: [scene("c1-s1", "tableau", ["b4"], props, extra)] }, script, catalog, validateProps, { claims, knownArt: new Set(["a", "b", "vietnam"]), ...opts }).filter(
      (p) => !p.includes("must cover the script") && !p.includes("cover the script's") && !MEANING_CHECKS.includes(checkOf(p)),
    );
  const tagged = (props, extra, opts) => run(props, extra, opts).filter((p) => checkOf(p) === "tableau");
  const edit = (f) => {
    const p = good();
    f(p);
    return p;
  };

  test("a tableau that follows the rules has no problem at all, from any check", () => {
    assert.deepEqual(run(good()), []);
  });
  test("two steps on the same phrase are one moment, and are allowed", () => {
    assert.deepEqual(tagged(edit((p) => p.steps.splice(1, 0, { at: "gánh", who: ["dots"], layout: "row", move: "fade" }))), []);
  });
  test("a name that is not in the cast is caught, in who and in out", () => {
    assert.match(tagged(edit((p) => (p.steps[0].who = ["nobody"]))).join(), /step 0 \(gánh\) names "nobody", which is not in the cast \[check tableau\]/);
    assert.match(tagged(edit((p) => (p.steps[2].out = ["ghost"]))).join(), /names "ghost", which is not in the cast/);
  });
  test("more things than the layout holds are caught, with the layout's limit", () => {
    assert.match(tagged(edit((p) => { p.steps[0] = { at: "gánh", who: ["dots"], layout: "hero", move: "pop" }; })).join(), /layout "hero" holds 1 to 5 actors, not 6/);
  });
  test("more than 40 things on screen at once are caught", () => {
    const p = { cast: [{ name: "x", token: "dot", count: 30 }, { name: "y", token: "coin", count: 20 }], steps: [{ at: "gánh", who: ["x"], layout: "grid", move: "pop" }, { at: "phở dần", who: ["y"], layout: "grid", move: "pop" }] };
    assert.match(tagged(p).join(), /50 things on screen at once; at most 40/);
  });
  test("a count together with a tally is caught; a tally needs its claim", () => {
    assert.match(tagged(edit((p) => Object.assign(p.cast[1], { tally: 3 }))).join(), /has both count and tally/);
    assert.match(tagged(edit((p) => { delete p.cast[1].count; p.cast[1].tally = 3; })).join(), /tally of 3 but no claim/);
  });
  test("a count that is a number the narration says is a tally, not decoration", () => {
    const text = script.chapters[0].beats.find((b) => b.id === "b3");
    assert.ok(text.text.includes("13"));
    const sb = { scenes: [scene("c1-s1", "tableau", ["b3"], { cast: [{ name: "d", token: "dot", count: 13 }], steps: [{ at: "13", who: ["d"], layout: "row", move: "pop" }] }, { motion: "none" })] };
    assert.match(checkStoryboard(sb, script, catalog, validateProps, {}).join(), /count of 13, a number the narration says/);
  });
  test("an accent that is more than the things the step shows is caught", () => {
    assert.match(tagged(edit((p) => (p.steps[1].accent.count = 9))).join(), /accent.count 9 is more than the 6 things/);
  });
  test("an accent that is a number the narration says needs its claim, and the claim must hold (law L-002)", () => {
    const sb = (accent) => ({ scenes: [scene("c1-s1", "tableau", ["b3"], { cast: [{ name: "d", token: "dot", count: 40 }], steps: [{ at: "quán", who: ["d"], layout: "grid", move: "pop", accent }] }, { motion: "none" })] });
    const tagged3 = (accent, list = claims) => checkStoryboard(sb(accent), script, catalog, validateProps, { claims: list }).filter((p) => /accent|figure/.test(p));
    assert.match(tagged3({ count: 13 }).join(), /accent.count 13 is a number the narration says; give the accent its claim/);
    assert.deepEqual(tagged3({ count: 13, claim: "c3" }), []);
    assert.match(tagged3({ count: 13, claim: "c9" }).join(), /claim c9 is not cited by the beats of this scene \(c3\) \[law L-002\]/);
  });
  test("a digit in a label is caught", () => {
    assert.match(tagged(edit((p) => (p.steps[0].labels = ["2 gánh"]))).join(), /label "2 gánh" has a digit/);
  });
  test("steps out of the order of the words are caught, and so are steps too close together", () => {
    assert.match(tagged(edit((p) => { p.steps[1].at = "biển hiệu"; p.steps[2].at = "phở dần"; })).join(), /step 2 \("phở dần"\) comes before step 1/);
    assert.match(tagged(edit((p) => (p.steps[1].at = "rong"))).join(), /start only 1 word\(s\) apart/);
  });
  test("a focus move and a camera move are caught", () => {
    assert.match(tagged(good(), { motion: "none", focus: { target: "center", zoom: 1.4 } }).join(), /no focus move/);
    assert.match(tagged(good(), { motion: "push-in" }).join(), /sets motion "none" \(it has "push-in"\)/);
    assert.match(tagged(good(), {}).join(), /\(it has "no motion"\)/);
  });
  test("a raster picture is caught: a tableau's things are vector or drawn by code", () => {
    assert.match(tagged(good(), { motion: "none" }, { rasterNames: new Set(["a"]) }).join(), /art "a" is a raster picture/);
    assert.deepEqual(tagged(good(), { motion: "none" }, { rasterNames: new Set(["b"]) }), []);
  });
  test("a container without art, a step in something that is not a container, and a thing with art and token are caught", () => {
    assert.match(tagged(edit((p) => p.cast.push({ name: "jar", container: true }))).join(), /is a container and needs art/);
    assert.match(tagged(edit((p) => (p.steps[1].in = "a"))).join(), /"in" is "a", which is not a container/);
    assert.match(tagged(edit((p) => (p.cast[0].token = "dot"))).join(), /both art and token/);
  });
  test("two things on one picture are caught (law L-009)", () => {
    const p = edit((q) => q.cast.push({ name: "twin", art: "a" }));
    assert.match(run(p).join(), /illustration "a" is used for more than one item \[law L-009\]/);
  });
  test("a thing outside the safe area is caught", () => {
    assert.match(tagged(edit((p) => p.steps.push({ at: "biển hiệu", who: ["a"], pose: { x: 1060, y: 760, s: 1 }, move: "slide" }))).join(), /"a" stands outside the safe area/);
  });
  test("only a scene of type tableau is looked at", () => {
    assert.deepEqual(checkTableau({ id: "x", type: "spot", props: { cast: [{ name: "a" }] } }, []), []);
  });
  // #173: a step whose phrase names only a material that is not cast showed an empty pan.
  describe("every step shows something new (#173)", () => {
    const texts = ["Đặt cái chảo lên bếp rồi đổ bột mì vào và trộn đều tay cho mịn"];
    const pan = { name: "pan", art: "pan", container: true };
    const empty = (cast, steps) => checkTableau({ id: "c1-s1", type: "tableau", motion: "none", props: { cast, steps } }, texts).filter((p) => /shows nothing new/.test(p));
    const first = { at: "cái chảo", who: ["pan"], layout: "hero" };
    test("a step that names only what already stands where it stands is caught", () => {
      const p = empty([pan], [first, { at: "bột mì", who: ["pan"] }]);
      assert.equal(p.length, 1);
      assert.match(p[0], /^scene c1-s1: step 1 \("bột mì"\) shows nothing new.*\[check tableau\]$/);
      assert.equal(empty([pan], [first, { at: "bột mì", who: ["pan"], layout: "hero" }]).length, 1, "the same layout again is the same picture");
    });
    test("a step that brings one new thing passes", () => {
      const flour = { name: "flour", art: "flour" };
      assert.deepEqual(empty([pan, flour], [first, { at: "bột mì", who: ["flour"], in: "pan" }]), [], "a new actor");
      assert.deepEqual(empty([pan], [first, { at: "bột mì", who: ["pan"], layout: "grid" }]), [], "another layout");
      // hero and row put one thing in the same slot at the default anchor: the same picture, still caught.
      assert.equal(empty([pan], [first, { at: "bột mì", who: ["pan"], layout: "row" }]).length, 1);
      assert.deepEqual(empty([pan], [first, { at: "bột mì", who: ["pan"], pose: { x: 300, y: 760, s: 1 } }]), [], "a pose");
      assert.deepEqual(empty([pan, { name: "dot", token: "dot" }], [{ at: "cái chảo", who: ["pan", "dot"], layout: "hero" }, { at: "bột mì", who: ["dot"], in: "pan", layout: "pile" }]), [], "into a container");
      assert.deepEqual(empty([pan], [first, { at: "bột mì", who: ["pan"], accent: { count: 1 } }]), [], "an accent");
      assert.deepEqual(empty([pan], [first, { at: "bột mì", who: ["pan"], move: "vanish" }]), [], "a vanish");
      assert.deepEqual(empty([pan], [first, { at: "bột mì", who: ["pan"], labels: ["bột mì"] }]), [], "labels");
    });
    test("the e2e fixture's tableau (c06-s1) passes on its first ask", () => {
      const sb = JSON.parse(fs.readFileSync(path.join(ROOT, "core/pipeline/test-fixtures/storyboard.json"), "utf8"));
      const sc = sb.scenes.find((x) => x.id === "c06-s1");
      const fx = JSON.parse(fs.readFileSync(path.join(ROOT, "core/pipeline/test-fixtures/script.json"), "utf8"));
      const said = fx.chapters.flatMap((c) => c.beats).filter((b) => sc.beats.includes(b.id)).map((b) => b.text);
      assert.deepEqual(checkTableau({ id: sc.id, type: sc.type, props: JSON.parse(sc.propsJson), ...(sc.motion ? { motion: sc.motion } : {}) }, said), []);
    });
  });
  test("the check warns, not blocks, on a project made before it", () => {
    const p = tagged(good(), {})[0];
    assert.equal(splitBySince([p], "2026-11-29").problems.length, 0);
    assert.equal(splitBySince([p], "2026-11-30").problems.length, 1);
  });
});

describe("open-stage (a scene that stages itself, ADR 0035)", () => {
  const good = () => ({
    places: [{ art: "place-kitchen" }, { art: "place-yard", at: "biển hiệu" }],
    actors: [{ name: "pot", art: "a", s: 1.5 }, { name: "lid", art: "b", on: "pot", y: -120 }],
    moves: [{ at: "phở dần", who: ["lid"], y: -300, r: 40 }],
    camera: [{ at: "biển hiệu", zoom: 1.4 }],
    life: [{ who: ["pot"], kind: "tremble", at: "gánh", until: "phở dần" }],
    emit: [{ kind: "puff", on: "pot", x: 0, y: -100, at: "phở dần" }],
    words: [{ text: "Một gánh", style: "label", y: 300, at: "gánh" }],
  });
  const run = (f = () => {}, extra = { motion: "none" }, opts = {}) => {
    const props = good();
    f(props);
    return checkStoryboard({ scenes: [scene("c1-s1", "open-stage", ["b4"], props, extra)] }, script, catalog, validateProps, { claims, knownArt: new Set(["a", "b", "vietnam", "place-kitchen", "place-yard"]), ...opts }).filter(
      (p) => !p.includes("must cover the script") && !p.includes("cover the script's") && !MEANING_CHECKS.includes(checkOf(p)),
    );
  };
  const tagged = (...args) => run(...args).filter((p) => checkOf(p) === "open-stage").join("\n");
  test("a stage that follows the rules has no problem, from any check", () => assert.deepEqual(run(), []));
  test("the scene's own camera is the only one", () => {
    assert.match(tagged(undefined, { motion: "push-in" }), /sets motion "none"/);
  });
  test("names: listed once, what is stood on first, no move, life or matter for a thing that is not there", () => {
    assert.match(tagged((p) => (p.actors[1].name = "pot")), /listed twice/);
    assert.match(tagged((p) => p.actors.reverse()), /not an actor listed before it/);
    assert.match(tagged((p) => (p.moves[0].who = ["spoon"])), /move 0 names "spoon"/);
    assert.match(tagged((p) => (p.life[0].who = ["spoon"])), /life 0 names "spoon"/);
    assert.match(tagged((p) => (p.emit[0].on = "spoon")), /emit 0 names "spoon"/);
  });
  test("a stage has its place, a picture of the whole frame, there from the start", () => {
    assert.match(run((p) => delete p.places).join(), /places/);
    assert.match(tagged((p) => (p.places[0].art = "b")), /place 0 is "b"; a place is a picture of the whole frame/);
    assert.match(tagged((p) => (p.places[0].at = "gánh")), /first place is there from the first frame/);
    assert.match(tagged((p) => delete p.places[1].at), /place 1 \("place-yard"\) would hide the first one/);
    assert.match(tagged((p) => (p.actors[0].art = "place-yard")), /is the place "place-yard"/);
  });
  test("what the scene is about is large at some moment, by its size or by the camera", () => {
    assert.match(tagged((p) => (p.actors[0].s = 0.5)), /ever wider than \d+ px; make what the scene is about at least 650 px/);
    assert.equal(tagged((p) => ((p.actors[0].s = 1.1), (p.camera[0] = { zoom: 1.5, frames: 1 }))), "");
  });
  test("no word of the stage goes into the captions' rows", () => {
    assert.match(tagged((p) => (p.words[0].y = 1300)), /the label "Một gánh" reaches y 1347, in the captions' rows \(from 1330\)/);
    assert.match(tagged((p) => (p.words[0] = { ...p.words[0], style: "title", y: 1230, size: 96 })), /the title "Một gánh" reaches y 1355/);
    assert.equal(tagged((p) => (p.words[0] = { ...p.words[0], style: "title", y: 1140, size: 96 })), "");
  });
  test("the rows the check knows are the ones the captions stand in", () => {
    assert.match(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "../renderer/chrome.tsx"), "utf8"), new RegExp(`CAPTION_ROWS = \\{ from: ${CAPTIONS_FROM},`));
  });
  test("a place's drawing covers the frame and is quiet enough to stay behind (ADR 0036)", () => {
    const svg = (first, n) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920">${first}${'<circle cx="9" cy="9" r="4"/>'.repeat(n)}</svg>`;
    const full = '<rect width="1080" height="1920" fill="#123"/>';
    assert.deepEqual(checkPlace("place-a", svg(full, 39)), []);
    assert.match(checkPlace("place-a", svg(full, 40)).join(), /has 41 shapes; draw at most 40/);
    for (const bad of ["", '<rect width="1080" height="1200"/>', '<rect width="1080" height="1920" opacity="0.5"/>', '<rect y="100" width="1080" height="1920"/>'])
      assert.match(checkPlace("place-a", svg(bad, 20)).join(), /starts with a plain <rect>/, bad);
  });
  test("a move that changes nothing is caught", () => assert.match(tagged((p) => (p.moves[0] = { at: "phở dần", who: ["lid"] })), /changes nothing/));
  test("L-001: the country is never an actor; a raster picture is not one either", () => {
    assert.match(tagged((p) => (p.actors[0].art = "vietnam")), /only by the map scene \[law L-001\]/);
    assert.match(tagged(undefined, undefined, { rasterNames: new Set(["a"]) }), /raster picture/);
  });
  test("the stage is never empty: at the first frame, or later", () => {
    assert.match(tagged((p) => (p.actors[0].o = 0)), /nothing is on the stage at its first frame/);
    assert.match(tagged((p) => (p.moves = [{ at: "phở dần", who: ["pot"], x: 2000 }])), /nothing can be seen about/);
  });
  test("art-reuse: stages one after the other are one set; the same picture in scenes apart still counts", () => {
    const reuse = (types) =>
      checkStoryboard({ scenes: types.map((t, i) => scene(`c1-s${i + 1}`, t, ["b4"], t === "open-stage" ? good() : { text: "x" }, { motion: "none" })) }, script, catalog, () => [], { claims, knownArt: new Set(["a", "b"]) }).filter((p) => /"a" is in \d+ scenes/.test(p));
    assert.deepEqual(reuse(Array(6).fill("open-stage")), []);
    assert.equal(reuse(["open-stage", "stamp", "open-stage", "stamp", "open-stage", "stamp", "open-stage"]).length, 1);
  });
});

describe("container-pair (a tableau container is two pictures)", () => {
  const tableau = (cast, art) => {
    const sb = { scenes: [scene("c1-s1", "tableau", ["b1"], { cast })] };
    return checkStoryboard(sb, script, { ...catalog, scenes: { ...catalog.scenes, tableau: { props: {} } } }, () => [], { knownArt: new Set(art) }).filter((p) => checkOf(p) === "container-pair" || p.includes("does not exist"));
  };
  const jar = [{ name: "jar", art: "jar", container: true }];
  test("a container with both its back and its front passes", () => {
    assert.deepEqual(tableau(jar, ["jar-back", "jar-front"]), []);
  });
  test("a front without a back is caught", () => {
    assert.match(tableau(jar, ["jar-front"]).join(), /needs both "jar-back" and "jar-front"; missing "jar-back".*\[check container-pair\]/);
  });
  test("a back without a front is caught", () => {
    assert.match(tableau(jar, ["jar-back"]).join(), /missing "jar-front"/);
  });
  test("a container with no art is caught", () => {
    assert.match(tableau([{ name: "jar", container: true }], []).join(), /has no "art".*\[check container-pair\]/);
  });
  test("an object that is not a container is one picture", () => {
    assert.deepEqual(tableau([{ name: "plate", art: "plate" }], ["plate"]), []);
  });
  test("pairArt (what vedee check passes) runs the check without the \"art does not exist\" fault", () => {
    const sb = { scenes: [scene("c1-s1", "tableau", ["b1"], { cast: jar })] };
    const cat = { ...catalog, scenes: { ...catalog.scenes, tableau: { props: {} } } };
    const run = (pairArt) => checkStoryboard(sb, script, cat, () => [], { pairArt });
    assert.deepEqual(run(new Set(["jar-back", "jar-front"])).filter((p) => checkOf(p) === "container-pair"), []);
    assert.match(run(new Set(["jar-front"])).join(), /missing "jar-back".*\[check container-pair\]/);
    assert.ok(!run(new Set(["jar-front"])).some((p) => p.includes("does not exist")));
  });
  test("the check warns, not blocks, on a project made before it", () => {
    const p = tableau(jar, [])[0];
    assert.equal(splitBySince([p], "2026-11-20").problems.length, 0);
    assert.equal(splitBySince([p], "2026-11-28").problems.length, 1);
  });
});

describe("voice-over-music (law L-007)", () => {
  test("music 17 dB under the voice passes (the channel's approved videos)", () => {
    assert.deepEqual(checkVoiceOverMusic({ voice: -19.6, music: -23.4, volume: 0.22 }), []);
  });
  test("music raised to half volume under the voice fails, and says how low to set it", () => {
    const [p] = checkVoiceOverMusic({ voice: -19.6, music: -23.4, volume: 0.5 });
    assert.match(p, /L-007/);
    const max = Number(p.match(/at most ([\d.]+)/)[1]);
    assert.deepEqual(checkVoiceOverMusic({ voice: -19.6, music: -23.4, volume: max - 0.005 }), []);
  });
  test("exactly the margin passes; just under it fails", () => {
    assert.deepEqual(checkVoiceOverMusic({ voice: -20, music: -32, volume: 1 }), []);
    assert.equal(checkVoiceOverMusic({ voice: -20, music: -31.9, volume: 1 }).length, 1);
  });
  test("no music or a silent bed has nothing to check", () => {
    assert.deepEqual(checkVoiceOverMusic({ voice: -20, music: null, volume: 0.22 }), []);
    assert.deepEqual(checkVoiceOverMusic({ voice: -20, music: -20, volume: 0 }), []);
  });
});

describe("raster-image (a painted illustration, from an image tool or a satellite)", () => {
  const PAPER = "#f7f0e3";
  const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "vedee-raster-"));
  // A 64×64 sample: the page colour everywhere, with an optional subject in the middle.
  const sample = (paper, subject) => {
    const px = Buffer.alloc(SAMPLE * SAMPLE * 3);
    const rgb = (hex) => [0, 2, 4].map((i) => parseInt(hex.slice(1 + i, 3 + i), 16));
    for (let y = 0; y < SAMPLE; y++)
      for (let x = 0; x < SAMPLE; x++) {
        const inside = subject && Math.hypot(x - 32, y - 32) < 18;
        px.set(rgb(inside ? ((x >> 2) & 1 ? subject : "#222222") : paper), (y * SAMPLE + x) * 3);
      }
    return px;
  };

  test("passes: a large square picture of a subject on the page colour", () => {
    assert.deepEqual(checkRasterPixels("a", { width: 1200, height: 1200, pixels: sample(PAPER, "#c0392b") }, { paper: PAPER }), []);
    // A slightly different paper (JPEG, a painter's own white) is within the tolerance.
    assert.deepEqual(checkRasterPixels("a", { width: 1024, height: 1030, pixels: sample("#f4eee0", "#c0392b") }, { paper: PAPER }), []);
    // A subject of one flat colour is a subject, not an empty page.
    const flat = sample(PAPER, null);
    for (let y = 20; y < 44; y++) for (let x = 20; x < 44; x++) flat.set([192, 57, 43], (y * SAMPLE + x) * 3);
    assert.deepEqual(checkRasterPixels("a", { width: 1200, height: 1200, pixels: flat }, { paper: PAPER }), []);
  });

  test("fails: too small, not square, the wrong background, or nothing on the page", () => {
    const ok = sample(PAPER, "#c0392b");
    assert.match(checkRasterPixels("a", { width: 800, height: 800, pixels: ok }, { paper: PAPER })[0], /too small/);
    assert.match(checkRasterPixels("a", { width: 1920, height: 1080, pixels: ok }, { paper: PAPER })[0], /not square/);
    assert.match(checkRasterPixels("a", { width: 1200, height: 1200, pixels: sample("#ffffff", "#c0392b") }, { paper: "#222222" })[0], /page colour/);
    assert.match(checkRasterPixels("a", { width: 1200, height: 1200, pixels: sample(PAPER, null) }, { paper: PAPER })[0], /empty/);
    assert.equal(RASTER_RULES.minSide, 1024);
  });

  test("reads a real PNG and JPEG file with Remotion's ffmpeg, the same on every machine", () => {
    const dir = tmp();
    const png = subjectOn(path.join(dir, "a.png"), PAPER);
    assert.deepEqual(checkRasterImage("a", png, { paper: PAPER }), []);
    assert.ok(checkRasterImage("a", png, { paper: "#222222" }).some((p) => p.includes("page colour")));
    const small = subjectOn(path.join(dir, "s.png"), PAPER, { width: 600, height: 600 });
    assert.ok(checkRasterImage("s", small, { paper: PAPER }).some((p) => p.includes("too small")));
    // The file's content decides its format, not its name; anything but PNG and JPEG is refused.
    fs.writeFileSync(path.join(dir, "x.png"), "RIFF0000WEBPVP8 not really");
    assert.match(checkRasterImage("x", path.join(dir, "x.png"), { paper: PAPER })[0], /not a PNG or JPEG/);
  });

  test("decodes every PNG row filter", () => {
    // ffmpeg's encoder picks filters per row; a picture written with each filter type must come back exact.
    const colour = (x, y) => `#${[x * 37 + y * 11, x * 5 + y * 53, (x ^ y) * 29].map((v) => (v & 255).toString(16).padStart(2, "0")).join("")}`;
    const file = makePng(path.join(tmp(), "f.png"), 7, 10, colour, { filters: true });
    const { width, height, pixels } = decodeRgbPng(fs.readFileSync(file));
    assert.deepEqual([width, height], [7, 10]);
    for (let y = 0; y < 10; y++)
      for (let x = 0; x < 7; x++) assert.equal(`#${[...pixels.subarray((y * 7 + x) * 3, (y * 7 + x) * 3 + 3)].map((v) => v.toString(16).padStart(2, "0")).join("")}`, colour(x, y), `${x},${y}`);
  });
});

describe("text-claims and claim-hedge (law L-002)", () => {
  const stamp = (beats, word, chips = [], claim) => [scene("s1", "stamp", beats, { word, chips, ...(claim ? { claim } : {}) })];
  const textClaims = (scenes, opts) => problemsOf(scenes, opts).filter((p) => checkOf(p) === "text-claims");
  test("a number on screen with its claim, said and stated, passes", () => {
    assert.deepEqual(textClaims(stamp(["b1"], "Năm 1913", [{ text: "2 xu một bát", claim: "c1" }], "c1")), []);
  });
  test("a number with no claim, a claim that does not exist, or one no beat of the scene cites fails", () => {
    assert.match(textClaims(stamp(["b1"], "Năm 1913")).join(), /word "Năm 1913" shows a number but names no claim/);
    assert.match(textClaims(stamp(["b1"], "Năm 1913", [], "c99")).join(), /names claim "c99", which is not one the editor confirmed/);
    assert.match(textClaims(stamp(["b1"], "Năm 1913", [], "c2")).join(), /names claim c2, which no beat of this scene cites \(c1\)/);
  });
  test("a number the claim does not state fails", () => {
    assert.match(textClaims(stamp(["b1"], "Năm 1914", [], "c1")).join(), /shows 1914, which claim c1 .* does not state/);
  });
  // #152: a field a scene declares but does not draw is not text on screen.
  test("a tableau's cast name, token, layout and note hold no number on screen; a label it draws still does", () => {
    const tableau = (steps) => [scene("s1", "tableau", ["b1"], { cast: [{ name: "lo 2", token: "dot" }, { name: "mẻ 3", art: "x" }], steps }, { motion: "none" })];
    const fig = (scenes) => problemsOf(scenes).filter((p) => ["text-claims", "numbers-in-text"].includes(checkOf(p)));
    assert.deepEqual(fig(tableau([{ at: "phở", who: ["lo 2"], layout: "row", note: "đợi 2 giây rồi mới hiện" }])), []);
    assert.match(fig([scene("s1", "stamp", ["b1"], { word: "Lò 2", chips: [] })]).join(), /word "Lò 2" shows a number but names no claim/, "a word drawn on screen with a number still needs its claim");
    assert.match(fig([scene("s1", "map", ["b1"], { view: "vietnam", markers: [{ name: "Lò 2", lon: 106, lat: 21, at: "phở" }] })]).join(), /markers\.0\.name "Lò 2" shows a number/, "a map marker's name is drawn");
  });
  test("a text that names a claim confirmed only in part may show its number: the renderer hedges it", () => {
    const weak = claims.map((c) => (c.id === "c2" ? { ...c, editor: { verdict: "partly", note: "" } } : c));
    const s = stamp(["b2"], "70% người trẻ", [], "c2");
    assert.deepEqual(problemsOf(s, { claimList: weak }).filter((p) => ["text-claims", "numbers-in-text", "certainty-from-verdict"].includes(checkOf(p))), []);
  });
  test("a claim the editor could not check (unverified) stays off the screen, a partly one is not shown in the opening", () => {
    const unver = claims.map((c) => (c.id === "c1" ? { ...c, editor: { verdict: "unverified", note: "" } } : c));
    const weak = claims.map((c) => (c.id === "c1" ? { ...c, editor: { verdict: "partly", note: "" } } : c));
    assert.match(problemsOf(stamp(["b1"], "Năm 1913", [], "c1"), { claimList: weak }).join(), /"partly"\) in the video's opening scene/);
    assert.match(problemsOf(stamp(["b1"], "Năm 1913", [], "c1"), { claimList: unver }).join(), /could not check \("unverified"\), so its number is not shown/);
  });
  test("a project from before the check keeps it as a warning only", () => {
    const { problems, warnings } = splitBySince(textClaims(stamp(["b1"], "Năm 1913")), "2026-11-20");
    assert.deepEqual(problems, []);
    assert.equal(warnings.length, 1);
  });
  test("kinds: a measure, a year, a statement", () => {
    assert.equal(kindOf("Một năm"), "measure");
    assert.equal(kindOf("2 xu"), "measure");
    assert.equal(kindOf("Năm 1913"), "year");
    assert.equal(kindOf("Nước mắm Phú Quốc"), "statement");
  });
  test("the stamp \"Một năm\" over a claim confirmed in part is drawn \"Khoảng một năm\"", () => {
    const sb = { scenes: [scene("c03-s2", "stamp", ["c03-b2"], { word: "Một năm", claim: "c9", chips: [{ text: "ủ trong thùng gỗ", claim: "c10" }, { text: "không claim" }] })] };
    const out = hedgeStoryboard(sb, { c9: "partly", c10: "supported" }).scenes[0].props;
    assert.equal(out.word, "Khoảng một năm");
    assert.equal(out.chips[0].text, "ủ trong thùng gỗ", "a claim confirmed in full is shown as written");
    assert.equal(out.chips[1].text, "không claim");
    assert.equal(hedgeStoryboard(sb, { c9: "unverified" }).scenes[0].props.word, "Khoảng một năm");
    assert.equal(hedgeText("2024", "partly"), "Khoảng năm 2024");
    assert.equal(hedgeText("Khoảng một năm", "partly"), "Khoảng một năm", "never hedged twice");
    assert.equal(hedgeStoryboard(sb, {}).scenes[0].props.word, "Một năm", "an old video with no verdicts is drawn as it was");
    assert.equal(sb.scenes[0].props.word, "Một năm", "the storyboard itself is not changed");
  });
  test("a number in words with no claim fails where a beat cites a weak claim, and ordinary words do not", () => {
    const weak = claims.map((c) => (c.id === "c2" ? { ...c, editor: { verdict: "partly", note: "" } } : c));
    assert.match(textClaims(stamp(["b2"], "Một năm"), { claimList: weak }).join(), /word "Một năm" shows a number but names no claim/);
    assert.deepEqual(textClaims(stamp(["b1"], "Một bát"), { claimList: weak }), [], "no weak claim in this scene");
    assert.deepEqual(textClaims(stamp(["b2"], "Mỗi năm"), { claimList: weak }), [], "\"mỗi năm\" is not a number");
    assert.deepEqual(textClaims(stamp(["b1"], "Một bát")), []);
  });
  test("a number word counts only before a unit: the four strings of the studio regression pass even beside a weak claim", () => {
    const weak = claims.map((c) => (c.id === "c2" ? { ...c, editor: { verdict: "partly", note: "" } } : c));
    for (const t of ["một bài viết", "Cùng một đợt", "…thành một chuỗi…", "…rộng hơn một hạt…", "một bát"]) {
      assert.deepEqual(textClaims(stamp(["b2"], t), { claimList: weak }), [], t);
      assert.equal(hedgeStoryboard({ scenes: [scene("s1", "stamp", ["b2"], { word: t, claim: "c2" })] }, { c2: "partly" }).scenes[0].props.word, t, t);
    }
    for (const t of ["Một năm", "hai xu", "ba tháng"]) assert.match(textClaims(stamp(["b2"], t), { claimList: weak }).join(), /shows a number but names no claim/, t);
  });
  test("a text under the object that holds the claim inherits it, in the check and in the renderer", () => {
    const sb = { scenes: [scene("s1", "stamp", ["b2"], { word: "Nước mắm", claim: "c1", chips: [{ text: "2 xu" }], tags: [{ label: "gần 3 xu" }, { label: "5 xu" }], sub: { text: "Một năm" } })] };
    const out = hedgeStoryboard(sb, { c1: "partly" }).scenes[0].props;
    assert.equal(out.word, "Nước mắm", "no number, no hedge");
    assert.equal(out.chips[0].text, "Khoảng 2 xu");
    assert.equal(out.tags[0].label, "gần 3 xu", "already softened");
    assert.equal(out.tags[1].label, "Khoảng 5 xu");
    assert.equal(out.sub.text, "Khoảng một năm");
  });
  test("a hedge counts only right before the first number, and goes there", () => {
    for (const t of ["Có lẽ một năm", "Ước tính 2 năm", "Gần một năm", "Chừng 3 tháng", "Hơn 100 năm", "Khoảng 3 km", "Độ 3 km", "Khoảng năm 1859", "Theo truyền thuyết, năm 1859"]) assert.equal(hedgeText(t, "partly"), t, t);
    const cases = {
      "Bảo Đại 1926": "Bảo Đại khoảng năm 1926",
      "Bảo tàng 3 tầng": "Bảo tàng khoảng 3 tầng",
      "Kể từ năm 1859": "Kể từ khoảng năm 1859",
      "Độ ẩm 80%": "Độ ẩm khoảng 80%",
      "Trên bàn 3 bát": "Trên bàn khoảng 3 bát",
      "Khoảng cách 3 km": "Khoảng cách khoảng 3 km",
      "Hà Nội 1954": "Hà Nội khoảng năm 1954",
      "Năm 1859": "Khoảng năm 1859",
      "1859": "Khoảng năm 1859",
      "Một năm": "Khoảng một năm",
      "2 xu": "Khoảng 2 xu",
      "Nước mắm": "Nước mắm",
    };
    for (const [t, want] of Object.entries(cases)) assert.equal(hedgeText(t, "partly"), want, t);
    assert.equal(hedgeText("Bảo Đại 1926", "supported"), "Bảo Đại 1926");
  });
  test("a name with a digit inside is not a number (#152): \"Vitamin B12\" is left alone, a number after it is hedged", () => {
    assert.equal(kindOf("Vitamin B12"), "statement");
    assert.equal(hedgeText("Vitamin B12", "partly"), "Vitamin B12");
    assert.equal(hedgeText("Cúm H5N1", "partly"), "Cúm H5N1");
    assert.equal(hedgeText("Vitamin B12 2 mg", "partly"), "Vitamin B12 khoảng 2 mg");
    assert.equal(hedgeText("3km", "partly"), "Khoảng 3km", "a token that starts with a digit is still a number");
  });
  test("one definition of a number for the hedges and the figure checks: a name with a digit needs no claim, a number still does", () => {
    // figuresIn and the hedges share startsNumber (core/renderer/hedges.mjs).
    assert.deepEqual(figuresIn("Vitamin B12, cúm H5N1"), []);
    assert.deepEqual(figuresIn("3km").map((f) => f.value), [3]);
    assert.deepEqual(figuresIn("2 xu").map((f) => f.value), [2]);
    assert.deepEqual(figuresIn("COVID-19").map((f) => f.value), [19]);
    for (const t of ["Vitamin B12", "3km", "2 xu", "B12 và 3km", "x"]) assert.equal(figuresIn(t).length > 0 || hasNumber(t), hasNumber(t), `${t}: figuresIn and the hedges agree`);
    assert.deepEqual(textClaims(stamp(["b1"], "Vitamin B12")), [], "a name with a digit is not held to a claim");
    assert.match(textClaims(stamp(["b1"], "3km")).join(), /word "3km" shows a number but names no claim/);
    assert.match(textClaims(stamp(["b1"], "Vitamin B12 2 mg")).join(), /shows a number but names no claim/);
    assert.ok(startsNumber("3km", 0) && !startsNumber("B12", 1) && !startsNumber("H5N1", 1) && startsNumber("a 2", 2));
  });
  test("the renderer's root applies the hedges (structural check claim-hedge)", () => {
    const sources = { [STRUCTURAL_CHECKS["claim-hedge"].file]: fs.readFileSync(path.join(ROOT, STRUCTURAL_CHECKS["claim-hedge"].file), "utf8") };
    assert.deepEqual(unknownChecks([{ check: ["claim-hedge"] }], sources), []);
  });
});

describe("voice-pace (law L-007)", () => {
  test("the studio's pace (about 4 words per second) passes", () => {
    assert.deepEqual(checkVoicePace({ words: 280, seconds: 70 }), []);
  });
  test("a voice saved at half its sample rate (about 2 words per second) fails and names the sample rate", () => {
    const [p] = checkVoicePace({ words: 280, seconds: 140 });
    assert.match(p, /voice-pace/);
    assert.match(p, /sample rate/);
  });
  test("too fast fails and says to shorten the lines", () => {
    const [p] = checkVoicePace({ words: 400, seconds: 60 });
    assert.match(p, /too fast/);
  });
  test("exactly the floor and the ceiling pass; just outside fails", () => {
    assert.deepEqual(checkVoicePace({ words: 32, seconds: 10 }), []);
    assert.deepEqual(checkVoicePace({ words: 50, seconds: 10 }), []);
    assert.equal(checkVoicePace({ words: 31, seconds: 10 }).length, 1);
    assert.equal(checkVoicePace({ words: 51, seconds: 10 }).length, 1);
  });
  test("no words or no time has nothing to check", () => {
    assert.deepEqual(checkVoicePace({ words: 0, seconds: 10 }), []);
    assert.deepEqual(checkVoicePace({ words: 10, seconds: 0 }), []);
  });
});

describe("repeated-line (a short sentence stuck on chapter after chapter)", () => {
  // 10/12/2026: "Gọi là gì?" said as a bare sentence at the end of every chapter.
  const beatOf = (id, text) => ({ id, role: "body", text, say: "", highlights: [], breath: "short", claimIds: [], visual: "" });
  const scriptOf = (texts) => ({ publish: { title: "t" }, chapters: texts.map((t, i) => ({ id: `c0${i}`, label: "", question: "?", beats: [beatOf(`c0${i}-b1`, t)] })) });
  test("the same short sentence in three beats is refused", () => {
    const p = checkRepeatedLine(scriptOf(["Một ý. Gọi là gì?", "Hai ý. Gọi là gì?", "Ba ý. Gọi là gì?"]));
    assert.equal(p.length, 1);
    assert.match(p[0], /"gọi là gì" is said word for word in 3 beats.*\[check repeated-line\]/);
  });
  test("twice (opening and outro) passes, and so does a longer sentence", () => {
    assert.deepEqual(checkRepeatedLine(scriptOf(["Gọi là gì?", "Giữa chừng.", "Gọi là gì?"])), []);
    assert.deepEqual(checkRepeatedLine(scriptOf(["Câu này dài hơn bốn từ rất nhiều.", "Câu này dài hơn bốn từ rất nhiều.", "Câu này dài hơn bốn từ rất nhiều."])), []);
  });
});

describe("brand-names (law L-003)", () => {
  test("a listed brand is found whatever the case, accents or hyphens", () => {
    assert.deepEqual(brandsIn("Một ly ở HIGHLANDS giá vừa phải."), ["Highlands"]);
    assert.deepEqual(brandsIn("cà phê trung nguyen pha phin"), ["Trung Nguyên"]);
    assert.deepEqual(brandsIn("nước tương Chin su"), ["Chin-su"]);
    assert.deepEqual(brandsIn("KFC và Lotteria"), ["KFC", "Lotteria"]);
  });
  test("text that names no brand passes, and a brand inside a longer word is not found", () => {
    assert.deepEqual(brandsIn("Bánh cuốn chấm với nước mắm, cà phê phin ở Tây Nguyên."), []);
    assert.deepEqual(brandsIn("Nhiều tiệm bán gà rán kfcx giả"), []);
    assert.deepEqual(checkBrandNames("beat b1", "Phở gánh trên phố"), []);
  });
  test("a script line that names a brand is refused, with the law and the check in the message", () => {
    const p = checkBrandNames("beat b1", "Ở Starbucks người ta uống cà phê sữa.");
    assert.equal(p.length, 1);
    assert.match(p[0], /beat b1 .* names the brand "Starbucks" \[law L-003\] \[check brand-names\]/);
  });
  test("a storyboard text that names a brand is refused", () => {
    const scenes = [scene("s1", "stat", ["b1"], { label: "giá một bát ở Phở 24", value: 2, unit: "xu", claim: "c1" })];
    assert.match(problemsOf(scenes).join(), /scene s1: label .* names the brand "Phở 24".*\[check brand-names\]/);
    const clean = [scene("s1", "stat", ["b1"], { label: "giá một bát", value: 2, unit: "xu", claim: "c1" })];
    assert.deepEqual(problemsOf(clean).filter((p) => checkOf(p) === "brand-names"), []);
  });
});
