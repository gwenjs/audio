// Runs in the project of vitest.wasm.config.ts that defines `__GWEN_AUDIO_SPATIAL__` as false.
import { afterEach, describe, expect, it } from "vitest";
import { disposeRealWorlds } from "./support/real-engine.js";
import { actorSoundAt100, pluginListeners, positionedSound } from "./support/spatial-flag.js";

afterEach(disposeRealWorlds);

describe("module flag audioSpatial off (real WASM)", () => {
  it("SP-1 off: the same actor sound plays unpanned through its gain: 0 stereo panner, started 1, playing; despawn stops 1", async () => {
    const { got, afterDespawn } = await actorSoundAt100();
    expect(got).toEqual({
      started: 1,
      stereoPanners: 0,
      pan: null,
      sourceFeedsGain: true,
      playing: true,
      listenerForwardZ: 0,
    });
    expect(afterDespawn).toEqual({ stops: 1, playing: false });
  });

  it("off: a spatial sound with an explicit position plays unpanned", async () => {
    expect(await positionedSound()).toEqual({ stereoPanners: 0, started: 1 });
  });

  it("off: the plugin registers 0 engine:render listener; unuse removes every listener", async () => {
    // Pause and resume only: the on run holds 3 with the render listener.
    expect(await pluginListeners()).toEqual({ installed: 2, afterUnuse: 0 });
  });
});
