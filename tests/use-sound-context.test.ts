// @vitest-environment happy-dom
import type { GwenEngine } from "#gwen/core";
import { defineSystem } from "#gwen/system";
import { defineScene } from "#gwen/scene";
import { startScenes } from "@gwenjs/core/testing";
import { GwenContextError } from "@gwenjs/kit";
import { afterEach, describe, expect, it } from "vitest";
import { useSound } from "../src/index.js";
import type { SoundHandle, SoundOptions } from "../src/index.js";
import { FakeBuffer, FakeContext, FakeGain } from "./support/fake-audio.js";
import type { FakeSource } from "./support/fake-audio.js";
import { flush, openAudio, openEngine, releaseEngines } from "./support/audio.js";
import { orthographic } from "./support/spatial.js";
import { frame, openWorld, spawnEmitter } from "./support/world.js";

afterEach(releaseEngines);

/** `useSound` called in the context an `onEnter` handler has: an engine is current and no scope is. */
function soundInEngine(
  engine: GwenEngine,
  options: SoundOptions = { spatial: false },
): SoundHandle {
  return engine.run(() => useSound(new FakeBuffer(), options));
}

/** The per-sound gain node: the node the source feeds when the sound is not spatial. */
function soundGain(source: FakeSource | undefined): FakeGain | undefined {
  const node = source?.connections[0];
  return node instanceof FakeGain ? node : undefined;
}

function gesture(type: string): void {
  document.dispatchEvent(new Event(type));
}

describe("useSound contexts", () => {
  it("useSound in a scene factory is valid: the sound plays and stops at plugin teardown", async () => {
    const { engine, context } = await openWorld();
    const Scene = defineScene("sound-scene-factory", () => {
      useSound(new FakeBuffer(), { loop: true }).play();
    });
    let thrown: unknown;
    try {
      await startScenes(engine, (registry) => registry.register(Scene), Scene.sceneName);
    } catch (error) {
      thrown = error;
    }
    expect({ thrown, sources: context.sources.map((s) => [s.starts, s.stops]) }).toEqual({
      thrown: undefined,
      sources: [[1, 0]],
    });
    await engine.stop();
    expect(context.sources.map((s) => [s.starts, s.stops])).toEqual([[1, 1]]);
  });

  it("useSound with no engine current throws GwenContextError", () => {
    expect(() => useSound(new FakeBuffer())).toThrow(GwenContextError);
  });

  it("in onEnter the handle plays after onEnter returns and stops on handle.stop() and on engine.stop()", async () => {
    const { engine, context } = await openWorld();
    const handle = soundInEngine(engine);
    handle.play();
    expect(context.sources.map((source) => source.starts)).toEqual([1]);
    handle.stop();
    expect(context.sources[0]?.stops).toBe(1);
    handle.play();
    expect(context.sources).toHaveLength(2);
    await engine.stop();
    expect(context.sources[1]?.stops).toBe(1);
  });

  it("a system's sounds stop when the system is unused", async () => {
    const { engine, context } = await openWorld();
    let handle: SoundHandle | undefined;
    const Sounds = defineSystem("sound-system", () => {
      handle = useSound(new FakeBuffer(), { spatial: false });
    });
    await engine.use(Sounds());
    handle?.play();
    expect(context.sources.map((source) => source.starts)).toEqual([1]);
    await engine.unuse("sound-system");
    expect(context.sources[0]?.stops).toBe(1);
    expect(handle?.playing).toBe(false);
  });

  it("an actor's sounds stop when the actor is despawned", async () => {
    const { engine, context } = await openWorld();
    const emitter = await spawnEmitter(engine, new FakeBuffer());
    emitter.handle.play();
    expect(context.sources.map((source) => source.starts)).toEqual([1]);
    emitter.despawn();
    expect(context.sources[0]?.stops).toBe(1);
    expect(emitter.handle.playing).toBe(false);
  });

  it("a looping music on bus music keeps playing while setVolume(music) changes the gain without restart", async () => {
    const { engine, context, audio } = await openWorld({ audio: { buses: { music: {} } } });
    const handle = soundInEngine(engine, { bus: "music", loop: true, spatial: false });
    handle.play();
    expect(context.sources).toHaveLength(1);
    const source = context.sources[0];
    const music = context.gains[1];
    expect(source?.loop).toBe(true);
    expect(soundGain(source)?.connections).toEqual([music]);
    audio.setVolume("music", 0.3);
    expect(music?.gain.value).toBe(0.3);
    expect(context.sources).toHaveLength(1);
    expect([source?.starts, source?.stops]).toEqual([1, 0]);
    expect(handle.playing).toBe(true);
  });

  it("spatial without position outside an actor is treated as non-spatial", async () => {
    const { engine, context } = await openWorld();
    const handle = soundInEngine(engine, { spatial: true });
    handle.play();
    expect(context.sources.map((source) => source.starts)).toEqual([1]);
    expect(context.stereoPanners).toHaveLength(0);
    expect(context.panners).toHaveLength(0);
  });

  it("spatial outside an actor with a position callback is spatial", async () => {
    const { engine, context } = await openWorld({ camera: orthographic(0) });
    const handle = soundInEngine(engine, { spatial: true, position: () => ({ x: 1, y: 2, z: 3 }) });
    handle.play();
    expect(context.stereoPanners).toHaveLength(1);
    await frame(engine);
    expect(context.stereoPanners[0]?.pan.value).toBeCloseTo(1 / 400, 5);
  });

  it("handle.setVolume clamps to [0,1] and applies to the playing source", async () => {
    const { engine, context } = await openWorld();
    const handle = soundInEngine(engine, { spatial: false, volume: 0.4 });
    handle.setVolume(0.2);
    handle.play();
    expect(context.sources).toHaveLength(1);
    const gain = soundGain(context.sources[0]);
    expect(gain?.gain.value).toBe(0.2);
    const seen: Array<number | undefined> = [];
    for (const volume of [-0.1, 0, 0.5, 1, 1.1]) {
      handle.setVolume(volume);
      seen.push(gain?.gain.value);
    }
    expect(seen).toEqual([0, 0, 0.5, 1, 1]);
  });

  it("opts.volume sets the starting gain of the sound", async () => {
    const { engine, context } = await openWorld();
    soundInEngine(engine, { spatial: false, volume: 0.4 }).play();
    expect(context.sources).toHaveLength(1);
    expect(soundGain(context.sources[0])?.gain.value).toBe(0.4);
  });

  it("a one-shot reports playing until its source ends", async () => {
    const { engine, context } = await openWorld();
    const handle = soundInEngine(engine);
    handle.play();
    expect(context.sources).toHaveLength(1);
    expect(handle.playing).toBe(true);
    context.sources[0]?.end();
    expect(handle.playing).toBe(false);
  });

  it("a second play() of a one-shot starts a second overlapping source", async () => {
    const { engine, context } = await openWorld();
    const handle = soundInEngine(engine);
    handle.play();
    handle.play();
    expect(context.sources.map((source) => source.starts)).toEqual([1, 1]);
    context.sources[0]?.end();
    expect(handle.playing).toBe(true);
    context.sources[1]?.end();
    expect(handle.playing).toBe(false);
  });

  it("a second play() while a looping sound plays does not start a second source", async () => {
    const { engine, context } = await openWorld();
    const handle = soundInEngine(engine, { loop: true, spatial: false });
    handle.play();
    handle.play();
    expect(context.sources).toHaveLength(1);
    handle.stop();
    handle.play();
    expect(context.sources).toHaveLength(2);
  });

  it("stop() twice and stop() before play() do nothing", async () => {
    const { engine, context } = await openWorld();
    const handle = soundInEngine(engine);
    handle.stop();
    handle.play();
    expect(context.sources).toHaveLength(1);
    handle.stop();
    handle.stop();
    expect(context.sources[0]?.stops).toBe(1);
    expect(context.sources[0]?.disconnects).toBe(1);
  });

  it("a sound played while locked starts once after the first gesture", async () => {
    const context = new FakeContext("suspended");
    const { engine } = await openAudio({ context: () => context });
    const handle = soundInEngine(engine);
    handle.play();
    expect(handle.playing).toBe(false);
    gesture("pointerdown");
    await flush();
    expect(context.sources.map((source) => source.starts)).toEqual([1]);
    expect(handle.playing).toBe(true);
  });

  it("stop() before the first gesture cancels the queued play and a later play() still starts", async () => {
    const context = new FakeContext("suspended");
    const { engine } = await openAudio({ context: () => context });
    const handle = soundInEngine(engine);
    handle.play();
    handle.stop();
    handle.play();
    gesture("keydown");
    await flush();
    expect(context.sources.map((source) => source.starts)).toEqual([1]);
  });

  it("a sound on a bus that is not declared warns AUDIO:BUS_UNKNOWN on play and plays nothing", async () => {
    const { engine, context, errors } = await openWorld();
    const handle = soundInEngine(engine, { bus: "ghost", spatial: false });
    expect(() => handle.play()).not.toThrow();
    expect(errors.map((error) => [error.level, error.code])).toEqual([
      ["warning", "AUDIO:BUS_UNKNOWN"],
    ]);
    expect(context.sources).toHaveLength(0);
  });

  it("play() after engine.stop() starts nothing", async () => {
    const { engine, context } = await openWorld();
    const handle = soundInEngine(engine);
    await engine.stop();
    handle.play();
    expect(context.sources).toHaveLength(0);
  });

  it("useSound with no audio service installed gives a handle whose calls do not throw", async () => {
    const engine = await openEngine();
    const errors: string[] = [];
    engine.errors.on((payload) => errors.push(payload.code));
    const handle = soundInEngine(engine);
    expect(() => {
      handle.play();
      handle.setVolume(0.5);
      handle.stop();
    }).not.toThrow();
    expect(handle.playing).toBe(false);
    expect(errors).toEqual([]);
  });
});
