import type { GwenEngine } from "#gwen/core";
import { defineScene, useScenes } from "#gwen/scene";
import { startScenes } from "@gwenjs/core/testing";
import { afterEach, describe, expect, it } from "vitest";
import { useSound } from "../src/index.js";
import type { AudioOptions, SoundHandle, SoundOptions } from "../src/index.js";
import { FakeBuffer } from "./support/fake-audio.js";
import type { FakeContext } from "./support/fake-audio.js";
import { disposeRealWorlds, openRealWorld } from "./support/real-engine.js";

afterEach(disposeRealWorlds);

let seq = 0;
/** Scene names are unique per test: no definition leaks from one test into the next. */
const uid = (base: string): string => `${base}-${(seq += 1)}`;

const BUSES: AudioOptions["buses"] = { music: {}, sfx: {}, slow: { followTimeScale: true } };

/** Plays a looping `buffer` with `options` from the engine context. */
function play(engine: GwenEngine, buffer: AudioBuffer, options: SoundOptions): SoundHandle {
  const handle = engine.run(() => useSound(buffer, { loop: true, ...options }));
  handle.play();
  return handle;
}

/** Playback rate of the live source of `buffer`, or -1 when none is live. */
function rateOf(context: FakeContext, buffer: AudioBuffer): number {
  const source = context.sources.find((s) => s.buffer === buffer && s.starts > 0 && s.stops === 0);
  return source === undefined ? -1 : source.playbackRate.value;
}

/** Hook listeners added since `base` was read. */
const listeners = (engine: GwenEngine, base: number): number =>
  engine.getStats().hookListeners - base;

describe("followTimeScale: the playback rate follows engine.time.timeScale (real WASM)", () => {
  it("option off: rate 1 at scale 0.5, 0, 2 and -1; on per sound, per bus, plugin default: 0.5, 0, 2, 0, then 1", async () => {
    const one = await openRealWorld({ audio: { buses: BUSES } });
    const all = await openRealWorld({ audio: { buses: BUSES, followTimeScale: true } });
    const b = { off: new FakeBuffer(), sound: new FakeBuffer(), bus: new FakeBuffer() };
    const plugin = new FakeBuffer();
    play(one.engine, b.off, { bus: "sfx" });
    play(one.engine, b.sound, { bus: "sfx", followTimeScale: true });
    play(one.engine, b.bus, { bus: "slow" });
    play(all.engine, plugin, { bus: "sfx" });
    const at = (scale: number): Record<string, number> => {
      one.engine.time.timeScale = scale;
      all.engine.time.timeScale = scale;
      return {
        off: rateOf(one.context, b.off),
        sound: rateOf(one.context, b.sound),
        bus: rateOf(one.context, b.bus),
        plugin: rateOf(all.context, plugin),
      };
    };
    const row = (s: number) => ({ off: 1, sound: s, bus: s, plugin: s });
    expect({ half: at(0.5), zero: at(0), two: at(2), negative: at(-1), back: at(1) }).toEqual({
      half: row(0.5),
      zero: row(0),
      two: row(2),
      negative: row(0),
      back: row(1),
    });
  });

  it("a voice started during slow motion starts at 0.5; per-sound false on a following bus stays 1", async () => {
    const { engine, context } = await openRealWorld({ audio: { buses: BUSES } });
    engine.time.timeScale = 0.5;
    const late = new FakeBuffer();
    const optOut = new FakeBuffer();
    play(engine, late, { bus: "sfx", followTimeScale: true });
    play(engine, optOut, { bus: "slow", followTimeScale: false });
    expect({ late: rateOf(context, late), optOut: rateOf(context, optOut) }).toEqual({
      late: 0.5,
      optOut: 1,
    });
  });

  it("hold at 0.5 then resume: 0.5, 0, 0.5; scale 2 set under the hold plays at 2 at resume", async () => {
    const { engine, context } = await openRealWorld({ audio: { buses: BUSES } });
    const follow = new FakeBuffer();
    play(engine, follow, { bus: "sfx", followTimeScale: true });
    engine.time.timeScale = 0.5;
    const slow = rateOf(context, follow);
    const release = engine.time.holdSimulation("game");
    const held = rateOf(context, follow);
    release();
    const resumed = rateOf(context, follow);
    const again = engine.time.holdSimulation("game");
    engine.time.timeScale = 2;
    const heldAtTwo = rateOf(context, follow);
    again();
    expect({ slow, held, resumed, heldAtTwo, resumedAtTwo: rateOf(context, follow) }).toEqual({
      slow: 0.5,
      held: 0,
      resumed: 0.5,
      heldAtTwo: 0,
      resumedAtTwo: 2,
    });
  });

  it("two holds stacked at scale 0.5: rate 0 until both are released, then 0.5", async () => {
    const { engine, context } = await openRealWorld({ audio: { buses: BUSES } });
    const follow = new FakeBuffer();
    play(engine, follow, { bus: "slow" });
    engine.time.timeScale = 0.5;
    const first = engine.time.holdSimulation("game");
    const second = engine.time.holdSimulation("cutscene");
    first();
    const oneLeft = rateOf(context, follow);
    second();
    expect({ oneLeft, released: rateOf(context, follow) }).toEqual({ oneLeft: 0, released: 0.5 });
  });

  it("a sound of a modal overlay scene ignores the bus and plugin default; per-sound true wins", async () => {
    const { engine, context } = await openRealWorld({
      audio: { buses: BUSES, followTimeScale: true },
    });
    const click = new FakeBuffer();
    const onBus = new FakeBuffer();
    const forced = new FakeBuffer();
    const handles: SoundHandle[] = [];
    const Game = defineScene(uid("game"), () => {});
    const Menu = defineScene(
      uid("menu"),
      () => {
        handles.push(useSound(click, { bus: "sfx", loop: true }));
        handles.push(useSound(onBus, { bus: "slow", loop: true }));
        handles.push(useSound(forced, { bus: "sfx", loop: true, followTimeScale: true }));
      },
      { overlay: "modal" },
    );
    await startScenes(
      engine,
      (registry) => {
        registry.register(Game);
        registry.register(Menu);
      },
      Game.sceneName,
    );
    await engine.run(() => useScenes()).push(Menu.sceneName);
    for (const handle of handles) handle.play();
    engine.time.timeScale = 0.5;
    expect({
      click: rateOf(context, click),
      onBus: rateOf(context, onBus),
      forced: rateOf(context, forced),
    }).toEqual({ click: 1, onBus: 1, forced: 0.5 });
  });

  it("one engine:timescale listener per engine, none until a voice follows; unuse removes it", async () => {
    const one = await openRealWorld({ audio: { buses: BUSES } });
    const two = await openRealWorld({ audio: { buses: BUSES } });
    const base = one.engine.getStats().hookListeners;
    const baseTwo = two.engine.getStats().hookListeners;
    play(one.engine, new FakeBuffer(), { bus: "sfx" });
    const noFollower = listeners(one.engine, base);
    play(one.engine, new FakeBuffer(), { bus: "sfx", followTimeScale: true });
    play(one.engine, new FakeBuffer(), { bus: "slow" });
    const twoFollowers = listeners(one.engine, base);
    const other = listeners(two.engine, baseTwo);
    await one.engine.unuse("@gwenjs/audio");
    expect({
      noFollower,
      twoFollowers,
      other,
      afterUnuse: one.engine.getStats().hookListeners - one.baseline,
    }).toEqual({ noFollower: 0, twoFollowers: 1, other: 0, afterUnuse: 0 });
  });

  it("two engines do not share a scale: slow motion on one leaves the other at 1", async () => {
    const one = await openRealWorld({ audio: { buses: BUSES } });
    const two = await openRealWorld({ audio: { buses: BUSES } });
    const a = new FakeBuffer();
    const b = new FakeBuffer();
    play(one.engine, a, { bus: "slow" });
    play(two.engine, b, { bus: "slow" });
    one.engine.time.timeScale = 0.5;
    expect({ one: rateOf(one.context, a), two: rateOf(two.context, b) }).toEqual({
      one: 0.5,
      two: 1,
    });
  });
});
