import { config } from "@remotion/eslint-config-flat";
import { noBareInterpolate, restrictions } from "./core/workspace/restrictions.mjs";

// The import rules live in core/workspace/restrictions.mjs, shared with what `vedee lint` applies to a workspace:
// no map libraries anywhere (laws L-001, L-002: "no-map-libraries"), GSAP only in core/renderer/gsap/, and
// channels and projects import nothing but "@vedee/core", React and Remotion.
export default [
  ...config,
  {
    files: ["core/**"],
    rules: { "no-restricted-imports": ["error", restrictions()] },
  },
  {
    // The one place GSAP may be imported. Map libraries stay forbidden here too.
    files: ["core/renderer/gsap/**"],
    rules: { "no-restricted-imports": ["error", restrictions({ gsap: true })] },
  },
  {
    // GSAP itself comes configured from gsap/gsap.ts (force3D off, so frames render identically every time).
    files: ["core/renderer/gsap/**"],
    ignores: ["core/renderer/gsap/gsap.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        { ...restrictions({ gsap: true }), paths: [...restrictions({ gsap: true }).paths, { name: "gsap", message: "Import gsap from ./gsap: it is configured there for rendering." }] },
      ],
    },
  },
  {
    // ADR 0006: animation goes through timing.ts (tween and friends), so the layout check sees every span. Sound and
    // the transitions between scenes are not part of a scene's layout.
    files: ["core/renderer/**/*.{ts,tsx}", "channels/**/*.{ts,tsx}", "projects/**/*.{ts,tsx}"],
    ignores: ["core/renderer/timing.ts", "core/renderer/sound.tsx", "core/renderer/vfx.tsx"],
    rules: { "no-restricted-syntax": ["error", ...noBareInterpolate] },
  },
  {
    files: ["channels/**", "projects/**"],
    rules: { "no-restricted-imports": ["error", restrictions({ kitOnly: true })] },
  },
];
