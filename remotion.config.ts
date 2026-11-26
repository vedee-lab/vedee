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
