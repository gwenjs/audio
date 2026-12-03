import { afterEach, describe, expect, it } from "vitest";
import { audioRef } from "./support/assets.js";
import { FakeBuffer } from "./support/fake-audio.js";
import { disposeRealWorlds, openHeadlessWorld } from "./support/real-engine.js";
import { spawnEmitter } from "./support/world.js";

afterEach(disposeRealWorlds);

describe("headless host on a real WASM engine", () => {
  it("state is unavailable and an actor's useSound(buffer).play() starts nothing, throws nothing and emits no engine error", async () => {
    expect(typeof AudioContext).toBe("undefined");
    const { engine, errors } = await openHeadlessWorld();
    expect(engine.inject("audio").state).toBe("unavailable");
    const emitter = await spawnEmitter(engine, new FakeBuffer());
    expect(() => emitter.handle.play()).not.toThrow();
    expect(emitter.handle.playing).toBe(false);
    expect(errors).toEqual([]);
  });

  it("state is unavailable and an actor's useSound(AssetRef).play() starts nothing, throws nothing and emits no engine error", async () => {
    expect(typeof AudioContext).toBe("undefined");
    const { engine, errors, assets } = await openHeadlessWorld();
    expect(engine.inject("audio").state).toBe("unavailable");
    const ref = audioRef("boom");
    assets.load(ref, new FakeBuffer());
    const emitter = await spawnEmitter(engine, ref);
    expect(() => emitter.handle.play()).not.toThrow();
    expect(emitter.handle.playing).toBe(false);
    expect(errors).toEqual([]);
  });

  it("engine.stop() after a headless play() does not throw", async () => {
    expect(typeof AudioContext).toBe("undefined");
    const { engine, errors } = await openHeadlessWorld();
    const emitter = await spawnEmitter(engine, new FakeBuffer());
    emitter.handle.play();
    await expect(engine.stop()).resolves.toBeUndefined();
    expect(emitter.handle.playing).toBe(false);
    expect(errors).toEqual([]);
  });
});
