import { gsap } from "gsap";

// GSAP as every file in this folder uses it, configured once for rendering: import it from here, never from "gsap"
// (eslint enforces it).
//
// force3D: by default ("auto") GSAP writes translate3d()/scale3d() while a tween is in progress, and 2D values
// at its ends. A 3D transform makes Chrome put the element on its own compositor layer, and what it then draws
// around that layer is not always the same: under load, the anti-aliased edges of the question pill under a title
// rising word by word came out a few levels different from one render to the next (project 2026-11-ca-phe-trung,
// 27/11/2026). 2D transforms keep everything in one layer, so a frame depends on its frame number only.
gsap.config({ force3D: false });

export { gsap };
