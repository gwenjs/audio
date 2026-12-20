import type { GwenEngine } from "#gwen/core";
import { defineScene, onEnter, useScenes } from "#gwen/scene";
import { startScenes } from "@gwenjs/core/testing";
import type { SceneFactory } from "#gwen/scene";
import { afterEach, describe, expect, it } from "vitest";
import { useSound } from "../src/index.js";
import type { AudioOptions, SoundHandle, SoundOptions } from "../src/index.js";
import { FakeBuffer, FakeGain } from "./support/fake-audio.js";
import type { FakeContext, FakeSource } from "./support/fake-audio.js";
import { disposeRealWorlds, openRealWorld } from "./support/real-engine.js";

afterEach(disposeRealWorlds);

let seq = 0;
/** Scene names are unique per test: no definition leaks from one test into the next. */
const uid = (base: string): string => `${base}-${(seq += 1)}`;

/** Sources of `buffer` started and not stopped. */
const live = (context: FakeContext, buffer: AudioBuffer): FakeSource[] =>
  context.sources.filter((s) => s.buffer === buffer && s.starts > 0 && s.stops === 0);

/** The value of the per-sound gain the source feeds (a non-spatial sound). */
function gainOf(source: FakeSource): number {
  const node = source.connections[0];
  return node instanceof FakeGain ? node.gain.value : -1;
}

/** Live sources of `buffer` whose playhead moves and that are heard: the playing count. */
const playing = (context: FakeContext, buffer: AudioBuffer): number =>
  live(context, buffer).filter((s) => s.playbackRate.value > 0 && gainOf(s) > 0).length;

const nav = (engine: GwenEngine) => engine.run(() => useScenes());

/** Registers `scenes` and enters the first one through the public test entry. */
async function start(engine: GwenEngine, scenes: SceneFactory[]): Promise<void> {
  const [main] = scenes;
  await startScenes(
    engine,
    (registry) => {
      for (const scene of scenes) registry.register(scene);
    },
    main?.sceneName,
  );
}

interface PauseMenu {
  engine: GwenEngine;
  context: FakeContext;
  music: FakeBuffer;
  sfx: FakeBuffer;
  click: FakeBuffer;
  /** Pushes the modal pause menu and clicks its button. */
  open(): Promise<void>;
  /** Closes the menu with `back()`. */
  close(): Promise<void>;
}

/**
 * A Level scene plays music on bus `music` and a looping engine sound on bus `sfx` (or on the
 * buses `musicBus` / `sfxBus`). A modal Pause scene owns a click sound on bus `sfx` (the same bus
 * as the game sfx: the owner decides, not the bus).
 */
async function pauseMenu(
  audio: AudioOptions,
  sounds: { music?: SoundOptions; sfx?: SoundOptions } = {},
): Promise<PauseMenu> {
  const { engine, context } = await openRealWorld({ audio });
  const music = new FakeBuffer();
  const sfx = new FakeBuffer();
  const click = new FakeBuffer();
  let button: SoundHandle | undefined;
  const Level = defineScene(uid("level"), () => {
    onEnter(() => {
      useSound(music, { loop: true, bus: "music", ...sounds.music }).play();
      useSound(sfx, { loop: true, bus: "sfx", ...sounds.sfx }).play();
    });
  });
  const Pause = defineScene(
    uid("pause"),
    () => {
      button = useSound(click, { bus: audio.buses?.sfx === undefined ? "master" : "sfx" });
    },
    { overlay: "modal" },
  );
  await start(engine, [Level, Pause]);
  return {
    engine,
    context,
    music,
    sfx,
    click,
    async open() {
      await nav(engine).push(Pause.sceneName);
      button?.play();
    },
    async close() {
      await nav(engine).back();
    },
  };
}

describe("engine pause freezes game sounds; music and ui buses keep playing (real WASM)", () => {
  it("nothing written, buses music and sfx, modal pause menu: music 1, sfx 0, menu click 1", async () => {
    const menu = await pauseMenu({ buses: { music: {}, sfx: {} } });
    const before = {
      music: playing(menu.context, menu.music),
      sfx: playing(menu.context, menu.sfx),
    };
    await menu.open();
    expect({
      before,
      paused: menu.engine.time.simulationPaused,
      music: playing(menu.context, menu.music),
      sfx: playing(menu.context, menu.sfx),
      sfxLive: live(menu.context, menu.sfx).length,
      click: playing(menu.context, menu.click),
    }).toEqual({
      before: { music: 1, sfx: 1 },
      paused: true,
      music: 1,
      sfx: 0,
      sfxLive: 1,
      click: 1,
    });
  });

  it("zero buses declared: music and sfx play on master and freeze, the menu click plays", async () => {
    const menu = await pauseMenu({}, { music: { bus: "master" }, sfx: { bus: "master" } });
    await menu.open();
    expect({
      music: playing(menu.context, menu.music),
      sfx: playing(menu.context, menu.sfx),
      click: playing(menu.context, menu.click),
    }).toEqual({ music: 0, sfx: 0, click: 1 });
  });

  it("a hold by holdSimulation('game') instead of a modal: music 1, sfx 0", async () => {
    const menu = await pauseMenu({ buses: { music: {}, sfx: {} } });
    const release = menu.engine.time.holdSimulation("game");
    try {
      expect({
        music: playing(menu.context, menu.music),
        sfx: playing(menu.context, menu.sfx),
      }).toEqual({ music: 1, sfx: 0 });
    } finally {
      release();
    }
  });

  it("a frozen sound resumes at the same position on the same node after engine:resume", async () => {
    const menu = await pauseMenu({ buses: { music: {}, sfx: {} } });
    const [node] = live(menu.context, menu.sfx);
    await menu.open();
    const frozen = node === undefined ? [] : [node.playbackRate.value, gainOf(node)];
    await menu.close();
    expect({
      frozen,
      paused: menu.engine.time.simulationPaused,
      nodes: menu.context.sources.filter((s) => s.buffer === menu.sfx).length,
      same: live(menu.context, menu.sfx)[0] === node,
      starts: node?.starts,
      rate: node?.playbackRate.value,
      gain: node === undefined ? -1 : gainOf(node),
    }).toEqual({
      frozen: [0, 0],
      paused: false,
      nodes: 1,
      same: true,
      starts: 1,
      rate: 1,
      gain: 1,
    });
  });

  it("two holds stacked: the sound resumes only when both are released", async () => {
    const menu = await pauseMenu({ buses: { music: {}, sfx: {} } });
    const first = menu.engine.time.holdSimulation("game");
    const second = menu.engine.time.holdSimulation("cutscene");
    first();
    const oneLeft = playing(menu.context, menu.sfx);
    second();
    expect({ oneLeft, released: playing(menu.context, menu.sfx) }).toEqual({
      oneLeft: 0,
      released: 1,
    });
  });

  it("buses.music.ignorePause false: music 0 under the pause", async () => {
    const menu = await pauseMenu({ buses: { music: { ignorePause: false }, sfx: {} } });
    await menu.open();
    expect({
      music: playing(menu.context, menu.music),
      sfx: playing(menu.context, menu.sfx),
      click: playing(menu.context, menu.click),
    }).toEqual({ music: 0, sfx: 0, click: 1 });
  });

  it("useSound ignorePause wins over the bus: true plays on sfx, false freezes on music", async () => {
    const menu = await pauseMenu(
      { buses: { music: {}, sfx: {} } },
      { music: { ignorePause: false }, sfx: { ignorePause: true } },
    );
    await menu.open();
    expect({
      music: playing(menu.context, menu.music),
      sfx: playing(menu.context, menu.sfx),
    }).toEqual({ music: 0, sfx: 1 });
  });

  it("a sound played while the simulation is held starts frozen and plays at engine:resume", async () => {
    const { engine, context } = await openRealWorld({ audio: { buses: { sfx: {} } } });
    const buffer = new FakeBuffer();
    const sound = engine.run(() => useSound(buffer, { bus: "sfx", loop: true }));
    const release = engine.time.holdSimulation("game");
    sound.play();
    const held = { live: live(context, buffer).length, playing: playing(context, buffer) };
    release();
    expect({ held, released: playing(context, buffer), nodes: context.sources.length }).toEqual({
      held: { live: 1, playing: 0 },
      released: 1,
      nodes: 1,
    });
  });

  it("two engines do not share a pause: a hold on one leaves the other playing", async () => {
    const one = await openRealWorld({ audio: { buses: { sfx: {} } } });
    const two = await openRealWorld({ audio: { buses: { sfx: {} } } });
    const buffer = new FakeBuffer();
    one.engine.run(() => useSound(buffer, { bus: "sfx", loop: true })).play();
    two.engine.run(() => useSound(buffer, { bus: "sfx", loop: true })).play();
    const release = one.engine.time.holdSimulation("game");
    try {
      expect({ one: playing(one.context, buffer), two: playing(two.context, buffer) }).toEqual({
        one: 0,
        two: 1,
      });
    } finally {
      release();
    }
  });
});
