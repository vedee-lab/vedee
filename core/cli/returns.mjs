// Q7: an illustration is returned to the illustrators at most twice in a whole video, counting the director's review
// of the illustrations and the review of the video. Counts are kept in work/art-returns.json: { <name>: count }.
// A third return is not made: the note goes to `open` (work/art-open.json, merged into review.json by the video review).
import fs from "node:fs";
import path from "node:path";

export const MAX_RETURNS = 2;

const readJson = (file, fallback) => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
};
const writeJson = (file, value) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
};

/**
 * Split `notes` ({ name: note }) into the returns still allowed and those past the limit. Each allowed return is
 * counted; each refused one is recorded as an open note and not returned. A refused note keeps the severity of the
 * note it came from (`severities`, { name: severity }; the video review passes its blockers, which keep the video gate
 * closed, D14). Without one it is "minor": at the review of the illustrations, what stands after two returns is
 * accepted and never held the video back.
 * @returns {{ allowed: Record<string, string>, refused: Record<string, string> }}
 */
export function takeReturns(dir, notes, severities = {}) {
  const countsFile = path.join(dir, "work", "art-returns.json");
  const openFile = path.join(dir, "work", "art-open.json");
  const counts = readJson(countsFile, {});
  const open = readJson(openFile, []);
  const allowed = {};
  const refused = {};
  for (const [name, note] of Object.entries(notes)) {
    if ((counts[name] ?? 0) >= MAX_RETURNS) {
      refused[name] = note;
      if (!open.some((o) => o.id === `art/${name}` && o.note === note)) open.push({ id: `art/${name}`, ok: false, severity: severities[name] ?? "minor", fix: "art", note: `${note} (returned ${MAX_RETURNS} times already; not returned again)` });
    } else {
      counts[name] = (counts[name] ?? 0) + 1;
      allowed[name] = note;
    }
  }
  writeJson(countsFile, counts);
  if (Object.keys(refused).length) writeJson(openFile, open);
  return { allowed, refused };
}

/** Notes about illustrations that were not returned again, for review.json `open`. */
export const refusedOpen = (dir) => readJson(path.join(dir, "work", "art-open.json"), []);

/**
 * The director's review of the illustrations: look, return what is not right, up to `rounds` times. `review()` is the
 * director's look ({ summary, items: [{ name, ok, severity, note }] }); `redraw(notes)` sends notes back to the illustrators.
 * @returns {Promise<boolean>} false when the illustrators failed
 */
export async function reviewArtRounds({ dir, review, redraw, rounds = MAX_RETURNS, log = () => {} }) {
  for (let round = 1; round <= rounds; round++) {
    const r = await review();
    const returned = r.items.filter((i) => !i.ok && i.note);
    log(`  director on the illustrations (round ${round}): ${r.summary}`);
    if (!returned.length) return true;
    for (const i of returned) log(`    ↩ ${i.name}: ${i.note}`);
    // Q7: an illustration goes back at most twice in the whole video; a further note waits in `open`.
    const { allowed } = takeReturns(dir, Object.fromEntries(returned.map((i) => [i.name, i.note])), Object.fromEntries(returned.filter((i) => i.severity).map((i) => [i.name, i.severity])));
    if (!Object.keys(allowed).length) return true;
    if (!(await redraw(allowed))) return false;
  }
  // Two returns are the limit. What stands is accepted; the open notes stay in work/review-art.json.
  return true;
}

/**
 * The director's notes on the scenes of the storyboard, kept in work/storyboard-notes.json from the moment the review
 * returns them until the storyboard phase has applied them, so that a run that follows a failure applies the same notes
 * to the same scenes (and not a fresh storyboard) instead of starting again from scratch.
 */
const STORYBOARD_NOTES = path.join("work", "storyboard-notes.json");
export const saveStoryboardNotes = (dir, notes) => writeJson(path.join(dir, STORYBOARD_NOTES), notes);
export const savedStoryboardNotes = (dir) => {
  const notes = readJson(path.join(dir, STORYBOARD_NOTES), []);
  return Array.isArray(notes) ? notes.filter((n) => typeof n === "string") : [];
};

/**
 * Returns the scenes of the storyboard to the scene designer: the director's notes are saved first, so that if the
 * redo fails (or is interrupted) the next run applies the same notes to the same scenes, then `redo(notes)` runs.
 * @returns {Promise<boolean>} what `redo` returns
 */
export async function returnStoryboardScenes(dir, notes, redo) {
  saveStoryboardNotes(dir, notes);
  return redo(notes);
}

/** What `vedee resolve <project> storyboard` drops once the person has mended the scenes by hand. */
export const dropStoryboardNotes = (dir) => {
  for (const f of ["storyboard-notes.json", "storyboard-rejected.json"]) fs.rmSync(path.join(dir, "work", f), { force: true });
};
