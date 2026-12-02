import { createBuses } from "./buses.js";
import type { Buses } from "./buses.js";
import type { AudioContextLike, AudioOptions, AudioState } from "./types.js";

/** Engine-private state of one audio plugin: its context and its buses. Not exported from `index.ts`. */
export interface AudioRuntime {
  readonly state: AudioState;
  readonly buses: Buses;
  /** Disconnects every bus and closes the context. */
  dispose(): void;
}

function resolveContext(options: Readonly<AudioOptions>): AudioContextLike | undefined {
  if (options.context !== undefined) return options.context();
  return typeof AudioContext === "function" ? new AudioContext() : undefined;
}

/** Opens the context (or none when headless) and builds the buses. Called from `setup()`. */
export function createRuntime(options: Readonly<AudioOptions>): AudioRuntime {
  const context = resolveContext(options);
  const buses = createBuses(context, options);
  let state: AudioState = "unavailable";
  if (context !== undefined) state = context.state === "running" ? "running" : "locked";
  return {
    get state() {
      return state;
    },
    buses,
    dispose() {
      buses.dispose();
      void context?.close();
    },
  };
}
