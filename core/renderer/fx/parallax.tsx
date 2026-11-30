import React from "react";
import { layerTransform, parallaxView } from "./motion";
import type { ParallaxCamera } from "./motion";

/** One layer of a parallax scene at `depth` (0 far backdrop, 1 nearest): moved by its share of `camera`, never past L-008's camera bound. */
export const ParallaxLayer: React.FC<{ camera: ParallaxCamera; depth: number; children: React.ReactNode }> = ({ camera, depth, children }) => (
  <g transform={layerTransform(parallaxView(camera, depth))}>{children}</g>
);
