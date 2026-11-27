// Your channel: what every video of it shares (font, music, sound effects). Scenes and art of its own can be
// added here; the map of Vietnam is core's (laws L-001, L-002).
import type { Extension } from "@vedee/core";
import bed from "./audio/music/bed.wav";
import ding from "./audio/sfx/ding.wav";
import pop from "./audio/sfx/pop.wav";
import stamp from "./audio/sfx/stamp.wav";
import tick from "./audio/sfx/tick.wav";
import whoosh from "./audio/sfx/whoosh.wav";
import fontUrl from "./fonts/Lexend.ttf";

const channel: Extension = {
  fontUrl,
  audio: { music: bed, sfx: { pop, tick, whoosh, stamp, ding } },
};

export default channel;
