// Fields a schema began to require after some videos were made (core/schemas/since.json), and `vedee check`'s use of it.
import { corePath } from "../pipeline/paths.mjs";
import { read, validateFile } from "./context.mjs";

/** Compares two core versions ("0.2.11"): negative when `a` is older than `b`. */
export const compareCore = (a, b) => {
  const [x, y] = [a, b].map((v) => String(v).split(".").map((n) => Number.parseInt(n, 10) || 0));
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
};

/**
 * The problems of `data` against schema `name`, without a missing field that the schema began to require only after
 * the project's core (core/schemas/since.json): an older video may lack it, and the renderer and the director use
 * the defaults it was made with. A project made for a core since then is held to the field.
 */
export const schemaProblems = (name, data, projectCore) => {
  const since = read(corePath("schemas", "since.json"))[name] ?? {};
  const forgiven = (m) => {
    const field = m.match(/must have required property '([^']+)'$/)?.[1];
    return Boolean(field && since[field] && compareCore(projectCore, since[field]) < 0);
  };
  return validateFile(name, data).filter((m) => !forgiven(m));
};
