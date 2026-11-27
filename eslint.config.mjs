import { config } from "@remotion/eslint-config-flat";
import { restrictions } from "./core/workspace/restrictions.mjs";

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
    files: ["channels/**", "projects/**"],
    rules: { "no-restricted-imports": ["error", restrictions({ kitOnly: true })] },
  },
];
