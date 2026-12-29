/* global console, process */
// `vedee` commands for checking a project and the owner's gates: check, resolve, approve, redo, show.
import fs from "node:fs";
import path from "node:path";
import { WORKSPACE } from "../../pipeline/paths.mjs";
import { artifactPath, checkDirection, scriptGateProblems, hasArtifact, loadCatalog, readDirection, scriptAsText, svgArtNames } from "../../pipeline/phases.mjs";
import { PHASES, read, fail, load, setPhase, setDecision } from "../context.mjs";
import { schemaProblems } from "../since.mjs";
import { dropStoryboardNotes, savedStoryboardNotes } from "../returns.mjs";
import { record, recordApproval, resetFrom, phasesToReset, staleInputs, videoGateProblems } from "../lock.mjs";
import { commands } from "../commands.mjs";
import { check, runPhase } from "../shared.mjs";
import { writeVoiceSheet } from "../voice-sheet.mjs";

Object.assign(commands, {
  check(id) {
    const problems = check(id);
    if (problems.length) {
      console.error(`${id}: ${problems.length} problem(s)`);
      for (const p of problems) console.error(`  - ${p}`);
      process.exit(1);
    }
    console.log(`${id}: all checks passed`);
  },

  /**
   * The checks on the storyboard as it stands; a project that has no voice yet is not a fault of the storyboard.
   * As the storyboard phase holds it: every picture it names is shared art or in 6-art-brief.json (strictArt).
   */
  storyboardProblems: (id) => check(id, { strictArt: true }).filter((p) => !p.startsWith("no voice yet")),
  /**
   * `vedee resolve <project> storyboard`: the person mended the scenes the director returned by hand. The checks must pass
   * on the storyboard as it stands; then the saved notes and the rejected attempt are dropped and the phase is done, so
   * `vedee run` does not apply the notes again over the person's work.
   */
  resolve(id, phase) {
    if (phase === "direction") return commands.resolveDirection(id);
    if (phase !== "storyboard") fail("usage: vedee resolve <project> storyboard | direction");
    const { dir } = load(id);
    if (!fs.existsSync(path.join(dir, "6-storyboard.json"))) fail(`${id}: there is no 6-storyboard.json to resolve; run: vedee storyboard ${id}`);
    const problems = commands.storyboardProblems(id);
    if (problems.length) {
      console.error(`${id}: the storyboard still has ${problems.length} problem(s); mend them, then vedee resolve ${id} storyboard again`);
      for (const p of problems) console.error(`  - ${p}`);
      process.exit(1);
    }
    const had = savedStoryboardNotes(dir).length;
    dropStoryboardNotes(dir);
    setPhase(dir, "storyboard", "done");
    record(id, "storyboard");
    console.log(`${id}: storyboard resolved${had ? ` (${had} saved note(s) of the director dropped)` : ""}; continue with: vedee run ${id}`);
  },

  /**
   * `vedee resolve <project> direction`: the script's words changed after the direction was made (an approved script
   * reworded), and the person keeps the direction, hand mends included. The direction's checks run against the script
   * as it stands; when they pass the direction is recorded as current, so `vedee run` does not redo direction,
   * storyboard and art from scratch. A storyboard that is out of date only because of the script is checked and
   * recorded with it; anything else (art, sound, voice) is left as it is, to be judged on its own inputs.
   */
  resolveDirection(id) {
    const { dir, project, channel } = load(id);
    const direction = readDirection(dir);
    if (!direction) fail(`${id}: there is no 5-direction.json to resolve; run: vedee direction ${id}`);
    if (!fs.existsSync(path.join(dir, "4-script.json"))) fail(`${id}: there is no 4-script.json; run: vedee script ${id}`);
    // Only the script's words may have moved: when the channel's laws or editorial changed too, the direction was made
    // for other rules, and passing checkDirection is not enough to call it current.
    const others = staleInputs(id, "direction").filter((k) => k !== "4-script.json");
    if (others.length) fail(`${id}: the direction is also out of date because ${others.join(", ")} changed, so it cannot be kept as it is; write it again: vedee redo ${id} direction`);
    const script = read(path.join(dir, "4-script.json"));
    const catalog = loadCatalog(WORKSPACE, project.channel, id);
    const problems = [...schemaProblems("direction", direction, project.created), ...checkDirection(direction, catalog, [], script, channel)];
    if (problems.length) {
      console.error(`${id}: the direction does not fit the script as it stands (${problems.length} problem(s)); it is left as it is`);
      for (const p of problems) console.error(`  - ${p}`);
      console.error(`  mend 5-direction.json and resolve again, or write it again: vedee redo ${id} direction`);
      process.exit(1);
    }
    setPhase(dir, "direction", "done");
    record(id, "direction");
    const kept = ["direction"];
    // The storyboard reads the script too. When the script is all that moved it, hold it to its checks and keep it.
    const sbDone = project.phases.storyboard?.status === "done" && fs.existsSync(path.join(dir, "6-storyboard.json"));
    if (sbDone && staleInputs(id, "storyboard").join() === "4-script.json") {
      const sbProblems = check(id, { strictArt: true }).filter((p) => !p.startsWith("no voice yet"));
      if (sbProblems.length) {
        console.log(`${id}: the storyboard no longer fits the script (${sbProblems.length} problem(s)); vedee run will redo it`);
        for (const p of sbProblems) console.log(`  - ${p}`);
      } else {
        record(id, "storyboard");
        kept.push("storyboard");
      }
    }
    console.log(`${id}: ${kept.join(" and ")} kept for the script as it stands; continue with: vedee run ${id}`);
  },

  /** Pass a gate: `approve <project> angle --pick a2`, `approve <project> voice`, `approve <project> video`. */
  approve(id, gate, ...flags) {
    const { dir, channel } = load(id);
    const force = flags.includes("--force");
    if (gate === "angle") {
      if (!hasArtifact(dir, "angle")) fail("no angles yet: vedee angle " + id);
      const a = read(artifactPath(dir, "angle"));
      const pick = flags[flags.indexOf("--pick") + 1];
      if (!flags.includes("--pick") || !a.angles.some((x) => x.id === pick))
        fail(`choose one: vedee approve ${id} angle --pick <${a.angles.map((x) => x.id).join("|")}>   (recommended: ${a.recommended})`);
      setDecision(dir, "angle", pick);
      setPhase(dir, "angle", "done");
      recordApproval(id, "angle", { pick });
    } else if (gate === "script") {
      fail(`there is no script gate since ADR 0019: the editor and the machine checks answer for the script, and the video gate refuses a script that still has problems. Go on with: vedee run ${id}`);
    } else if (gate === "voice") {
      if (!fs.existsSync(path.join(dir, "timeline.json"))) fail("no voice yet: vedee voice " + id);
      // The owner approves the reading of the words as they now stand, never an older one.
      const changed = staleInputs(id, "voice");
      if (changed.length) fail(`${id}: the recording is older than ${changed.join(", ")}; read it again, then listen: vedee voice ${id}`);
      setPhase(dir, "voice", "done");
      recordApproval(id, "voice");
    } else if (gate === "video") {
      if (!fs.existsSync(path.join(dir, "out", `${id}.mp4`))) fail("no video yet: vedee render " + id);
      // D6: the gate opens only on a video the director accepted. Overriding it needs a reason, kept in the lock.
      const problems = [...videoGateProblems(id), ...scriptGateProblems(dir, channel)];
      const reason = flags.includes("--reason") ? (flags[flags.indexOf("--reason") + 1] ?? "").trim() : "";
      if (problems.length && !(force && reason))
        fail(
          `${id}: chưa duyệt được video:\n  - ${problems.join("\n  - ")}\n` +
            `Sửa rồi chạy lại vedee run ${id}; hoặc, nếu vẫn muốn duyệt, ghi rõ lý do: vedee approve ${id} video --force --reason "<lý do>"`,
        );
      setPhase(dir, "review", "done", problems.length ? `duyệt khi đạo diễn chưa chấp nhận: ${reason}` : undefined);
      recordApproval(id, "video", problems.length ? { forced: { reason, problems } } : {});
    } else fail("usage: vedee approve <project> angle --pick <id> | voice | video");
    console.log(`${id}: ${gate} approved (this exact content). Continue with: vedee run ${id}`);
  },

  /** Mark a phase and what depends on it as not done, so `run` redoes them: its own parallel line (storyboard, art) and the phases after the lines (render, review), never another line (sound, voice). Files stay until overwritten. */
  redo(id, phase) {
    if (!PHASES.includes(phase)) fail(`usage: vedee redo <project> <${PHASES.join("|")}>`);
    resetFrom(id, phase);
    console.log(`${id}: reset ${phasesToReset(phase).join(", ")}`);
  },

  sound: (id) => runPhase(id, "sound"),
  /** Print what a gate is asking you to approve. */
  show(id, what) {
    const { dir, channel } = load(id);
    if (what === "script") return console.log(scriptAsText(dir));
    if (what === "voice") return console.log(path.relative(WORKSPACE, writeVoiceSheet(id)));
    if (what === "direction") {
      const d = readDirection(dir);
      if (!d) fail("no creative direction yet: vedee direction " + id);
      console.log(`Ý tưởng:   ${d.concept}\nKhác biệt: ${d.differs}\n\nBảng màu:  ${Object.entries(d.palette).map(([k, v]) => `${k} ${v}`).join("  ")}\nNền:       ${d.background.texture}\nKhông khí: ${d.background.ambience} (${d.background.ambienceAmount})\nPhông cảnh: ${d.backdrops.map((b) => `[${b.chapters.join(", ")}] ${b.description}`).join("\n            ") || "không có"}\nNét vẽ:    ${d.artStyle}\nChuyển động: cảnh ${d.motion.sceneTransition}, chương ${d.motion.chapterTransition}, máy quay ${d.motion.camera}, vân ${d.motion.grain}\nNhạc:      ${d.music}\nTiếng động: ${d.sound}`);
      for (const f of ["music.json", "sfx.json"]) if (fs.existsSync(path.join(dir, f))) console.log(`\n${f}: ${JSON.stringify(read(path.join(dir, f)))}`);
      return;
    }
    if (what === "art") {
      // One HTML page with every generated illustration, to judge them at a glance.
      const names = svgArtNames(dir);
      const cells = names.map((n) => `<figure>${fs.readFileSync(path.join(dir, "art", `${n}.svg`), "utf8")}<figcaption>${n}</figcaption></figure>`);
      const out = path.join(dir, "out", "art-sheet.html");
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, `<!doctype html><meta charset="utf-8"><title>${id} art</title><style>body{margin:24px;background:${channel.theme.colors.paper};font:16px sans-serif;display:grid;grid-template-columns:repeat(4,1fr);gap:16px}figure{margin:0;text-align:center}svg{width:100%;height:auto}</style>${cells.join("")}`);
      return console.log(`${names.length} illustrations → ${path.relative(WORKSPACE, out)}`);
    }
    if (what === "review") {
      const file = path.join(dir, "review.json");
      if (!fs.existsSync(file)) fail("the director has not reviewed the video yet: vedee run " + id);
      const r = read(file);
      r.rounds.forEach((round, i) => console.log(`Lần xem ${i + 1}: ${round.summary}`));
      console.log(r.open.length ? "\nCòn mở:" : "\nKhông còn ghi chú nào mở.");
      const blockers = r.open.filter((x) => x.severity === "blocker");
      if (blockers.length) console.log(`\nĐạo diễn CHƯA chấp nhận video: còn ${blockers.length} lỗi chặn.`);
      for (const x of r.open) console.log(`  ${x.severity === "blocker" ? "✗" : "·"} ${x.id}${x.fix === "code" || (x.severity === "blocker" && x.fix === "none") ? " [lỗi trong code dựng hình]" : ""}: ${x.note}`);
      return;
    }
    if (what === "angle") {
      const a = read(artifactPath(dir, "angle"));
      for (const x of a.angles)
        console.log(`${x.id}${x.id === a.recommended ? " (recommended)" : ""}  ${x.title}\n   hook: ${x.hook}\n   question: ${x.coreQuestion}\n   evidence: ${x.evidence}   risk: ${x.risk}\n`);
      return;
    }
    fail("usage: vedee show <project> angle|script|direction|voice|art|review");
  },
});
