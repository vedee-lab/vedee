// Fields a schema began to require after some videos were made (core/schemas/since.json), and `vedee check`'s use of it.
import fs from "node:fs";
import path from "node:path";
import { corePath } from "../pipeline/paths.mjs";
import { read, validateFile } from "./context.mjs";

/**
 * The problems of `data` against schema `name`, without a missing field that the schema began to require only on or
 * after the day the project was created (core/schemas/since.json): an older video may lack it, and the renderer and
 * the director use the defaults it was made with. A project created later is held to the field. The creation day
 * decides, not project.core: `vedee lock` and `vedee migrate` raise that, and an old project would look new.
 */
export const schemaProblems = (name, data, created) => {
  const since = read(corePath("schemas", "since.json"))[name] ?? {};
  const day = String(created ?? "").slice(0, 10);
  const forgiven = (m) => {
    const field = m.match(/must have required property '([^']+)'$/)?.[1];
    return Boolean(field && since[field] && day && day <= since[field].day);
  };
  return validateFile(name, data).filter((m) => !forgiven(m));
};

/**
 * The files of the phases before the script, the sound effects and the art brief, held to their schemas. Each problem
 * carries `[check file-schema]`, which CHECK_SINCE (core/pipeline/phases.mjs) turns into a warning for a project
 * created before that check came in (2026-11-29).
 *
 * The days in since.json are estimates: the repository's history starts on 2026-11-27, so the real days the fields
 * began to be required are not all visible. They are taken from the studio's own projects (phở 2026-11-26, cà phê
 * trứng 2026-11-27). `drawOn`, `titleStyle` and `feel` carry 2026-11-26, so a project created on 2026-11-27 that lacks
 * them is reported (the old regex forgave it).
 */
export const fileSchemaProblems = (dir, created) =>
  [["1-brief.json", "brief"], ["2-angles.json", "angles"], ["3-research.json", "research"], ["3-verification.json", "verification"], ["sfx.json", "sfx"], ["6-art-brief.json", "art-brief"]]
    .filter(([file]) => fs.existsSync(path.join(dir, file)))
    .flatMap(([file, schema]) => schemaProblems(schema, read(path.join(dir, file)), created).map((m) => `${file}: ${m} [check file-schema]`));
