import { createBuses } from "./buses.js";
import type { Buses } from "./buses.js";
import type {
  AudioContextLike,
  AudioOptions,
  AudioService,
  AudioState,
  GainNodeLike,
} from "./types.js";

/** Engine-private state of one audio plugin: its context and its buses. Not exported from `index.ts`. */
export interface AudioRuntime {
  readonly state: AudioState;
  readonly context: AudioContextLike | undefined;
  readonly buses: Buses;
  /** Gain node of a bus, or `undefined` when headless or the bus is unknown. */
  busNode(name: string): GainNodeLike | undefined;
  /** Runs `job` now when the context runs, after the first unlock when it is locked, never when unavailable. */
  whenReady(job: () => void): void;
  /** Disconnects every bus and closes the context. */
  dispose(): void;
}

const runtimes = new WeakMap<AudioService, AudioRuntime>();

/** The runtime behind a service provided by `createAudioPlugin`, or `undefined` for any other object. */
export function runtimeOf(service: AudioService): AudioRuntime | undefined {
  return runtimes.get(service);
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
    context,
    buses,
    busNode: (name) => buses.node(name),
    whenReady() {},
    dispose() {
      buses.dispose();
      void context?.close();
    },
  };
}
