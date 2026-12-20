// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { useSound } from "../src/index.js";
import { FakeBuffer, FakeGain } from "./support/fake-audio.js";
import type { FakeContext, FakeSource } from "./support/fake-audio.js";
import { disposeRealWorlds, openRealWorld } from "./support/real-engine.js";

afterEach(disposeRealWorlds);
// The tab is visible again for the next test.
afterEach(() => setHidden(false));

/** Sets `document.hidden` and fires `visibilitychange`. */
function setHidden(hidden: boolean): void {
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => (hidden ? "hidden" : "visible"),
  });
  document.dispatchEvent(new Event("visibilitychange"));
}

/** Live sources of `buffer` whose playhead moves and that are heard. */
function playing(context: FakeContext, buffer: AudioBuffer): number {
  const heard = (s: FakeSource): boolean => {
    const node = s.connections[0];
    return node instanceof FakeGain && node.gain.value > 0 && s.playbackRate.value > 0;
  };
  return context.sources.filter((s) => s.buffer === buffer && s.stops === 0 && heard(s)).length;
}

describe("hidden-tab hold (real WASM, happy-dom)", () => {
  it("pauseOnHidden false, hold hidden: a sound played while the tab is hidden starts frozen and plays once visible", async () => {
    const world = await openRealWorld({
      audio: { pauseOnHidden: false, buses: { music: {}, sfx: {} } },
    });
    const { engine, context } = world;
    const music = new FakeBuffer();
    const sfx = new FakeBuffer();
    engine.run(() => useSound(music, { bus: "music", loop: true })).play();
    await world.advance(1);
    // The browser bootstrap turns a hidden tab into this hold (holdWhenHidden). Tests may not import
    // the bootstrap, so the test makes the same hold and fires the same DOM event.
    setHidden(true);
    const release = engine.time.holdSimulation("hidden");
    engine.run(() => useSound(sfx, { bus: "sfx", loop: true })).play();
    const hidden = {
      reasons: [...engine.time.simulationHoldReasons],
      music: playing(context, music),
      sfx: playing(context, sfx),
      suspend: context.suspendCalls,
    };
    setHidden(false);
    release();
    await world.advance(1);
    expect({ hidden, visible: playing(context, sfx), nodes: context.sources.length }).toEqual({
      hidden: { reasons: ["hidden"], music: 1, sfx: 0, suspend: 0 },
      visible: 1,
      nodes: 2,
    });
  });
});
