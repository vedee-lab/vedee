// Work orders (docs/archive/contracts-plan.md 3.1 to 3.3, brief P6): the one envelope in which Vedee hands a piece of work to
// an agent. `buildOrder` gathers what the work depends on into a work-order v1 (core/schemas/work-order.schema.json);
// `renderOrder` gives back the prompt, which the order carries byte for byte as `instructions`. The order adds data
// beside the prompt and never changes it: the fingerprint, the ticket id and the answer all stay what `ask` makes them
// from the prompt (invariants I2 and I5), so an order that is not sent changes nothing.
import { askFingerprint, askId, expectsOf } from "./host/host.mjs";

/** The kind of output a call asks for, as the router reads it (`needs.output`). */
const outputOf = (schema) => (schema === null ? "text" : schema === "art" ? "svg" : "json");

/**
 * @param {object} o
 * @param {string} o.project  the project id
 * @param {string} o.call  one of the 15 call names
 * @param {object} o.roles  core/roles.json
 * @param {{system: string, user: string, schema?: object|null, search?: number, effort?: string, images?: string[]}} o.request  what is sent to the model
 * @param {string} o.deliverable  what has to be handed in
 * @param {string[]} o.criteria  how it is judged
 * @param {{id: string, rule: string, why: string, check: string|null}[]} o.laws  the laws of this phase
 * @param {{path: string, sha256: string}[]} o.inputs  the files the work rests on
 * @param {number} [o.round]  which round this is (1 for the first)
 * @param {object|null} [o.previous]  the verdict of the round before
 * @param {object} [o.asset]  only for the making of a picture
 * @returns the work order
 */
export const buildOrder = ({ project, call, roles, request, deliverable, criteria, laws, inputs, round = 1, previous = null, asset }) => {
  const def = roles.calls[call];
  if (!def) throw new Error(`no call "${call}" in core/roles.json`);
  const { system, user, schema = null, search = 0, effort = "medium", images = [] } = request;
  const fingerprint = askFingerprint({ system, user, schema, search, effort, images });
  const id = askId(call, fingerprint);
  return {
    version: 1,
    id,
    project,
    phase: def.phase,
    call,
    agent: def.agent,
    lead: roles.agents[def.agent].lead ?? null,
    role: def.role,
    item: def.item,
    round,
    previous,
    deliverable,
    criteria,
    laws,
    inputs,
    needs: { output: outputOf(def.schema), vision: images.length > 0, search, effort },
    reply: { schema: def.schema, expects: expectsOf({ schema, search }) },
    ...(asset ? { asset } : {}),
    instructions: { system, user },
    fingerprint,
    handIn: { via: "ask", ticket: id },
  };
};

/** The prompt of an order: what the model is sent, byte for byte what `buildOrder` was given. */
export const renderOrder = (order) => ({ system: order.instructions.system, user: order.instructions.user });
