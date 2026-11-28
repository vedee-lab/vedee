/**
 * Note: When using the Node.JS APIs, the config file
 * doesn't apply. Instead, pass options directly to the APIs.
 *
 * All configuration options: https://remotion.dev/docs/config
 */

import path from "node:path";
import { Config } from "@remotion/cli/config";

Config.setRspack(true);
Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
Config.setDefaultPremountInSeconds(2);
// A fixed number of frames rendered at once, so the same project gives the same video file on every machine:
// with Remotion's default (half the machine's CPU threads) the encoded frames differ from machine to machine.
// 4 needs a machine with at least 4 CPU threads.
Config.setConcurrency(4);
// Colour space written into the video: kept at what Vedee has always used, so a project renders the same colours
// after an upgrade. Remotion 5.0 changes its default to "bt709"; switching to it is a deliberate change (it alters
// every re-rendered video), not something an upgrade should do on its own.
Config.setColorSpace("default");
// The same frames must come out as the same mp4 bytes on every machine, whatever its CPU count or VEDEE_CONCURRENCY
// (28/11/2026: one commit rendered on two machines gave two files, so `vedee approve` could only take the reviewer's).
// Two things made them differ, and both are pinned here:
// 1. Remotion pipes the tabs' frames to ffmpeg through shared memory as raw captures, and what a tab captured there
//    depended on how many tabs ran (PSNR about 48 dB between two renders, every frame). Without shared-memory
//    capture the tabs hand over the same frames whatever their number.
// 2. x264 picks its thread count from the machine's CPU threads and its output depends on it. Remotion's own
//    `-threads:v 1` stands before `-i`, so it limits the input decoder only. One encoder thread is the same everywhere.
// Costs a render about 50% more time (a 7 s test video: 21 s to 33 s on 4 threads).
Config.setDisableSharedMemoryCapture(true);
Config.overrideFfmpegCommand(({ args }) => {
  const at = args.indexOf("libx264");
  return at < 0 ? args : [...args.slice(0, at + 1), "-threads", "1", ...args.slice(at + 1)];
});

// Channels and projects import the renderer's public API as "@vedee/core".
Config.overrideBundlerConfig((config) => ({
  ...config,
  resolve: {
    ...config.resolve,
    alias: {
      ...(config.resolve?.alias as Record<string, string> | undefined),
      "@vedee/core": path.join(process.cwd(), "core/renderer/kit.ts"),
    },
  },
}));
