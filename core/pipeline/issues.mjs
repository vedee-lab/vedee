/* eslint-disable @remotion/non-pure-animation -- "transition" here names a kind of fault; nothing in this file animates */
// Q4: the way back for faults in Vedee's own code. A director's note marked fix "code" is something no maker of the
// video can fix: the renderer draws it wrong. Each project keeps its open ones in work/core-issues.json; across a
// workspace, a kind of fault seen in two videos or more becomes a task for Vedee itself (`vedee issues`).
import fs from "node:fs";
import path from "node:path";

/** Kinds of renderer fault, each with what it means (in the channel's language, for the owner) and words that mark it. */
export const CODE_KINDS = {
  "backdrop-over-text": { label: "Nền trang trí của chương chạm hay chạy sau chữ", words: ["lớp nền", "nền", "cột", "đường sóng", "lá tre", "đèn lồng", "hoa trang trí", "trang trí góc", "lớp trang trí"] },
  "art-over-text": { label: "Hình của cảnh đè lên chữ", words: ["che", "đè", "chạm", "ống khói", "tòa nhà", "hình"] },
  "text-clipped": { label: "Chữ bị cắt, tràn mép hay xuống dòng ngoài ý", words: ["xuống dòng", "tràn", "bị cắt", "mép khung", "ngắt dòng"] },
  "text-size": { label: "Cỡ chữ không đều giữa các nhãn", words: ["cỡ chữ", "nhỏ hơn rõ", "cùng cỡ"] },
  "contrast": { label: "Chữ kém tương phản với nền", words: ["tương phản", "highlight"] },
  "map-label": { label: "Nhãn bản đồ đè lên đất liền", words: ["bản đồ", "dải đất", "đất liền"] },
  "transition": { label: "Chuyển cảnh hỏng", words: ["chuyển cảnh", "khung trắng", "chớp"] },
  other: { label: "Lỗi khác trong code dựng hình", words: [] },
};

/** Which kind a director's note is about, by its words, for notes written before the director gave a kind. */
export const classifyCodeNote = (note) => {
  const text = String(note ?? "").normalize("NFC").toLowerCase();
  // The most specific kinds first: a backdrop "touching" text is about the backdrop, not any picture.
  for (const kind of ["map-label", "backdrop-over-text", "contrast", "text-size", "text-clipped", "transition", "art-over-text"]) {
    if (CODE_KINDS[kind].words.some((w) => text.includes(w))) return kind;
  }
  return "other";
};

/** A director's entry that is a renderer fault: fix "code", or a blocker wrongly marked "none". */
export const isCodeFault = (x) => !x.ok && (x.fix === "code" || (x.severity === "blocker" && x.fix === "none"));

/**
 * The open renderer faults of a review (review.json): each scene's latest note of each kind, from every viewing,
 * since a later viewing often looks only at what was returned. The kind is the director's, else read from the note.
 */
export const codeIssuesOf = (review) => {
  const latest = new Map();
  (review?.rounds ?? []).forEach((round, i) => {
    for (const x of round.scenes ?? []) {
      if (!isCodeFault(x)) continue;
      const kind = CODE_KINDS[x.codeKind] ? x.codeKind : classifyCodeNote(x.note);
      latest.set(`${x.id}:${kind}`, { scene: x.id, kind, severity: x.severity, note: x.note, viewing: i + 1 });
    }
  });
  return [...latest.values()].sort((a, b) => a.scene.localeCompare(b.scene) || a.kind.localeCompare(b.kind));
};

/** A project's open renderer faults: work/core-issues.json when written, else read from its review. */
export const projectIssues = (dir) => {
  const file = path.join(dir, "work", "core-issues.json");
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, "utf8")).issues ?? [];
  const review = path.join(dir, "review.json");
  return fs.existsSync(review) ? codeIssuesOf(JSON.parse(fs.readFileSync(review, "utf8"))) : [];
};

/** Tasks for Vedee: each kind of fault open in at least `min` projects, with where it was seen. */
export const coreTasks = (byProject, min = 2) => {
  const kinds = new Map();
  for (const [project, issues] of Object.entries(byProject)) {
    for (const issue of issues) {
      const k = kinds.get(issue.kind) ?? { kind: issue.kind, label: CODE_KINDS[issue.kind]?.label ?? issue.kind, projects: new Set(), seen: [] };
      k.projects.add(project);
      k.seen.push({ project, ...issue });
      kinds.set(issue.kind, k);
    }
  }
  return [...kinds.values()]
    .filter((k) => k.projects.size >= min)
    .map((k) => ({ kind: k.kind, label: k.label, projects: [...k.projects].sort(), seen: k.seen }))
    .sort((a, b) => b.projects.length - a.projects.length || b.seen.length - a.seen.length);
};
