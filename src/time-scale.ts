import type { GwenEngineTime } from "@gwenjs/schema";
import type { AudioOptions } from "./types.js";

/** The `followTimeScale` policy of one audio runtime. Event-driven: nothing is read per frame. */
export interface TimeScalePolicy {
  readonly time: Pick<GwenEngineTime, "timeScale">;
  /** The `followTimeScale` of the bus, else of the plugin, else `false`. */
  follows(bus: string): boolean;
  /**
   * Runs `apply` at each `engine:timescale`. The first call installs the listener on the setup engine
   * of the plugin, so `unuse` removes it. Returns the removal of `apply`.
   */
  add(apply: () => void): () => void;
}

/** The facets of the engine the policy uses. */
interface TimeScaleEngine {
  readonly time: GwenEngineTime;
  readonly hooks: { hook(name: "engine:timescale", fn: () => void): unknown };
}

/** Builds the policy. Called from `setup()` when the build feature `audioTimeScale` is on. */
export function createTimeScale(
  options: Readonly<AudioOptions>,
  engine: TimeScaleEngine,
): TimeScalePolicy {
  const voices = new Set<() => void>();
  let watching = false;
  return {
    time: engine.time,
    follows: (bus) => options.buses?.[bus]?.followTimeScale ?? options.followTimeScale ?? false,
    add(apply) {
      // One listener per engine, and none until a voice follows the scale.
      if (!watching) {
        watching = true;
        engine.hooks.hook("engine:timescale", () => {
          for (const voice of voices) voice();
        });
      }
      voices.add(apply);
      return () => {
        voices.delete(apply);
      };
    },
  };
}
