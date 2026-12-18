// Your channel: what every video of it shares (font, music, sound effects). Scenes and art of its own can be
// added here; the map of Vietnam is core's (law L-001).
import type { Extension } from "@vedee/core";
import bed from "./audio/music/bed.wav";
import click from "./audio/sfx/click.wav";
import ding from "./audio/sfx/ding.wav";
import latch from "./audio/sfx/latch.wav";
import pop from "./audio/sfx/pop.wav";
import stamp from "./audio/sfx/stamp.wav";
import switchOn from "./audio/sfx/switch.wav";
import tap from "./audio/sfx/tap.wav";
import tick from "./audio/sfx/tick.wav";
import whoosh from "./audio/sfx/whoosh.wav";
import fontUrl from "./fonts/Lexend.ttf";

const channel: Extension = {
  fontUrl,
  audio: { music: bed, sfx: { pop, tick, whoosh, stamp, ding, click, tap, switch: switchOn, latch } },
};

export default channel;
