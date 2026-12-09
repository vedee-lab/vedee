// ADR 0019: with no script gate, the video gate also answers for the words. A script that cites a claim the editor never
// checked, or that still breaks a script check, keeps the owner's last gate shut.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveChannel } from "../pipeline/channel.mjs";
import { scriptGateProblems } from "../pipeline/phases.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const channel = resolveChannel(JSON.parse(fs.readFileSync(path.join(ROOT, "core/workspace/template/channels/example/channel.json"), "utf8")));
const beat = (id, text, claimIds, role = "body") => ({ id, role, text, say: "", highlights: [], breath: "short", claimIds, visual: "" });
const script = {
  publish: { title: "t" },
  chapters: [
    { id: "hook", label: "", question: "Vì sao?", beats: [beat("hook-b1", "Bánh mì đến năm 1859.", ["c1"], "hook")] },
    { id: "c01", label: "Một", question: "Rồi sao?", beats: [beat("c01-b1", "Bánh mì đến năm 1859.", ["c1"]), beat("outro-b1", "Bạn nghĩ sao?", [], "cta")] },
  ],
};
const research = {
  sources: [{ id: "s1", url: "https://example.org/a" }],
  questions: [{ id: "q1" }],
  claims: ["c1", "c2", "c3", "c4", "c5", "c6"].map((id) => ({ id, questionId: "q1", text: "Bánh mì đến năm 1859.", sourceIds: ["s1"], confidence: "high" })),
};
const project = (verification) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-script-gate-"));
  fs.writeFileSync(path.join(dir, "4-script.json"), JSON.stringify(script));
  fs.writeFileSync(path.join(dir, "3-research.json"), JSON.stringify(research));
  if (verification) fs.writeFileSync(path.join(dir, "3-verification.json"), JSON.stringify(verification));
  return dir;
};

test("a script on a claim the editor confirmed passes the gate", () => {
  const problems = scriptGateProblems(project({ claims: [{ id: "c1", verdict: "supported", note: "" }] }), channel);
  assert.ok(!problems.some((p) => /chưa kiểm chứng/.test(p)), problems.join("\n"));
});

test("a script citing a claim nobody verified is held", () => {
  const problems = scriptGateProblems(project(null), channel);
  assert.ok(problems.some((p) => /chưa kiểm chứng \(c1\)/.test(p)), problems.join("\n"));
});

test("a claim the editor found unsupported is held", () => {
  const problems = scriptGateProblems(project({ claims: [{ id: "c1", verdict: "unsupported", note: "nguồn không nói" }] }), channel);
  assert.ok(problems.some((p) => /does not support/.test(p)), problems.join("\n"));
});
