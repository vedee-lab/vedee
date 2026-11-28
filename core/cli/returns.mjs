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
 * counted; each refused one is recorded as an open note and not returned.
 * @returns {{ allowed: Record<string, string>, refused: Record<string, string> }}
 */
export function takeReturns(dir, notes) {
  const countsFile = path.join(dir, "work", "art-returns.json");
  const openFile = path.join(dir, "work", "art-open.json");
  const counts = readJson(countsFile, {});
  const open = readJson(openFile, []);
  const allowed = {};
  const refused = {};
  for (const [name, note] of Object.entries(notes)) {
    if ((counts[name] ?? 0) >= MAX_RETURNS) {
      refused[name] = note;
      if (!open.some((o) => o.id === `art/${name}` && o.note === note)) open.push({ id: `art/${name}`, ok: false, severity: "minor", fix: "art", note: `${note} (returned ${MAX_RETURNS} times already; not returned again)` });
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
