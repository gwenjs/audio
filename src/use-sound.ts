import { useEngine } from "@gwenjs/core";
import { getCurrentScope, GwenContextError, GwenContextErrorCodes } from "@gwenjs/kit";
import { optionalService } from "@gwenjs/kit/plugin";
import type { AssetRef } from "@gwenjs/schema";
import { AudioErrorCodes, reportWarning } from "./errors.js";
import { runtimeOf } from "./runtime.js";
import type { GainNodeLike, SoundHandle, SoundOptions, SoundSource } from "./types.js";

const INERT: SoundHandle = { play() {}, stop() {}, setVolume() {}, playing: false };

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** An `AssetRef` is told from an `AudioBuffer` by its fields: `AudioBuffer` is not a Node global. */
function isAssetRef(source: SoundSource): source is AssetRef<"audio"> {
  return typeof source === "object" && "kind" in source && "key" in source && "url" in source;
}

/** One started source and the gain node it owns. */
interface Voice {
  readonly stop: () => void;
  readonly gain: GainNodeLike;
}

/**
 * Plays a sound from an actor, a system, or `onEnter` / `onExit`. Not valid in a scene factory.
 * In an actor the sound stops when the actor is despawned. In a system it stops when the system is
 * unused. Where no scope owns it, it plays until `stop()` or until the audio plugin is torn down.
 * The spatial options (`spatial`, `position`, `maxDistance`) are not applied yet: every sound plays
 * unpanned.
 */
export function useSound(source: SoundSource, options: SoundOptions = {}): SoundHandle {
  const engine = useEngine("useSound");
  const scope = getCurrentScope();
  const kind = scope?.meta.type;
  if (kind === "scene") {
    throw new GwenContextError(GwenContextErrorCodes.OUTSIDE_ENGINE_CONTEXT, "useSound", {
      hint: __GWEN_DEV__
        ? "useSound() cannot run in a scene factory. Call it in an actor, a system, or onEnter/onExit."
        : undefined,
    });
  }
  const service = engine.tryInject("audio");
  const runtime = service === undefined ? undefined : runtimeOf(service);
  if (runtime === undefined) return INERT;

  const assets = optionalService(engine, "assets");
  const bus = options.bus ?? "master";
  const loop = options.loop ?? false;
  let volume = clamp01(options.volume ?? 1);
  let generation = 0;
  let queued = 0;
  const voices = new Set<Voice>();

  const start = (buffer: AudioBuffer): void => {
    const context = runtime.context;
    const busNode = runtime.busNode(bus);
    if (context === undefined || busNode === undefined) return;
    const node = context.createBufferSource();
    node.buffer = buffer;
    node.loop = loop;
    const gain = context.createGain();
    gain.gain.value = volume;
    node.connect(gain);
    gain.connect(busNode);
    const voice: Voice = { stop: () => end(), gain };
    const untrack = runtime.track(() => end());
    const end = (): void => {
      if (!voices.delete(voice)) return;
      untrack();
      node.onended = null;
      try {
        node.stop();
      } catch {
        // The source may already have ended on its own.
      }
      node.disconnect();
      gain.disconnect();
    };
    node.onended = () => end();
    voices.add(voice);
    node.start();
  };

  const stop = (): void => {
    generation += 1;
    queued = 0;
    for (const voice of voices) voice.stop();
  };

  if (kind === "actor" || kind === "system") scope?.onCleanup(stop);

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
        if (provider === undefined) return;
        if (!provider.has(source)) {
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
      for (const voice of voices) voice.gain.gain.value = volume;
    },
    get playing() {
      return voices.size > 0;
    },
  };
}
