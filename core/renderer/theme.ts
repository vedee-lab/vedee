import { loadFont } from "@remotion/fonts";
import type { ChannelConfig } from "./types";

// Theme values come from the channel. They are filled in by applyTheme() before the first
// frame renders, so read them inside components, never at module top level.
export const C = {
  paper: "#EFE5CC",
  paperDark: "#E2D4B3",
  card: "#FBF6E9",
  ink: "#3B2A1D",
  red: "#D6412A",
  green: "#3E7B4C",
  blue: "#3F6FAE",
  tan: "#D9BC83",
};

export let fontFamily = "sans-serif";

export const applyTheme = (theme: ChannelConfig["theme"], fontUrl?: string) => {
  Object.assign(C, theme.colors);
  fontFamily = theme.font.family;
  if (fontUrl) {
    loadFont({ family: fontFamily, url: fontUrl, weight: "100 900" });
  }
};
