import type { GameState, ResolutionFrame } from "../core/types";
import type { SkillPrimitives, SkillRegistry } from "./framework";

export type FlowResumeHandler = (
  state: GameState,
  frame: Extract<ResolutionFrame, { kind: "flow_resume" }>,
  primitives: SkillPrimitives,
  registry: SkillRegistry
) => void;

let activeFlowResumeHandler: FlowResumeHandler | null = null;

export function registerFlowResumeHandler(handler: FlowResumeHandler): void {
  activeFlowResumeHandler = handler;
}

export function runFlowResumeFrame(
  state: GameState,
  frame: Extract<ResolutionFrame, { kind: "flow_resume" }>,
  primitives: SkillPrimitives,
  registry: SkillRegistry
): void {
  if (activeFlowResumeHandler) {
    activeFlowResumeHandler(state, frame, primitives, registry);
  } else {
    state.stack.pop();
  }
}
