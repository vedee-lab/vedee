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
 * L-002) and the rules any video must keep to be readable and true. A channel's own laws
 * (channels/<id>/laws.json) add to them; a channel can neither drop nor reword a base law, and a law id is never
 * used twice. Listed in id order.
 */
export const loadBaseLaws = () => read(corePath("laws.json")).laws;
export const loadChannelLaws = (workspace, channelId) => {
  const file = channelPath(workspace, channelId, "laws.json");
  return fs.existsSync(file) ? read(file).laws : [];
};

/** The names in a law's `check` field ("a, b" lists two); none for a law only told to the agents. */
export const checkNames = (law) => (law.check ? law.check.split(",").map((n) => n.trim()).filter(Boolean) : []);
/**
 * Law ids: base laws stay below L-100 and never take a number a channel law of the template uses (L-005 to L-008);
 * a channel's new laws are numbered from L-101. A workspace upgrades Vedee on its own schedule, so the two ranges
 * keep a new base law from clashing with a law the channel already has.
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
  return [...base, ...own].sort((a, b) => a.id.localeCompare(b.id));
};

export const lawsFor = (workspace, channel, phase) => {
  const laws = loadLaws(workspace, channel.id).filter((l) => l.applies.includes(phase));
  if (!laws.length) return "";
  return `\nLaws of this channel. Each exists because breaking it once caused real harm; none may be broken, whatever else the brief suggests:\n${laws.map((l) => `- [${l.id}] ${l.rule} (${l.why})`).join("\n")}\n`;
};

// An illustrator being asked to draw the country's map or outline (law L-002, check "no-illustrated-maps"). An object that is merely
// *used on* a map ("an icon for the map") is not that, so that phrase is set aside before looking.
export const asksForMap = (text) =>
  /(vẽ|hình|dáng|đường viền|outline|silhouette|shape)[^.]{0,30}(bản đồ|lãnh thổ|đất nước|nước việt|việt nam|vietnam)|hình chữ s|bản đồ (việt nam|miền|cả nước|đông dương)|\bmap of\b/i.test(
    text.replace(/trên bản đồ|on (a|the) map/gi, ""),
  );
