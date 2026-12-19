import type { GwenEngineTime } from "@gwenjs/schema";
import type { AudioOptions } from "./types.js";

/** Buses whose sounds play under a pause when the game sets nothing. Exact names only. */
const PLAYS_UNDER_PAUSE: readonly string[] = ["music", "ui"];

/** The pause policy of one audio runtime. Event-driven: nothing is read per frame. */
export interface AudioPolicy {
  readonly time: Pick<GwenEngineTime, "simulationPaused">;
  /** One `apply` per live voice, run at `engine:pause` and `engine:resume`. */
  readonly voices: Set<() => void>;
  /** True when the sounds of the bus play while the simulation is held. */
  ignorePause(bus: string): boolean;
}

/** The facets of the engine the policy uses. */
interface PolicyEngine {
  readonly time: GwenEngineTime;
  readonly hooks: { hook(name: "engine:pause" | "engine:resume", fn: () => void): unknown };
}

/** Builds the policy and installs the pause hooks. Called from `setup()`. */
export function createPolicy(options: Readonly<AudioOptions>, engine: PolicyEngine): AudioPolicy {
  const voices = new Set<() => void>();
  const refresh = (): void => {
    for (const apply of voices) apply();
  };
  engine.hooks.hook("engine:pause", refresh);
  engine.hooks.hook("engine:resume", refresh);
  return {
    time: engine.time,
    voices,
    ignorePause: (bus) => options.buses?.[bus]?.ignorePause ?? PLAYS_UNDER_PAUSE.includes(bus),
  };
}
