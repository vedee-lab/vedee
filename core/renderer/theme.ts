import { useEffect, useState } from "react";
import { loadFont } from "@remotion/fonts";
import { continueRender, delayRender } from "remotion";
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
/** The font of the large titles and stamp words: the channel font unless a project brings its own (applyTitleFont). */
export let titleFontFamily = "sans-serif";

// Text is measured to fit its box (fit.ts). A measurement taken before the channel font is in would use a
// fallback font and be cached, so nothing that measures is drawn until the font has loaded.
let fontLoad: Promise<unknown> = Promise.resolve();
let fontLoaded = true;

export const applyTheme = (theme: ChannelConfig["theme"], fontUrl?: string) => {
  Object.assign(C, theme.colors);
  fontFamily = theme.font.family;
  titleFontFamily = fontFamily;
  if (fontUrl) {
    fontLoaded = false;
    fontLoad = loadFont({ family: fontFamily, url: fontUrl, weight: "100 900" }).finally(() => {
      fontLoaded = true;
    });
  }
};

/** Loads a project's title font and uses it for titles and stamp words; the same wait as the channel font, so nothing is measured before it is in. */
export const applyTitleFont = (font?: { family: string; url: string }) => {
  if (!font) return;
  titleFontFamily = font.family;
  fontLoaded = false;
  const own = loadFont({ family: font.family, url: font.url, weight: "100 900" });
  fontLoad = Promise.all([fontLoad, own]).finally(() => {
    fontLoaded = true;
  });
};

/** False until the channel font has loaded; the frame is held back until then. */
export const useFontReady = () => {
  const [ready, setReady] = useState(fontLoaded);
  const [handle] = useState(() => (fontLoaded ? null : delayRender("Waiting for the channel font before measuring text")));
  useEffect(() => {
    if (handle === null) return;
    fontLoad.finally(() => {
      setReady(true);
      continueRender(handle);
    });
  }, [handle]);
  return ready;
};
