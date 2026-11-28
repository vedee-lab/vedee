// For `npm run test:render` (Q8): a raster illustration that cannot be loaded must stop the render with its name,
// not leave an empty card in the video.
import React from "react";
import { AbsoluteFill, Composition, registerRoot } from "remotion";
import { Art, registerRasterArt } from "../renderer/registry";

registerRasterArt({ "missing-painting": "/does-not-exist/missing-painting.png" });

const Broken: React.FC = () => (
  <AbsoluteFill style={{ background: "#FBF6E9" }}>
    <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
      <Art name="missing-painting" x={540} y={960} />
    </svg>
  </AbsoluteFill>
);

registerRoot(() => <Composition id="BrokenRaster" component={Broken} durationInFrames={1} fps={30} width={1080} height={1920} />);
