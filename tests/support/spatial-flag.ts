// Shared by `spatial-flag.wasm.test.ts` (no define: on) and `spatial-flag.spatial-off.wasm.test.ts`
// (`__GWEN_AUDIO_SPATIAL__` false): the same real-WASM runs, read the same way.
import { useSound } from "../../src/index.js";
import { FakeBuffer, FakeGain } from "./fake-audio.js";
import { openRealWorld } from "./real-engine.js";
import { orthographic } from "./spatial.js";
import { spawnEmitter } from "./world.js";

/** SP-1: an actor at x = 100 plays one sound, camera at x = 0, one frame, then the actor is despawned. */
export async function actorSoundAt100(): Promise<{
  got: Record<string, unknown>;
  afterDespawn: Record<string, unknown>;
}> {
  const { engine, context, advance } = await openRealWorld({ camera: orthographic(0) });
  const emitter = await spawnEmitter(engine, new FakeBuffer());
  emitter.handle.play();
  await advance(1);
  const source = context.sources[0];
  const got = {
    started: source?.starts,
    stereoPanners: context.stereoPanners.length,
    pan: context.stereoPanners[0]?.pan.value ?? null,
    sourceFeedsGain: source?.connections[0] instanceof FakeGain,
    playing: emitter.handle.playing,
    /** -1 once `engine:render` wrote the listener from the camera, 0 when nothing wrote it. */
    listenerForwardZ: context.listener.forwardZ.value,
  };
  emitter.despawn();
  return { got, afterDespawn: { stops: source?.stops, playing: emitter.handle.playing } };
}

/** A sound with `spatial: true` and an explicit `position` at x = 100, played outside an actor. */
export async function positionedSound(): Promise<{ stereoPanners: number; started: number }> {
  const { engine, context, advance } = await openRealWorld({ camera: orthographic(0) });
  engine
    .run(() =>
      useSound(new FakeBuffer(), { spatial: true, position: () => ({ x: 100, y: 0, z: 0 }) }),
    )
    .play();
  await advance(1);
  return { stereoPanners: context.stereoPanners.length, started: context.sources[0]?.starts ?? 0 };
}

/** Hook listeners the audio plugin holds once installed, then after `unuse`. */
export async function pluginListeners(): Promise<{ installed: number; afterUnuse: number }> {
  const { engine, baseline } = await openRealWorld({ camera: orthographic(0) });
  const installed = engine.getStats().hookListeners - baseline;
  await engine.unuse("@gwenjs/audio");
  return { installed, afterUnuse: engine.getStats().hookListeners - baseline };
}
