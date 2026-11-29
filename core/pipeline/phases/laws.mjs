// The laws of a channel and the checks each phase is told about (what lists base and channel laws). (split from phases.mjs; behaviour unchanged.)
import fs from "node:fs";
import { channelPath, corePath } from "../paths.mjs";
import { read } from "./shared.mjs";

/**
 * A channel's laws: rules written down after something went seriously wrong, so it cannot happen twice.
 * Every agent a law applies to is told it, with the reason. Where a law has a machine check, the check
 * enforces it; the wording is for the agent, the check is the guarantee.
 */
/**
 * Two layers of laws. Base laws (core/laws.json) come with Vedee and hold for every channel: sovereignty (L-001,
 * L-001) and the rules any video must keep to be readable and true. A channel's own laws
 * (channels/<id>/laws.json) add to them; a channel can neither drop nor reword a base law, and a law id is never
 * used twice. Listed base laws first, in the file's order (tier 1 to 3), then the channel's own in id order.
 */
export const loadBaseLaws = () => read(corePath("laws.json")).laws;
export const loadChannelLaws = (workspace, channelId) => {
  const file = channelPath(workspace, channelId, "laws.json");
  return fs.existsSync(file) ? read(file).laws : [];
};

/** The names in a law's `check` field ("a, b" lists two); none for a law only told to the agents. */
export const checkNames = (law) => (Array.isArray(law.check) ? law.check : law.check ? law.check.split(",").map((n) => n.trim()).filter(Boolean) : []);
/** A law's checks as one line for a work order or a listing ("a, b"); null when nothing verifies it. */
export const checkText = (law) => checkNames(law).join(", ") || null;
/**
 * Law ids: base laws stay below L-100 (L-001 to L-009 since the laws v2 of 29/11/2026; `merged` lists the old ids each
 * one took over); a channel's own laws are numbered from L-101. A workspace upgrades Vedee on its own schedule, so the
 * two ranges keep a new base law from clashing with a law the channel already has. A channel that still has its
 * own L-005 to L-008 (the old template's brand rules, now L-003 and L-007) is refused until it drops them.
 */
export const BASE_LAW_LIMIT = 100;
export const nextChannelLawId = (workspace, channelId) => {
  const n = Math.max(BASE_LAW_LIMIT, ...loadLaws(workspace, channelId).map((l) => Number(l.id.slice(2)))) + 1;
  return `L-${String(n).padStart(3, "0")}`;
};
export const loadLaws = (workspace, channelId) => {
  const base = loadBaseLaws();
  const own = loadChannelLaws(workspace, channelId);
  const taken = new Set(base.map((l) => l.id));
  const clash = own.filter((l) => taken.has(l.id)).map((l) => l.id);
  if (clash.length) throw new Error(`channels/${channelId}/laws.json uses the id of a base law (${clash.join(", ")}): base laws cannot be replaced; give the channel's law a new id`);
  // Base laws in the file's order (tier 1 to 3, by severity within a tier), then the channel's own by id.
  return [...base, ...own.sort((a, b) => a.id.localeCompare(b.id))];
};

/**
 * The laws an agent of `phase` is told: the rule and its reason, in the file's order (tier 1 to 3). The thresholds
 * (`tolerance`) are for the machine; the agent is told the rule and learns the numbers from the check's message. A
 * tier 3 law is style guidance, told under a heading of its own; its machine checks still block.
 */
export const lawsFor = (workspace, channel, phase) => {
  const laws = loadLaws(workspace, channel.id).filter((l) => l.applies.includes(phase));
  if (!laws.length) return "";
  const line = (l) => `- [${l.id}] ${l.rule} (${l.why})`;
  const hard = laws.filter((l) => (l.tier ?? 2) < 3);
  const style = laws.filter((l) => l.tier === 3);
  return [
    hard.length ? `\nLaws of this channel. Each exists because breaking it once caused real harm; none may be broken, whatever else the brief suggests:\n${hard.map(line).join("\n")}\n` : "",
    style.length ? `\nStyle guidance. Aim for it; the director notes what drifts. A machine check that exists for one of these still blocks:\n${style.map(line).join("\n")}\n` : "",
  ].join("");
};

// An illustrator being asked to draw the country's map or outline (law L-001, check "no-illustrated-maps"). An object that is merely
// *used on* a map ("an icon for the map") is not that, so that phrase is set aside before looking.
export const asksForMap = (text) =>
  /(vẽ|hình|dáng|đường viền|outline|silhouette|shape)[^.]{0,30}(bản đồ|lãnh thổ|đất nước|nước việt|việt nam|vietnam)|hình chữ s|bản đồ (việt nam|miền|cả nước|đông dương)|\bmap of\b/i.test(
    text.replace(/trên bản đồ|on (a|the) map/gi, ""),
  );
