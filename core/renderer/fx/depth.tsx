import React, { createContext, useContext } from "react";
import { C } from "../theme";
import { depthScale, depthTint } from "./motion";

// Depth tint: a far thing is small and pale toward the paper. `DepthTint` scales its children about (x, y), their
// footing, and hands them the tint through `useDepthTint`, so a drawing mixes its own colours from the theme.

const DepthContext = createContext(0);

/** The colour as it looks at the depth of the enclosing DepthTint (the colour itself outside one). */
export const useDepthTint = (): ((color: string) => string) => {
  const depth = useContext(DepthContext);
  return (color) => (depth ? depthTint(color, C.paper, depth) : color);
};

export const DepthTint: React.FC<{ depth: number; x: number; y: number; children: React.ReactNode }> = ({ depth, x, y, children }) => {
  const s = depthScale(depth);
  return (
    <DepthContext.Provider value={depth}>
      <g transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${s.toFixed(4)}) translate(${-x} ${-y})`}>{children}</g>
    </DepthContext.Provider>
  );
};
