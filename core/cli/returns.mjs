// Q7: an illustration is returned to the illustrators at most twice in a whole video, counting the director's review
// of the illustrations and the review of the video. Counts are kept in work/art-returns.json: { <name>: count }.
// A third return is not made: the note goes to `open` (work/art-open.json, merged into review.json by the video review).
import fs from "node:fs";
import crypto from "node:crypto";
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
 * The pictures the director has accepted, each with the hash of the file as it was accepted (work/art-accepted.json).
 * A picture the director once accepted and that has not been drawn again is not returned on a later look unless the
 * director calls it a blocker: the same picture, looked at again, is not a new defect (P1, 28/11: two accepted
 * pictures were returned after a change to another scene, one in a direction opposite to the last, and used up their returns).
 */
const ACCEPTED = "art-accepted.json";
/** The hash of a picture's file (vector or raster), or null when it has none. */
const pictureHash = (dir, name) => {
  for (const ext of [".svg", ".png", ".jpg", ".jpeg", ".webp"]) {
    const file = path.join(dir, "art", `${name}${ext}`);
    if (fs.existsSync(file)) return crypto.createHash("sha1").update(fs.readFileSync(file)).digest("hex");
  }
  return null;
};

/**
 * The director's review of the illustrations: look, return what is not right, up to `rounds` times. `review()` is the
 * director's look ({ summary, items: [{ name, ok, severity, note }] }); `redraw(notes)` sends notes back to the illustrators.
 * @returns {Promise<boolean>} false when the illustrators failed
 */
export async function reviewArtRounds({ dir, review, redraw, rounds = MAX_RETURNS, log = () => {} }) {
  for (let round = 1; round <= rounds; round++) {
    const r = await review();
    const accepted = readJson(path.join(dir, "work", ACCEPTED), {});
    for (const i of r.items.filter((x) => x.ok)) {
      const hash = pictureHash(dir, i.name);
      if (hash) accepted[i.name] = hash;
    }
    // Not returned: a picture accepted before, still the same file, that the director now calls a minor flaw. A "none" with a note contradicts itself, and a verdict with no severity is not known to be minor: both are returned.
    const standing = (i) => accepted[i.name] && accepted[i.name] === pictureHash(dir, i.name) && i.severity === "minor";
    const wanted = r.items.filter((i) => !i.ok && i.note);
    const returned = wanted.filter((i) => !standing(i));
    writeJson(path.join(dir, "work", ACCEPTED), accepted);
    log(`  director on the illustrations (round ${round}): ${r.summary}`);
    for (const i of wanted.filter(standing)) log(`    · ${i.name}: accepted before and not drawn again, so not returned (${i.note})`);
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
const STORYBOARD_FILE = "6-storyboard.json";
const NOTES_SHA = path.join("work", "storyboard-notes.sha");
const fileSha = (file) => (fs.existsSync(file) ? crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex") : null);
/**
 * Saves the notes together with a fingerprint of the storyboard they were written about (work/storyboard-notes.sha), so
 * a later run can tell that a person mended 6-storyboard.json by hand since: the notes are then about a storyboard that
 * no longer exists and must not be applied over the person's work.
 */
export const saveStoryboardNotes = (dir, notes) => {
  writeJson(path.join(dir, STORYBOARD_NOTES), notes);
  const sha = fileSha(path.join(dir, STORYBOARD_FILE));
  if (sha) fs.writeFileSync(path.join(dir, NOTES_SHA), sha);
  else fs.rmSync(path.join(dir, NOTES_SHA), { force: true });
};
/** Whether 6-storyboard.json differs from the one the saved notes were written about. False for notes saved before the fingerprint existed: nothing is known, so they are applied as they always were. */
export const storyboardHandMended = (dir) => {
  const saved = path.join(dir, NOTES_SHA);
  return fs.existsSync(saved) && fs.readFileSync(saved, "utf8").trim() !== fileSha(path.join(dir, STORYBOARD_FILE));
};
/** The notes are about a storyboard that was mended by hand: keep them for reading in work/storyboard-notes-stale.json, and drop the rejected attempt (it was made on the old storyboard). */
export const setAsideStoryboardNotes = (dir) => {
  const work = path.join(dir, "work");
  if (fs.existsSync(path.join(work, "storyboard-notes.json"))) fs.renameSync(path.join(work, "storyboard-notes.json"), path.join(work, "storyboard-notes-stale.json"));
  for (const f of ["storyboard-notes.sha", "storyboard-rejected.json"]) fs.rmSync(path.join(work, f), { force: true });
};
export const savedStoryboardNotes = (dir) => {
  const notes = readJson(path.join(dir, STORYBOARD_NOTES), []);
  return Array.isArray(notes) ? notes.filter((n) => typeof n === "string") : [];
};

/**
 * The owner's own notes for the storyboard (`vedee storyboard <project> --note "<note>"`), added to the same file as the
 * director's (#173, N4): the storyboard phase reads them however it is run, a first draft included. Notes already saved
 * keep the fingerprint of the storyboard they were written about; the first note records it.
 * @returns {string[]} every note now saved
 */
export const addStoryboardNotes = (dir, notes) => {
  // Notes about a storyboard that was mended by hand since are set aside (as `vedee run` would); the new ones are about the mend.
  if (storyboardHandMended(dir)) setAsideStoryboardNotes(dir);
  const had = fs.existsSync(path.join(dir, STORYBOARD_NOTES));
  const all = [...savedStoryboardNotes(dir), ...notes.filter((n) => typeof n === "string" && n.trim()).map((n) => n.trim())];
  if (had) writeJson(path.join(dir, STORYBOARD_NOTES), all);
  else saveStoryboardNotes(dir, all);
  return all;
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
  for (const f of ["storyboard-notes.json", "storyboard-notes.sha", "storyboard-rejected.json"]) fs.rmSync(path.join(dir, "work", f), { force: true });
};
