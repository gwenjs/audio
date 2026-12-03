import { afterEach, describe, expect, it } from "vitest";
import { useSound } from "../src/index.js";
import { audioRef } from "./support/assets.js";
import { FakeBuffer } from "./support/fake-audio.js";
import { disposeRealWorlds, openRealWorld } from "./support/real-engine.js";
import { orthographic } from "./support/spatial.js";
import { spawnEmitter } from "./support/world.js";

afterEach(disposeRealWorlds);

describe("audio plugin hooks on a real WASM engine", () => {
  it("three advance() frames with audio and the assets fake record no engine error", async () => {
    const world = await openRealWorld({ camera: orthographic(0) });
    const { engine, context, assets, errors } = world;
    const ref = audioRef("beep");
    assets.load(ref, new FakeBuffer());
    const emitter = await spawnEmitter(engine, ref);
    emitter.handle.play();
    let renders = 0;
    engine.hooks.hook("engine:render", () => {
      renders += 1;
    });
    await world.advance(3);
    expect(renders).toBe(3);
    expect(errors).toEqual([]);
    expect(context.sources.map((source) => source.starts)).toEqual([1]);
    expect(assets.gets).toBe(1);
    expect(context.stereoPanners[0]?.pan.value).toBeCloseTo(0.25, 5);
  });

  it("unuse of @gwenjs/audio after three frames with a live sound stops it and returns hookListeners to its baseline", async () => {
    const world = await openRealWorld({ camera: orthographic(0) });
    const { engine, context, baseline } = world;
    const sound = engine.run(() => useSound(new FakeBuffer(), { spatial: false }));
    sound.play();
    await world.advance(3);
    expect(context.sources.map((source) => source.stops)).toEqual([0]);
    expect(sound.playing).toBe(true);
    expect(engine.getStats().hookListeners).toBeGreaterThan(baseline);
    await engine.unuse("@gwenjs/audio");
    expect(context.sources.map((source) => source.stops)).toEqual([1]);
    expect(sound.playing).toBe(false);
    expect(context.closeCalls).toBe(1);
    expect(engine.getStats().hookListeners).toBe(baseline);
  });
});
