// A channel's settings: Vedee's base (core/channel-defaults.json) with the channel's own channel.json painted over
// it. A channel writes only what it changes; a default Vedee adds or improves later reaches every channel that did
// not set it. Objects merge key by key; arrays and plain values replace. core/pipeline/channel_settings.py does
// the same for the Python steps.
import fs from "node:fs";
import { channelPath, corePath } from "./paths.mjs";

const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** `over` painted over `base`: keys keep the base's order, then the ones only `over` has. */
export function mergeSettings(base, over) {
  if (!isObject(base) || !isObject(over)) return over === undefined ? base : over;
  const out = {};
  for (const k of Object.keys(base)) out[k] = k in over ? mergeSettings(base[k], over[k]) : base[k];
  for (const k of Object.keys(over)) if (!(k in base)) out[k] = over[k];
  return out;
}

/** What a channel sets that differs from the base: the smallest channel.json giving the same settings. */
export function settingsDiff(base, full) {
  if (!isObject(base) || !isObject(full)) return JSON.stringify(base) === JSON.stringify(full) ? undefined : full;
  const out = {};
  for (const k of Object.keys(full)) {
    const d = k in base ? settingsDiff(base[k], full[k]) : full[k];
    if (d !== undefined) out[k] = d;
  }
  return Object.keys(out).length ? out : undefined;
}

export const channelDefaults = () => read(corePath("channel-defaults.json"));

/**
 * The settings a channel works with: its channel.json over Vedee's base, top-level keys in the schema's order so
 * that the same settings always fingerprint the same (project.lock.json), however the file is written.
 */
export function resolveChannel(own) {
  const merged = mergeSettings(channelDefaults(), own);
  const order = Object.keys(read(corePath("schemas", "channel.schema.json")).properties);
  const rank = (k) => (order.includes(k) ? order.indexOf(k) : order.length);
  return Object.fromEntries(Object.keys(merged).sort((a, b) => rank(a) - rank(b)).map((k) => [k, merged[k]]));
}

/** Reads and resolves channels/<id>/channel.json in a workspace. */
export const readChannel = (workspace, channelId) => resolveChannel(read(channelPath(workspace, channelId, "channel.json")));
