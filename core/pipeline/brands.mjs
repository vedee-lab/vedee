// Brand names the script and the screen never name (law L-003, check "brand-names"). core/brand-names.json holds the list.
import fs from "node:fs";
import { corePath } from "./paths.mjs";

export const BRAND_NAMES = JSON.parse(fs.readFileSync(corePath("brand-names.json"), "utf8")).names;

// Lower case, no accents, words separated by single spaces: "Trung Nguyên" and "trung-nguyen" are the same name.
const fold = (s) => ` ${s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/[^a-z0-9]+/g, " ").trim()} `;
const FOLDED = BRAND_NAMES.map((name) => [name, fold(name)]);

/** The listed brand names `text` mentions, as the list writes them. */
export const brandsIn = (text) => {
  const t = fold(String(text ?? ""));
  return FOLDED.filter(([, f]) => t.includes(f)).map(([name]) => name);
};

/** Check "brand-names" (law L-003): `text` at `where` does not name a listed brand or shop. */
export const checkBrandNames = (where, text) =>
  brandsIn(text).map((name) => `${where} "${text}" names the brand "${name}" [law L-003] [check brand-names]; talk about the dish or the kind of place in general, not a named brand or shop`);
