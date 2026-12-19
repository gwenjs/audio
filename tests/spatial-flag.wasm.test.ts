// The module flag `audioSpatial` with no define: on. The same runs with the define false are in
// `spatial-flag.spatial-off.wasm.test.ts`.
import { afterEach, describe, expect, it } from "vitest";
import { FakeBuffer } from "./support/fake-audio.js";
import { disposeRealWorlds, openRealWorld } from "./support/real-engine.js";
import { orthographic } from "./support/spatial.js";
import { actorSoundAt100, pluginListeners, positionedSound } from "./support/spatial-flag.js";
import { spawnEmitter } from "./support/world.js";

afterEach(disposeRealWorlds);

describe("module flag audioSpatial on (real WASM)", () => {
  it("SP-1 on: an actor sound at x = 100 is panned: 1 stereo panner, pan 0.25, started 1; despawn stops 1", async () => {
    const { got, afterDespawn } = await actorSoundAt100();
    expect(got).toMatchObject({
      started: 1,
      stereoPanners: 1,
      sourceFeedsGain: false,
      playing: true,
      listenerForwardZ: -1,
    });
    expect(got["pan"]).toBeCloseTo(0.25, 5);
    expect(afterDespawn).toEqual({ stops: 1, playing: false });
  });

  it("on: a spatial sound with an explicit position outside an actor is panned", async () => {
    expect(await positionedSound()).toEqual({ stereoPanners: 1, started: 1 });
  });

  it("on: the plugin holds the engine:render listener; unuse removes every listener", async () => {
    // Pause, resume and render. The off run holds one less.
    expect(await pluginListeners()).toEqual({ installed: 3, afterUnuse: 0 });
  });

  it("plugin option spatial false: an actor sound plays unpanned, an actor call with spatial: true pans", async () => {
    const { engine, context } = await openRealWorld({
      camera: orthographic(0),
      audio: { spatial: false },
    });
    (await spawnEmitter(engine, new FakeBuffer())).handle.play();
    const plain = context.stereoPanners.length;
    (await spawnEmitter(engine, new FakeBuffer(), { spatial: true })).handle.play();
    expect({ plain, optIn: context.stereoPanners.length, started: context.sources.length }).toEqual(
      {
        plain: 0,
        optIn: 1,
        started: 2,
      },
    );
  });
});
