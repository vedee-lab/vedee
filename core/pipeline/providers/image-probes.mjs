// Capability-probes for painting: image-generation, image-edit and image-reference of OpenAI and Google, run
// through paint() so a capability counts only if the code Vedee will use for it works. A probe paints one real
// picture, so it costs money: it runs only with `vedee doctor --probe`, never in CI (I13).
import { registerProbe } from "./probe.mjs";
import { paint } from "./images.mjs";
import { PROBE_RED_PNG } from "./request.mjs";

const isPicture = (b) => b.length > 12 && ((b[0] === 0x89 && b[1] === 0x50) || (b[0] === 0xff && b[1] === 0xd8) || (b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP"));

const probeImage = { role: "source", item: "probe", instruction: "A flat red square." };
const SPECS = {
  "image-generation": { operation: "generate", images: [] },
  "image-edit": { operation: "edit", images: [probeImage] },
  "image-reference": { operation: "generate", images: [{ ...probeImage, role: "reference" }] },
};

for (const provider of ["openai", "google"])
  for (const [capability, spec] of Object.entries(SPECS))
    registerProbe(provider, "http", capability, async (entry, ctx) => {
      const asset = { ...spec, preserve: [], composition: null, output: { aspect: "square", minSide: 256 } };
      const r = await paint({ ...entry, provider }, asset, { prompt: "A plain blue circle on a white page.", load: () => ({ bytes: PROBE_RED_PNG, mediaType: "image/png" }), env: ctx.env, fetch: ctx.fetch });
      return isPicture(r.bytes) ? true : `${capability}: the reply was not a picture`;
    });
