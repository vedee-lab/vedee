// Fields a schema began to require after some videos were made (core/schemas/since.json), and `vedee check`'s use of it.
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
