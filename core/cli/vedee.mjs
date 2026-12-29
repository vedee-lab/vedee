#!/usr/bin/env node
/* global console, process */
// Vedee command line. Every command works on one project folder and is safe to re-run.
// The commands are registered by the files in core/cli/commands/ and run through core/cli/commands.mjs.
import { backend } from "../pipeline/llm.mjs";
import { HostWaiting } from "../pipeline/host/host.mjs";
import { CORE_VERSION, RUNS_PHASES, VedeeError } from "./context.mjs";
import { commands } from "./commands.mjs";
import "./commands/workspace.mjs";
import "./commands/gates.mjs";
import "./commands/work-orders.mjs";
import "./commands/build.mjs";
import "./commands/phases.mjs";
import { onProject, UNLOCKED, isProject } from "./shared.mjs";
import { answerCommands } from "./answer.mjs";
import { frameCommands } from "./frames.mjs";

Object.assign(commands, frameCommands, answerCommands);
const [cmd, ...args] = process.argv.slice(2);
if (!cmd || !commands[cmd] || cmd === "entry" || cmd === "advance") {
  let llm = "none";
  try {
    llm = backend();
  } catch {
    // No backend available; shown as "none".
  }
  console.log(`vedee (core ${CORE_VERSION}, Claude backend: ${llm})

  vedee init <folder> [--channel <id>] [--name "<name>"]
                                            create a new workspace with a template channel
  vedee new "<keyword>" [--channel <id>]   create a project folder
  vedee status                              list projects and their phases
  vedee run <project>                       advance until done, a failed check, or an approval gate
  vedee brief|angle|research|verify|script|direction|storyboard|art|sound <project>   run one phase (brief takes --ask)
  vedee editor <project>                    the editor's reading of the current script, without changing it
  vedee show <project> angle|script|direction|voice|art|review   print a result (voice, art: an HTML sheet; review: the director's notes)
  vedee approve <project> angle --pick <id> | voice | video
  vedee research <project> --note "<topic>"  return the script: research these topics too, then vedee run
  vedee storyboard <project> --note "<note>"  the owner's note for the storyboard ("c01-s1: dùng tableau"), saved and applied
  vedee redo <project> <phase>              reset a phase and everything after it
  vedee resolve <project> direction         keep the direction after the script was reworded: check it against the script, mark done
  vedee resolve <project> storyboard        after mending by hand the scenes the director returned: check, drop the saved notes, mark done
  vedee check <project>                     run the pre-render machine checks
  vedee migrate <project>                   move a project made for an older core release to this one, once it passes every check
  vedee voice <project> [--force [<chapter>]]  synthesise voice + word timings, then the owner listens
  vedee voice <project> --say "<written>=<spoken>"  correct how a word is read, for this and every later video
  vedee render <project>                    check, then render the video and write the post text and .srt captions
  vedee render <project> --draft            a quick half-size look (out/<project>.draft.mp4); changes no phase, never the video to approve
  vedee paper <project>                     draw the paper sheet once (render does it when needed)
  vedee cover <project> [scene]             render the cover picture (default: the director's pick)
  vedee studio <project>                    preview in Remotion Studio
  vedee lock <project>                      record the current files as the baseline
  vedee layout <project>                    measure every scene at its checkpoints and check the layout (law L-005)
  vedee metrics <project>                   how much the picture changes: quiet stretches, events, scene types (reports only)
  vedee frames <project>                    the frames the director reviews: one per scene, transitions, step strips
  vedee issues [--write]                    open faults in Vedee's own code, per video, and those that repeat (Q4)
  vedee lint                                ESLint and TypeScript over the workspace's channels and projects
  vedee stamp [--picture|--keep-picture]    record that core/VERSION names the current renderer (after raising it);
                                            --picture: this version changes videos without a renderer change
                                            --keep-picture: the renderer changed but draws the same pixels; picture stays
                                            (your claim: a reviewer must confirm it; test:render green is necessary, not proof)
  vedee tools [test]                        which Claude backend and image tool this machine has; test makes one picture
  vedee doctor [--json] [--probe [<name>]]  what this machine has, what each missing thing stops, the way around it,
                                            and each model provider with its verified capabilities (--probe: verify now)
  vedee next <project> [--json]             the work the project waits for now, as work orders any agent can follow
  vedee submit <project> art/<name> <file> --provider <name> --model <name> [--snapshot <id>] [--prompt-file <file>]
                                            hand in a raster illustration painted by a satellite
  vedee answer <project> <ticket> <file> --provider <name> --model <name>
                                            hand in the host's answer to an ask (provider host; tickets: vedee next)
  vedee law list | add "<rule>" --why "…"   the channel's laws: rules that must never be broken again
  vedee channel show|trim [channel]         the channel's settings over Vedee's base; trim keeps only what differs
  vedee plan tick                           create due projects from plan/calendar.json and advance all`);
  process.exit(cmd ? 1 : 0);
}
try {
  if (!UNLOCKED.has(cmd) && isProject(args[0])) await onProject(args[0], `vedee ${[cmd, ...args].join(" ")}`, () => commands[cmd](...args), { runsPhases: RUNS_PHASES.has(cmd) });
  else await commands[cmd](...args);
} catch (e) {
  // An ask made outside any phase (a command run by hand) went to the host and waits for its answer.
  if (e instanceof HostWaiting) {
    console.log(`waiting for the host to answer ${e.ticket.id} (${e.ticket.call}): vedee answer ${args[0]} ${e.ticket.id} <file> --provider <name> --model <name>, then run this again`);
    process.exit(0);
  }
  if (!(e instanceof VedeeError)) throw e;
  console.error(`vedee: ${e.message}`);
  process.exitCode = 1;
}
