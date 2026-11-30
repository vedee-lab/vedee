// Cast-shadow presets: three hopping cups with a shadow each, and a post throwing a long polygon, as the sun leans.
import React from "react";
import { useCurrentFrame } from "remotion";
import { CastShadow, LongShadow, sunLean } from "../renderer/fx";
import { C } from "../renderer/theme";
import { Cup, FX_FPS, FxStage } from "./fx-common";

const FLOOR = 1180;
const HOP = 150;

export const FxCastShadow: React.FC = () => {
  const t = useCurrentFrame() / FX_FPS;
  const sun = sunLean(t * 3);
  const hop = (i: number) => Math.sin(Math.PI * (((t * 1.6) / 2.4 + i / 3) % 1)) ** 2 * HOP * (i === 1 ? 0.7 : 1);
  const cupX = (i: number) => 220 + i * 250 + Math.sin(t * 2 + i) * 30;
  const post = { x: 880, top: 600, w: 60 };
  return (
    <FxStage>
      <rect x={0} y={FLOOR} width={1080} height={740} fill={C.tan} fillOpacity={0.4} />
      <line x1={0} x2={1080} y1={FLOOR} y2={FLOOR} stroke={C.ink} strokeWidth={5} />
      <LongShadow left={post.x - post.w / 2} right={post.x + post.w / 2} floorY={FLOOR} length={520} drop={248} sun={sun} />
      <rect x={post.x - post.w / 2} y={post.top} width={post.w} height={FLOOR - post.top} fill={C.ink} fillOpacity={0.9} />
      {[0, 1, 2].map((i) => (
        <CastShadow key={`s${i}`} x={cupX(i)} height={hop(i)} maxHeight={HOP} width={70} sun={sun} floorY={FLOOR} />
      ))}
      {[0, 1, 2].map((i) => (
        <Cup key={i} x={cupX(i)} y={FLOOR - 48 - hop(i)} s={0.85} />
      ))}
    </FxStage>
  );
};
