import { createBuses } from "./buses.js";
import type { Buses } from "./buses.js";
import type { AudioPolicy } from "./policy.js";
import { createPose, writeListener } from "./spatial.js";
import type { ListenerPose } from "./spatial.js";
import type { TimeScalePolicy } from "./time-scale.js";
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
  /** Runs `job` now when the context runs, after the first unlock when it is locked, never when unavailable or disposed. */
  whenReady(job: () => void): void;
  /** Registers a `stop` that `dispose()` calls before the context closes. Returns its removal. */
  track(stop: () => void): () => void;
  /** The pause policy. Set by `setup()` when the build feature `simulationHold` is on. */
  policy?: AudioPolicy;
  /** The `followTimeScale` policy. Set by `setup()` when the build feature `audioTimeScale` is on. */
  timeScale?: TimeScalePolicy;
  /** `spatial` of a sound played in an actor that does not set it: the plugin option, default `true`. */
  readonly actorSpatial: boolean;
  /** Spatial sources, updated by `render()` with the listener pose. */
  readonly spatial: Set<(pose: ListenerPose) => void>;
  /** The listener pose of the last `render()` or `refreshPose()`. */
  readonly pose: ListenerPose;
  /** Reads the listener camera now and returns the pose. */
  refreshPose(): ListenerPose;
  /** Writes the listener from its camera, then updates every spatial source. Run at each `engine:render`. */
  render(): void;
  /** Stops every tracked sound, removes every DOM listener, disconnects every bus and closes the context. */
  dispose(): void;
}

/** Module flag of `audioSpatial`, declared in `module.ts`: no define means on. */
declare const __GWEN_AUDIO_SPATIAL__: boolean | undefined;
const SPATIAL = typeof __GWEN_AUDIO_SPATIAL__ !== "undefined" ? __GWEN_AUDIO_SPATIAL__ : true;

const UNLOCK_EVENTS = ["pointerdown", "keydown", "touchend"] as const;

const runtimes = new WeakMap<AudioService, AudioRuntime>();

/** The runtime behind a service provided by `createAudioPlugin`, or `undefined` for any other object. */
export function runtimeOf(service: AudioService): AudioRuntime | undefined {
  return runtimes.get(service);
}

/** Binds a runtime to its service. Called once per `setup()`. */
export function bindRuntime(service: AudioService, runtime: AudioRuntime): void {
  runtimes.set(service, runtime);
}

function resolveContext(options: Readonly<AudioOptions>): AudioContextLike | undefined {
  if (options.context !== undefined) return options.context();
  return typeof AudioContext === "function" ? new AudioContext() : undefined;
}

/** Opens the context (or none when headless) and builds the buses. Called from `setup()`. */
export function createRuntime(
  options: Readonly<AudioOptions>,
  readPose: (into: ListenerPose) => ListenerPose,
): AudioRuntime {
  const context = resolveContext(options);
  const buses = createBuses(context, options);
  let state: AudioState = "unavailable";
  if (context !== undefined) state = context.state === "running" ? "running" : "locked";
  const queue: Array<() => void> = [];
  const removers: Array<() => void> = [];
  const stoppers = new Set<() => void>();
  const spatial = new Set<(pose: ListenerPose) => void>();
  const pose = createPose();
  let unlocking = false;
  let disposed = false;

  const listen = (types: readonly string[], handler: () => void): (() => void) => {
    if (typeof document === "undefined") return () => {};
    for (const type of types) document.addEventListener(type, handler);
    const remove = (): void => {
      for (const type of types) document.removeEventListener(type, handler);
    };
    removers.push(remove);
    return remove;
  };

  if (context !== undefined && state === "locked") {
    const stop = listen(UNLOCK_EVENTS, () => {
      if (unlocking) return;
      unlocking = true;
      context.resume().then(
        () => {
          unlocking = false;
          state = "running";
          stop();
          for (const job of queue.splice(0)) job();
        },
        () => {
          unlocking = false;
        },
      );
    });
  }

  if (context !== undefined && options.pauseOnHidden === true) {
    listen(["visibilitychange"], () => {
      if (document.hidden && state === "running") {
        state = "suspended";
        void context.suspend();
      } else if (!document.hidden && state === "suspended") {
        state = "running";
        void context.resume();
      }
    });
  }

  return {
    get state() {
      return state;
    },
    context,
    buses,
    busNode: (name) => buses.node(name),
    whenReady(job) {
      if (disposed) return;
      if (state === "locked") queue.push(job);
      else if (state !== "unavailable") job();
    },
    track(stop) {
      stoppers.add(stop);
      return () => {
        stoppers.delete(stop);
      };
    },
    actorSpatial: options.spatial !== false,
    spatial,
    pose,
    refreshPose: () => readPose(pose),
    render() {
      if (!SPATIAL || context === undefined || disposed) return;
      writeListener(context.listener, readPose(pose));
      for (const update of spatial) update(pose);
    },
    dispose() {
      disposed = true;
      for (const stop of stoppers) stop();
      stoppers.clear();
      spatial.clear();
      for (const remove of removers.splice(0)) remove();
      queue.length = 0;
      buses.dispose();
      void context?.close();
    },
  };
}
