import { useEngine } from "#gwen/core";
import { useEntityId } from "#gwen/actor";
import { featureDisabled, getCurrentScope } from "@gwenjs/kit";
import { optionalService } from "@gwenjs/kit/plugin";
import type { AssetRef, IGwenScope, TransformSample2D } from "@gwenjs/schema";
import { AudioErrorCodes, reportWarning } from "./errors.js";
import { runtimeOf } from "./runtime.js";
import { applySource, configurePanner } from "./spatial.js";
import type { ListenerPose } from "./spatial.js";
import type {
  AudioParamLike,
  GainNodeLike,
  PannerLike,
  SoundHandle,
  SoundOptions,
  SoundPosition,
  SoundSource,
  StereoPannerLike,
} from "./types.js";

const INERT: SoundHandle = { play() {}, stop() {}, setVolume() {}, playing: false };

/** Build feature `scenes`: no define means on. */
const SCENES = typeof __GWEN_SCENES__ !== "undefined" ? __GWEN_SCENES__ : true;
/** Build feature `sceneKeepAlive`: no define means on. */
const KEEPALIVE = typeof __GWEN_SCENE_KEEPALIVE__ !== "undefined" ? __GWEN_SCENE_KEEPALIVE__ : true;
/** Build feature `simulationHold`: no define means on. */
const SIM_HOLD = typeof __GWEN_SIM_HOLD__ !== "undefined" ? __GWEN_SIM_HOLD__ : true;
/** Module flag of `audioTimeScale`, declared in `module.ts`: no define means on. */
declare const __GWEN_AUDIO_TIMESCALE__: boolean | undefined;
const TIMESCALE = typeof __GWEN_AUDIO_TIMESCALE__ !== "undefined" ? __GWEN_AUDIO_TIMESCALE__ : true;
/** Module flag of `audioSpatial`, declared in `module.ts`: no define means on. Off: no sound pans. */
declare const __GWEN_AUDIO_SPATIAL__: boolean | undefined;
const SPATIAL = typeof __GWEN_AUDIO_SPATIAL__ !== "undefined" ? __GWEN_AUDIO_SPATIAL__ : true;

/**
 * True for a scene scope and for every scope a scene owns. `onEnter` runs in an entry scope of type
 * `plugin` owned by the scene: the owner is read, not the type.
 */
function inScene(scope: IGwenScope | null): scope is IGwenScope {
  return scope !== null && (scope.meta.type === "scene" || scope.owner !== null);
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** An `AssetRef` is told from an `AudioBuffer` by its fields: `AudioBuffer` is not a Node global. */
function isAssetRef(source: SoundSource): source is AssetRef<"audio"> {
  return typeof source === "object" && "kind" in source && "key" in source && "url" in source;
}

/** One started source and the nodes it owns. */
interface Voice {
  readonly stop: () => void;
  readonly gain: GainNodeLike;
  readonly rate: AudioParamLike;
  /** Distance gain of the last render update. 1 outside 2D spatial sources. */
  attenuation: number;
}

/**
 * Plays a sound from an actor, a system, a scene factory, or `onEnter` / `onExit`.
 * In an actor the sound pans (2D) or is positioned (3D) from the actor transform and stops when the
 * actor is despawned. In a system it stops when the system is unused. In a scene, or in a scope a
 * scene owns, it stops when the scene is left and freezes while a `keepAlive` scene sleeps. Where no
 * scope owns it, it plays until `stop()` or until the audio plugin is torn down.
 */
export function useSound(source: SoundSource, options: SoundOptions = {}): SoundHandle {
  const engine = useEngine("useSound");
  if (__GWEN_DEV__ && !TIMESCALE && options.followTimeScale !== undefined) {
    throw featureDisabled("AUDIO", "audioTimeScale", "useSound({ followTimeScale })");
  }
  const scope = getCurrentScope();
  const kind = scope?.meta.type;
  const service = engine.tryInject("audio");
  const runtime = service === undefined ? undefined : runtimeOf(service);
  if (runtime === undefined) return INERT;

  const assets = optionalService(engine, "assets");
  const bus = options.bus ?? "master";
  const loop = options.loop ?? false;
  const maxDistance = options.maxDistance;
  let position = options.position;
  const actor = kind === "actor";
  if (SPATIAL && position === undefined && actor && (options.spatial ?? runtime.actorSpatial)) {
    // `useTransform()` registers the entity again and would reset a position the factory just set.
    const reader = engine.inject("transform:2d");
    const ref = reader.track(useEntityId());
    scope?.onCleanup(() => reader.release(ref));
    const sample: TransformSample2D = { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 };
    const scratch: SoundPosition = { x: 0, y: 0, z: 0 };
    position = () => {
      if (reader.read(ref, sample)) {
        scratch.x = sample.x;
        scratch.y = sample.y;
      }
      return scratch;
    };
  }
  // Spatial off: `spatial` and `position` are ignored, the sound plays through its gain.
  const where =
    SPATIAL && (options.spatial ?? (actor && runtime.actorSpatial)) ? position : undefined;
  let volume = clamp01(options.volume ?? 1);
  let generation = 0;
  let queued = 0;
  const voices = new Set<Voice>();
  /** True while the `keepAlive` scene that owns the sound sleeps: its voices are frozen. */
  let asleep = false;
  const policy = SIM_HOLD ? runtime.policy : undefined;
  /** True: the voices play while the simulation is held. A scope on the real clock plays under it. */
  let ignorePause = true;
  if (SIM_HOLD && policy !== undefined) {
    ignorePause = options.ignorePause ?? (scope?.realTime === true || policy.ignorePause(bus));
  }
  const timeScale = TIMESCALE ? runtime.timeScale : undefined;
  /** True: the playback rate follows `timeScale`. A scope on the real clock follows only when asked. */
  let follow = false;
  if (TIMESCALE && timeScale !== undefined) {
    follow = options.followTimeScale ?? (scope?.realTime !== true && timeScale.follows(bus));
  }
  /** The scene sleeps, or the simulation is held and the sound does not ignore it. */
  const frozen = (): boolean =>
    asleep || (SIM_HOLD && !ignorePause && policy?.time.simulationPaused === true);
  /** Frozen: playback rate 0 and gain 0. Else `volume × attenuation` and rate 1, or the scale. */
  const hear = (voice: Voice): void => {
    const held = frozen();
    voice.gain.gain.value = held ? 0 : volume * voice.attenuation;
    let rate = 1;
    if (TIMESCALE && follow && timeScale !== undefined)
      rate = Math.max(0, timeScale.time.timeScale);
    voice.rate.value = held ? 0 : rate;
  };

  const start = (buffer: AudioBuffer): void => {
    const context = runtime.context;
    const busNode = runtime.busNode(bus);
    if (context === undefined || busNode === undefined) return;
    const node = context.createBufferSource();
    node.buffer = buffer;
    node.loop = loop;
    const gain = context.createGain();
    gain.gain.value = volume;
    let panner: StereoPannerLike | PannerLike | undefined;
    if (SPATIAL && where !== undefined) {
      if (runtime.refreshPose().mode === "3d") {
        const created = context.createPanner();
        configurePanner(created, maxDistance);
        panner = created;
      } else {
        panner = context.createStereoPanner();
      }
      node.connect(panner);
      panner.connect(gain);
    } else {
      node.connect(gain);
    }
    gain.connect(busNode);
    const voice: Voice = { stop: () => end(), gain, rate: node.playbackRate, attenuation: 1 };
    const update = (pose: ListenerPose): void => {
      if (panner === undefined || where === undefined) return;
      voice.attenuation = applySource(panner, where(), pose, maxDistance);
      gain.gain.value = frozen() ? 0 : volume * voice.attenuation;
    };
    const untrack = runtime.track(() => end());
    // Run at `engine:pause`, `engine:resume` and `engine:timescale`.
    const apply = (): void => hear(voice);
    let unfollow: (() => void) | undefined;
    if (TIMESCALE && follow) unfollow = timeScale?.add(apply);
    const end = (): void => {
      if (!voices.delete(voice)) return;
      untrack();
      if (TIMESCALE) unfollow?.();
      if (SIM_HOLD) policy?.voices.delete(apply);
      runtime.spatial.delete(update);
      node.onended = null;
      try {
        node.stop();
      } catch {
        // The source may already have ended on its own.
      }
      node.disconnect();
      panner?.disconnect();
      gain.disconnect();
    };
    node.onended = () => end();
    voices.add(voice);
    if (SPATIAL && panner !== undefined) {
      runtime.spatial.add(update);
      update(runtime.pose);
    }
    if (SIM_HOLD) policy?.voices.add(apply);
    // A sound played while its scene sleeps or the simulation is held starts frozen. One played in
    // slow motion starts at the scale.
    if (frozen() || (TIMESCALE && follow)) hear(voice);
    node.start();
  };

  const stop = (): void => {
    generation += 1;
    queued = 0;
    for (const voice of voices) voice.stop();
  };

  if (kind === "actor" || kind === "system" || (SCENES && inScene(scope))) scope?.onCleanup(stop);
  if (SCENES && KEEPALIVE && inScene(scope)) {
    asleep = scope.state === "asleep";
    const unwatch = scope.onStateChange((state) => {
      asleep = state === "asleep";
      for (const voice of voices) hear(voice);
    });
    scope.onCleanup(unwatch);
  }

  return {
    play() {
      if (loop && (voices.size > 0 || queued > 0)) return;
      if (!runtime.buses.has(bus)) {
        reportWarning(
          engine,
          AudioErrorCodes.BUS_UNKNOWN,
          `Bus "${bus}" is not declared.`,
          "useSound",
        );
        return;
      }
      let buffer: AudioBuffer;
      if (isAssetRef(source)) {
        const provider = assets.current;
        if (provider === undefined || !provider.has(source)) {
          reportWarning(
            engine,
            AudioErrorCodes.ASSET_NOT_LOADED,
            `Audio asset "${source.key}" is not loaded.`,
            "useSound",
          );
          return;
        }
        buffer = provider.get(source);
      } else {
        buffer = source;
      }
      const issued = generation;
      queued += 1;
      runtime.whenReady(() => {
        if (issued !== generation) return;
        queued -= 1;
        start(buffer);
      });
    },
    stop,
    setVolume(next) {
      if (!Number.isFinite(next)) return;
      volume = clamp01(next);
      for (const voice of voices) hear(voice);
    },
    get playing() {
      return voices.size > 0;
    },
  };
}
