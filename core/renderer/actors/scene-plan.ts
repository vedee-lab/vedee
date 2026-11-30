import { areaOf, DEFAULT_ANCHOR, planTableau, type Anchor, type Plan, type TableauProps } from "./plan.mjs";
import { findCue, type SceneSlot } from "../schedule.mjs";

/** The plan of a tableau scene: its steps cued on the words of the scene (findCue), laid out from its props. */
export const planOfScene = (slot: SceneSlot): Plan => {
  const props = slot.spec.props as TableauProps & { anchor?: Anchor };
  const steps = props.steps ?? [];
  return planTableau(props, steps.map((s) => (s.at ? findCue(slot, s.at) : 4)), { area: areaOf(props), anchor: { ...DEFAULT_ANCHOR, ...props.anchor } });
};
