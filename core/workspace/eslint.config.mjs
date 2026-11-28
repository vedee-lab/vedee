import { config } from "@remotion/eslint-config-flat";
import { noBareInterpolate, restrictions } from "./restrictions.mjs";

// What `vedee lint` and `vedee check` apply to a workspace's own code: the channels' and projects' scenes and art.
// Paths are relative to the workspace, the folder ESLint runs in.
export default [
  ...config,
  {
    files: ["channels/**/*.{ts,tsx}", "projects/**/*.{ts,tsx}"],
    rules: { "no-restricted-imports": ["error", restrictions({ kitOnly: true })], "no-restricted-syntax": ["error", ...noBareInterpolate] },
  },
];
