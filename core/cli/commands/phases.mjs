/* global console, process */
// `vedee` commands for running the phases: the lead's review loops, brief, editor, art, step, run, advance, plan.
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { LlmError } from "../../pipeline/llm.mjs";
import { WORKSPACE } from "../../pipeline/paths.mjs";
import { artifactPath, PHASE_FN, readDirection, readVerification, reviewArt, reviewScript, reviewVideo, usableClaimsOf, readOwnerNotes, classifyReview, orderedArt, picturesNamed } from "../../pipeline/phases.mjs";
import { HostWaiting } from "../../pipeline/host/host.mjs";
import { PHASES, PARALLEL, GATE_AFTER, read, write, VedeeError, fail, attempted, today, projectDir, load, setPhase } from "../context.mjs";
import { dropStaleMetrics } from "../metrics-inputs.mjs";
import { addStoryboardNotes, refusedOpen, returnStoryboardScenes, reviewArtRounds, savedStoryboardNotes, setAsideStoryboardNotes, storyboardHandMended, takeReturns } from "../returns.mjs";
import { approvalOf, outputHash, outputOf, record, resetFrom, staleInputs } from "../lock.mjs";
import { commands } from "../commands.mjs";
import { writeCoreIssues, runPhase, onProject, waitForHost, closePhase } from "../shared.mjs";

Object.assign(commands, {
  /**
   * The editor checks the research against its sources. If too little survives, the researcher is sent back
   * once with what could not be confirmed, and the editor checks again.
   */
  async verifyChecked(id) {
    const { dir } = load(id);
    console.log(`\n▸ ${id}: verify`);
    const once = async () => {
      try {
        const r = await PHASE_FN.verify({ workspace: WORKSPACE, dir, channel: load(id).channel });
        console.log(`  editor on the research: ${r.summary}`);
        return r;
      } catch (e) {
        if (e instanceof HostWaiting) throw e;
        setPhase(dir, "verify", "failed", e.message);
        fail(e instanceof LlmError ? e.message : `verify failed: ${e.message}`);
      }
    };
    let r = await once();
    if (r.problems.length) {
      const refused = readVerification(dir).claims.filter((c) => c.verdict === "unsupported" || c.verdict === "unverified").map((c) => `${c.id}: ${c.note}`);
      console.log(`  ${r.problems[0]}; returning ${refused.length} claim(s) to the researcher`);
      if (!(await runPhase(id, "research", { editorNotes: refused }))) return false;
      r = await once();
    }
    if (r.problems.length) {
      setPhase(dir, "verify", "failed", r.problems[0], r.usage);
      console.error(`verify: ${r.problems.join("; ")}. The topic does not have enough confirmed facts for a script yet.`);
      return false;
    }
    record(id, "verify");
    setPhase(dir, "verify", "done", undefined, r.usage);
    return true;
  },

  /** The writer drafts; the editor reads the draft against the confirmed claims and returns beats (at most twice). */
  async scriptReviewed(id) {
    if (!(await runPhase(id, "script", {}, { holdGate: true }))) return false;
    for (let round = 1; round <= 2; round++) {
      const { dir, channel } = load(id);
      const review = await reviewScript({ workspace: WORKSPACE, dir, channel });
      const returned = review.beats.filter((b) => !b.ok && b.severity === "blocker");
      console.log(`  editor on the script (round ${round}): ${review.summary}`);
      if (!returned.length) break;
      for (const b of returned) console.log(`    ↩ ${b.id}: ${b.note}`);
      if (!(await runPhase(id, "script", { notes: returned.map((b) => `${b.id}: ${b.note}`) }, { holdGate: true }))) return false;
    }
    return closePhase(id, "script");
  },

  /** Draw the illustrations, then let the director look at them and return what is not right (at most twice). */
  async artReviewed(id, notes = {}) {
    if (!(await runPhase(id, "art", { notes }))) return false;
    const { dir, channel } = load(id);
    return reviewArtRounds({
      dir,
      review: () => reviewArt({ workspace: WORKSPACE, dir, channel, sheet: commands.sheet(id) }),
      redraw: (notes) => runPhase(id, "art", { notes }),
      log: (line) => console.log(line),
    });
  },

  /**
   * The director watches the finished video, frame by scene. Blockers go back to whoever has to fix them, the
   * video is rendered again and watched once more. Nothing here waits for a person: the gate comes after.
   */
  async review(id) {
    const { dir, project, channel } = load(id);
    console.log(`\n▸ ${id}: review`);
    const rounds = [];
    const watch = async () => {
      // The director reads work/metrics.json (quiet stretches, events, scene types): measure this video first, so
      // the numbers are never those of an earlier cut. A failure to measure is reported, not a reason to skip the
      // review, but then no older file is left for the director to read.
      try {
        commands.metrics(id);
      } catch (e) {
        if (!(e instanceof VedeeError)) throw e;
        dropStaleMetrics(dir);
        console.log(`  metrics: not measured (${e.message}); the director sees the video without them`);
      }
      dropStaleMetrics(dir);
      // `motions` (P0b) reaches the director once reviewVideo shows them and says how to read them (lane P).
      const { sheets, scenes, transitions, strips, motions } = commands.frames(id);
      const r = await reviewVideo({ workspace: WORKSPACE, dir, channel, sheets, scenes, transitions, strips, motions });
      rounds.push({ summary: r.summary, scenes: r.scenes, cover: r.cover });
      const flagged = r.scenes.filter((x) => !x.ok && x.severity !== "none");
      console.log(`  director on the video (viewing ${rounds.length}): ${r.summary}`);
      for (const x of flagged) console.log(`    ${x.severity === "blocker" ? "✗" : "·"} ${x.id} [${x.fix}]: ${x.note}`);
      const { returned, open } = classifyReview(r.scenes);
      return { blockers: returned, open, scenes };
    };
    try {
      let { blockers, open: openBlockers, scenes } = await watch();
      // Only a project the pipeline staged itself can be re-staged; a hand-made storyboard is never overwritten.
      const canFix = readDirection(dir) && project.phases.storyboard.status === "done" && fs.existsSync(path.join(dir, "6-art-brief.json"));
      if (blockers.length && canFix) {
        const names = orderedArt(dir).map((a) => a.name);
        const stageNotes = blockers.filter((b) => b.fix === "storyboard").map((b) => `${b.id}: ${b.note}`);
        const artNotes = {};
        const artSeverity = {};
        for (const b of blockers.filter((x) => x.fix === "art")) {
          const inScene = scenes.find((x) => x.id === b.id)?.illustrations ?? [];
          for (const n of picturesNamed(b, names, inScene)) {
            artNotes[n] = b.note;
            artSeverity[n] = b.severity;
          }
        }
        // Q7: an illustration already returned twice (here or at the art review) is not sent back a third time.
        const { allowed } = takeReturns(dir, artNotes, artSeverity);
        for (const n of Object.keys(artNotes)) if (!(n in allowed)) delete artNotes[n];
        console.log(`  returning ${stageNotes.length} scene(s) to the scene designer and ${Object.keys(artNotes).length} illustration(s) to the illustrators`);
        // The notes are kept until the storyboard has applied them, so a run after a failure applies them again.
        if (stageNotes.length && !(await returnStoryboardScenes(dir, stageNotes, (notes) => runPhase(id, "storyboard", { notes })))) fail("the scene designer could not apply the director's notes");
        if (Object.keys(artNotes).length && !(await commands.artReviewed(id, artNotes))) fail("the illustrators could not apply the director's notes");
        commands.render(id);
        ({ open: openBlockers } = await watch());
      }
      const last = rounds[rounds.length - 1];
      write(path.join(dir, "review.json"), { rounds, open: [...last.scenes.filter((x) => !x.ok && x.severity !== "none"), ...refusedOpen(dir)], cover: last.cover });
      // Q4: what no maker can fix goes back to Vedee, with the frame it was seen in (vedee issues).
      writeCoreIssues(id);
      record(id, "review");
      commands.cover(id);
      // What was not sent back a third time still blocks the gate (D14).
      const stuck = refusedOpen(dir).filter((x) => x.severity === "blocker");
      const open = openBlockers.length + stuck.length;
      const inCode = classifyReview(openBlockers).inCode.length;
      const note = open ? `${open} blocker(s) still open` : undefined;
      // The owner reads this at the video gate, so it is in the channel's language.
      console.log(
        open
          ? `  Đạo diễn CHƯA chấp nhận video: còn ${open} lỗi chặn${inCode ? `, trong đó ${inCode} lỗi nằm trong code dựng hình, không ai trong vòng sửa được` : ""} (vedee show ${id} review)`
          : "  Đạo diễn chấp nhận video",
      );
      // D14: the director's rounds are used up and blockers remain, so the video does not go to the owner's gate.
      if (open) {
        setPhase(dir, "review", "failed", note);
        process.exitCode = 1;
        console.error(
          `${id}: the director did not accept the video after the rounds of fixes; it stops here instead of reaching the video gate (vedee show ${id} review).\n` +
            `  fix what is listed, then: vedee redo ${id} review && vedee run ${id}\n  or approve anyway, with a reason: vedee approve ${id} video --force --reason "<why>"`,
        );
        return false;
      }
      if (channel.gates.video === "manual") {
        setPhase(dir, "review", "awaiting_approval", note);
        console.log(`${id}: watch projects/${id}/out/${id}.mp4 (the director's notes: vedee show ${id} review), then: vedee approve ${id} video`);
        return false;
      }
      setPhase(dir, "review", "done");
      return true;
    } catch (e) {
      if (e instanceof HostWaiting) throw e;
      setPhase(dir, "review", "failed", e.message);
      fail(e instanceof LlmError ? e.message : `review failed: ${e.message}`);
    }
  },

  /** Phase 1. `--ask` puts the model's open questions to you in the terminal. */
  async brief(id, ...flags) {
    const ok = await runPhase(id, "brief");
    if (!ok || !flags.includes("--ask")) return ok;
    const { dir } = load(id);
    const questions = read(artifactPath(dir, "brief")).questions;
    if (questions.length === 0) return ok;
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const answers = [];
    console.log("\nPress Enter to accept the assumption in brackets.");
    for (const q of questions) {
      const a = (await rl.question(`\n${q.question}\n  [${q.assumed}]\n> `)).trim();
      answers.push({ id: q.id, question: q.question, answer: a || q.assumed });
    }
    rl.close();
    return runPhase(id, "brief", { answers });
  },

  angle: (id) => runPhase(id, "angle"),
  /**
   * `vedee research <project> [--note "<topic>"]...`: each --note is something the owner, returning the script at
   * the script gate, wants the video to answer. Notes are kept in owner-notes.json and read on every research
   * round; the phases after research are reset, so `vedee run` checks sources and rewrites the script.
   */
  research: async (id, ...args) => {
    const notes = args.flatMap((a, i) => (args[i - 1] === "--note" ? [a] : []));
    if (notes.length) {
      const { dir } = load(id);
      write(path.join(dir, "owner-notes.json"), { research: [...readOwnerNotes(dir), ...notes] });
      resetFrom(id, "research");
    }
    return runPhase(id, "research");
  },
  verify: (id) => commands.verifyChecked(id),
  script: (id) => commands.scriptReviewed(id),
  /** The editor's reading of the script as it stands, without rewriting anything. */
  async editor(id) {
    const { dir, channel } = load(id);
    const review = await reviewScript({ workspace: WORKSPACE, dir, channel });
    console.log(review.summary);
    for (const b of review.beats.filter((x) => !x.ok)) console.log(`  ${b.severity === "blocker" ? "✗" : "·"} ${b.id}: ${b.note}`);
    console.log(`\n${usableClaimsOf(dir).length} claims are usable after the editor's source check.`);
  },

  direction: (id) => runPhase(id, "direction"),
  /**
   * `vedee storyboard <project> [--note "<note>"]...`: each --note is the owner's note for the storyboard ("c01-s1: dùng
   * tableau"), saved with the director's in work/storyboard-notes.json. The phase applies the saved notes however it is
   * run (#173, N4): on a storyboard that exists they return the scenes they name, on a first draft they are part of the
   * ask. Before the direction is done the notes are only saved, for the run that reaches the storyboard.
   */
  storyboard: async (id, ...args) => {
    const given = args.flatMap((a, i) => (args[i - 1] === "--note" ? [a] : []));
    const { dir, project } = load(id);
    if (given.length) {
      const all = addStoryboardNotes(dir, given);
      console.log(`${id}: ${all.length} note(s) for the storyboard saved in work/storyboard-notes.json`);
      if (!["done", "skipped"].includes(project.phases.direction?.status)) {
        console.log(`  they are applied when the storyboard runs: vedee run ${id}`);
        return true;
      }
    }
    if (savedStoryboardNotes(dir).length && storyboardHandMended(dir)) {
      setAsideStoryboardNotes(dir);
      console.log(`${id}: 6-storyboard.json was mended by hand after the saved notes were written; they are set aside in work/storyboard-notes-stale.json`);
    }
    const notes = savedStoryboardNotes(dir);
    return runPhase(id, "storyboard", notes.length ? { notes } : {});
  },
  /** The art phase on its own. The sheet of illustrations is rebuilt from the art/ folder as it now is, so it never lags behind a picture drawn again (it was only built in the director's review rounds). */
  async art(id) {
    if (!(await runPhase(id, "art"))) return false;
    commands.sheet(id, { soft: true });
    return true;
  },

  /** Bring one phase up to date. Returns true when the pipeline may go on past it. */
  async step(id, phase) {
    const { dir, project } = load(id);
    const gate = GATE_AFTER[phase];
    let status = project.phases[phase].status;
    if (status === "skipped") return true;

    if (status === "done") {
      let changed = staleInputs(id, phase);
      // A change of channel settings or of the scene catalog does not, by itself, throw away work that
      // costs a Claude run. It is reported; `vedee redo` applies it. A changed upstream file always counts.
      const soft = changed.filter((k) => k.startsWith("channel.") || k === "scene catalog");
      if (PHASE_FN[phase] && soft.length) {
        if (soft.length === changed.length) console.log(`${id}: note: ${phase} predates a change in ${soft.join(", ")} (apply with: vedee redo ${id} ${phase})`);
        changed = changed.filter((k) => !soft.includes(k));
      }
      if (phase === "review" && changed.length === 1 && changed[0] === "video" && !fs.existsSync(path.join(dir, "out", `${id}.mp4`))) {
        // The video is not kept in git. Its absence is not a change: nothing to redo, and nothing to approve again.
        console.log(`${id}: the approved video is not on this machine (out/${id}.mp4); its review is kept as it was`);
        return true;
      }
      const approval = gate ? approvalOf(id, gate) : null;
      if (phase === "voice" && changed.length && changed.join() === "channel.voice" && approvalOf(id, "video")) {
        // A word respelled in the channel's dictionary for a newer video never re-records a video the owner approved.
        console.log(`${id}: note: the voice predates a change in channel.voice; the approved video keeps its recording (read it again with: vedee redo ${id} voice)`);
        return true;
      }
      // The voice may be read again without asking: chapters that did not change are kept, and a recording that comes
      // out different goes back to the owner's gate (commands.voice).
      if (changed.length && approval && phase !== "voice") {
        // Never silently replace something a person approved.
        console.log(`${id}: "${gate}" was approved, but what it was built from has changed since (${changed.join(", ")}).`);
        // A video the director has not watched cannot simply be kept (D6): it has to be watched again.
        if (gate === "video") console.log(`  have the director watch it again:  vedee redo ${id} review && vedee run ${id}`);
        else console.log(`  regenerate it:  vedee redo ${id} ${phase} && vedee run ${id}\n  or keep it:     vedee approve ${id} ${gate}${gate === "angle" ? ` --pick ${approval.pick}` : ""}`);
        return false;
      }
      if (phase === "direction" && changed.join() === "4-script.json" && fs.existsSync(path.join(dir, "5-direction.json"))) {
        // The script moved and nothing else did. Redoing would write 5-direction.json again, hand mends included, so a
        // person chooses: keep it (checked against the new words) or write it again.
        console.log(`${id}: direction predates a change in 4-script.json; 5-direction.json is left as it is. Choose:\n  keep it:        vedee resolve ${id} direction\n  write it again: vedee redo ${id} direction`);
        return false;
      }
      if (changed.length) {
        console.log(`${id}: ${phase} is out of date (${changed.join(", ")} changed): redoing it`);
        setPhase(dir, phase, "pending");
        status = "pending";
      } else if (approval && approval.output !== outputHash(id, phase)) {
        // The approved file was edited afterwards: the approval no longer covers it.
        setPhase(dir, phase, "awaiting_approval", "edited after approval");
        console.log(`${id}: ${outputOf(dir, id, phase)} was edited after you approved it. Approve it again: vedee approve ${id} ${gate}`);
        return false;
      } else return true;
    }
    if (status === "awaiting_approval") {
      console.log(`${id}: waiting for your approval of "${gate}" (vedee approve ${id} ${gate})`);
      return false;
    }
    attempted.add(`${id}/${phase}`);
    if (phase === "verify") return commands.verifyChecked(id);
    if (phase === "script") return commands.scriptReviewed(id);
    if (phase === "art") return commands.artReviewed(id);
    if (phase === "storyboard") {
      // A storyboard that failed to apply the director's notes is tried again with those notes (only the scenes they
      // return are redone), never rewritten from scratch behind the person's back.
      const saved = savedStoryboardNotes(dir);
      if (saved.length && fs.existsSync(path.join(dir, "6-storyboard.json")) && storyboardHandMended(dir)) {
        // The person mended 6-storyboard.json after the notes were saved: those notes are about a storyboard that is gone,
        // and applying them would rewrite the mended scenes. The mend is held to the checks, and kept when they pass.
        const problems = commands.storyboardProblems(id);
        if (problems.length) {
          console.log(`${id}: 6-storyboard.json was mended by hand after the director's notes were saved, and it still has ${problems.length} problem(s); the notes are not applied:`);
          for (const p of problems) console.log(`  - ${p}`);
          console.log(`  mend them, then: vedee resolve ${id} storyboard\n  or write the storyboard again from scratch: vedee redo ${id} storyboard`);
          return false;
        }
        setAsideStoryboardNotes(dir);
        setPhase(dir, "storyboard", "done");
        record(id, "storyboard");
        console.log(`${id}: 6-storyboard.json was mended by hand after the director's notes were saved: kept as it is, the notes are not applied (kept in work/storyboard-notes-stale.json)`);
        return true;
      }
      if (saved.length && fs.existsSync(path.join(dir, "6-storyboard.json"))) {
        console.log(`${id}: storyboard: applying the ${saved.length} note(s) of the director that were saved; scenes they do not return stay as they are`);
        const ok = await runPhase(id, "storyboard", { notes: saved });
        if (!ok && load(id).project.phases.storyboard.status === "failed")
          console.log(
            `${id}: the storyboard that was reviewed is kept; the director's notes stay in work/storyboard-notes.json and the attempt is in work/storyboard-rejected.json.\n  Mend the scenes the notes return by hand, then confirm it: vedee resolve ${id} storyboard\n  or write the storyboard again from scratch: vedee redo ${id} storyboard`,
          );
        return ok;
      }
      // Notes saved before there is a storyboard (the owner's, vedee storyboard --note) go into its first draft.
      if (saved.length) return runPhase(id, "storyboard", { notes: saved });
    }
    if (PHASE_FN[phase]) return runPhase(id, phase);
    if (phase === "voice") return commands.voice(id);
    if (phase === "render") {
      commands.render(id);
      return true;
    }
    if (phase === "review") return commands.review(id);
    return true;
  },

  /**
   * Advance a project as far as it can go. Stopping at a gate is a normal end; a phase that failed is not, and
   * the command exits with an error, so a scheduler (`plan tick`) cannot mistake a broken run for a waiting one.
   */
  async run(id) {
    const ok = await commands.advance(id);
    // Only what this run tried and saw fail. A phase that failed in an earlier run, beyond the gate this run
    // stopped at, is not news: `vedee status` shows it, and it is retried once the run gets that far.
    const failed = Object.entries(load(id).project.phases).filter(([name, p]) => p.status === "failed" && attempted.has(`${id}/${name}`));
    if (failed.length) {
      process.exitCode = 1;
      console.error(`${id}: failed at ${failed.map(([name, p]) => `${name}${p.note ? ` (${p.note})` : ""}`).join(", ")}`);
    }
    return ok;
  },

  async advance(id) {
    // A phase that throws is recorded as failed and stops only its own line of work.
    const step = async (phase) => {
      try {
        return await commands.step(id, phase);
      } catch (e) {
        // A lead's review (outside runPhase) asked the host: its phase waits like one that asked itself.
        if (e instanceof HostWaiting) return waitForHost(id, phase, e);
        const dir = projectDir(id);
        if (load(id).project.phases[phase].status !== "failed") setPhase(dir, phase, "failed", e.message);
        attempted.add(`${id}/${phase}`);
        console.error(`vedee: ${id}: ${phase}: ${e.message}`);
        if (!(e instanceof VedeeError) && !(e instanceof LlmError)) console.error(e.stack);
        return false;
      }
    };
    const grouped = new Set(PARALLEL.flat());
    for (const phase of PHASES) {
      if (grouped.has(phase)) {
        if (phase !== PARALLEL[0][0]) continue; // the group runs once, when its first phase comes up
        // Each line of work goes through its own phases in order; the lines run side by side.
        const lines = await Promise.all(
          PARALLEL.map(async (line) => {
            for (const p of line) if (!(await step(p))) return false;
            return true;
          }),
        );
        if (lines.includes(false)) return false;
        continue;
      }
      if (!(await step(phase))) return false;
    }
    console.log(`${id}: finished`);
    return true;
  },

  /** `vedee plan tick`: create projects that are due, then advance every unfinished project. For a scheduler. */
  async plan(sub) {
    if (sub !== "tick") fail("usage: vedee plan tick");
    const calPath = path.join(WORKSPACE, "plan", "calendar.json");
    const cal = read(calPath);
    // One project's failure is reported and the tick goes on with the others.
    const each = async (what, fn) => {
      try {
        await fn();
      } catch (e) {
        if (!(e instanceof VedeeError)) throw e;
        console.error(`vedee: ${what}: ${e.message}`);
        process.exitCode = 1;
      }
    };
    for (const e of cal.entries) {
      if (e.project || e.date > today()) continue;
      await each(`new "${e.keyword}"`, () => {
        e.project = commands.new(e.keyword, ...(e.channel ? ["--channel", e.channel] : []));
        write(calPath, cal);
      });
    }
    for (const e of cal.entries) if (e.project) await each(e.project, () => onProject(e.project, "vedee plan tick", () => commands.run(e.project), { runsPhases: true }));
  },
});
