// Q4: faults in Vedee's own code go back to Vedee (core/pipeline/issues.mjs).
import assert from "node:assert/strict";
import { test } from "node:test";
import { classifyCodeNote, codeIssuesOf, coreTasks, isCodeFault } from "../pipeline/issues.mjs";

test("a note is read for the kind of fault it describes", () => {
  // The director's own notes on bánh mì and hủ tiếu, 27/11/2026.
  assert.equal(classifyCodeNote("Cột tan mọc sau chữ \"Tây\" trong tiêu đề, nét của \"â\" chạm vào nó."), "backdrop-over-text");
  assert.equal(classifyCodeNote("Lá tre nền chạm cuối tiêu đề \"Hủ tiếu Mỹ Tho\"."), "backdrop-over-text");
  assert.equal(classifyCodeNote("Đường sóng nền và cột tan chạy qua tiêu đề. Hai hình oval cùng cỡ."), "backdrop-over-text");
  assert.equal(classifyCodeNote("Ống khói của tòa nhà chạy lên tận vùng tiêu đề và đè lên chữ."), "art-over-text");
  assert.equal(classifyCodeNote("Tiêu đề xuống dòng và dòng hai bị tờ giấy che."), "text-clipped");
  assert.equal(classifyCodeNote("Nhãn \"Ổ ngắn vừa tay\" nhỏ hơn rõ rệt so với hai nhãn kia."), "text-size");
  assert.equal(classifyCodeNote("Vệt highlight đậm, chữ kém tương phản."), "contrast");
  assert.equal(classifyCodeNote("Thẻ nhãn \"Quảng Ngãi\" che một phần dải đất miền Trung."), "map-label");
  assert.equal(classifyCodeNote("Một điều lạ."), "other");
});

test("only renderer faults count: fix code, or a blocker no maker was named for", () => {
  assert.ok(isCodeFault({ ok: false, severity: "minor", fix: "code" }));
  assert.ok(isCodeFault({ ok: false, severity: "blocker", fix: "none" }));
  assert.ok(!isCodeFault({ ok: false, severity: "blocker", fix: "storyboard" }));
  assert.ok(!isCodeFault({ ok: true, severity: "none", fix: "none" }));
});

test("a review's faults: each scene's latest note of each kind, the director's kind first", () => {
  const review = {
    rounds: [
      { scenes: [{ id: "s1", ok: false, severity: "minor", fix: "code", note: "Lá tre nền chạm chữ." }, { id: "s2", ok: false, severity: "blocker", fix: "art", note: "Sai hình." }] },
      { scenes: [{ id: "s1", ok: false, severity: "minor", fix: "code", note: "Lá tre vẫn chạm chữ." }, { id: "s3", ok: false, severity: "minor", fix: "code", codeKind: "transition", note: "Có gì đó." }] },
    ],
  };
  assert.deepEqual(codeIssuesOf(review), [
    { scene: "s1", kind: "backdrop-over-text", severity: "minor", note: "Lá tre vẫn chạm chữ.", viewing: 2 },
    { scene: "s3", kind: "transition", severity: "minor", note: "Có gì đó.", viewing: 2 },
  ]);
  assert.deepEqual(codeIssuesOf(null), []);
});

test("a kind of fault open in two videos becomes a task for Vedee; one video is not enough", () => {
  const leaf = (scene) => ({ scene, kind: "backdrop-over-text", severity: "minor", note: "chạm chữ" });
  const tasks = coreTasks({ "banh-mi": [leaf("c01-s2"), leaf("c03-s1")], "hu-tieu": [leaf("c02-s1"), { scene: "c06-s2", kind: "map-label", severity: "minor", note: "" }], pho: [] });
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].kind, "backdrop-over-text");
  assert.deepEqual(tasks[0].projects, ["banh-mi", "hu-tieu"]);
  assert.equal(tasks[0].seen.length, 3);
});
