import type { GwenEngine } from "#gwen/core";
import { defineActor, definePrefab, useActor } from "#gwen/actor";
import { defineScene, onEnter, useScenes } from "#gwen/scene";
import type { SceneFactory } from "#gwen/scene";
import { startScenes } from "@gwenjs/core/testing";
import { afterEach, describe, expect, it } from "vitest";
import { useSound } from "../src/index.js";
import type { SoundHandle } from "../src/index.js";
import { FakeBuffer } from "./support/fake-audio.js";
import type { FakeContext } from "./support/fake-audio.js";
import { disposeRealWorlds, openRealWorld } from "./support/real-engine.js";

afterEach(disposeRealWorlds);

let seq = 0;
/** Scene and actor names are unique per test: no definition leaks from one test into the next. */
const uid = (base: string): string => `${base}-${(seq += 1)}`;

/** AUD-INV counting rule: a looping source of `buffer` started once and not stopped. */
const loops = (context: FakeContext, buffer: AudioBuffer): number =>
  context.sources.filter((s) => s.buffer === buffer && s.loop && s.starts === 1 && s.stops === 0)
    .length;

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

/** `rounds` times: push House over the kept Town, then back() to Town. Returns the loops after each back(). */
async function roundTrips(
  engine: GwenEngine,
  house: string,
  rounds: number,
  count: () => number,
): Promise<number[]> {
  const scenes = engine.run(() => useScenes());
  const after: number[] = [];
  for (let round = 0; round < rounds; round += 1) {
    await scenes.push(house);
    await scenes.back();
    after.push(count());
  }
  return after;
}

/** A Town (`keepAlive`) whose `onEnter` spawns a music actor; `guard` decides on `fresh`. */
async function townWithMusicActor(guard: (fresh: boolean) => boolean) {
  const world = await openRealWorld();
  const buffer = new FakeBuffer();
  const Music = defineActor(uid("music"), definePrefab([]), () => {
    useSound(buffer, { loop: true, spatial: false }).play();
  });
  await world.engine.use(Music.plugin);
  const Town = defineScene(
    uid("town"),
    () => {
      const music = useActor(Music);
      // `info` is optional in the core type: `{ fresh }` destructured does not typecheck.
      onEnter((_params, info) => {
        if (guard(info?.fresh === true)) music.spawn();
      });
    },
    { keepAlive: true },
  );
  const House = defineScene(uid("house"), () => {});
  await start(world.engine, [Town, House]);
  return { ...world, buffer, house: House.sceneName };
}

describe("AUD-INV: music loops after back() to a keepAlive scene (real WASM)", () => {
  it("reproduction: onEnter spawns the music actor without checking fresh -> 2 loops after 1 round trip, 4 after 3", async () => {
    const { engine, context, buffer, house } = await townWithMusicActor(() => true);
    expect(loops(context, buffer)).toBe(1);
    const after = await roundTrips(engine, house, 3, () => loops(context, buffer));
    // The actor of the first entry sleeps with Town and wakes with it; each wake spawns one more.
    expect(after).toEqual([2, 3, 4]);
  });

  it("pattern: if (info?.fresh) music.spawn() in onEnter -> 1 loop after 1 and after 3 round trips", async () => {
    const { engine, context, buffer, house } = await townWithMusicActor((fresh) => fresh);
    expect(loops(context, buffer)).toBe(1);
    const after = await roundTrips(engine, house, 3, () => loops(context, buffer));
    expect(after).toEqual([1, 1, 1]);
  });

  it("a track started outside any scope before the scenes start: 1 loop across push/back, stopped at teardown", async () => {
    const { engine, context } = await openRealWorld();
    const buffer = new FakeBuffer();
    const handle = engine.run(() => useSound(buffer, { loop: true }));
    handle.play();
    const Town = defineScene(uid("town"), () => {}, { keepAlive: true });
    const House = defineScene(uid("house"), () => {});
    await start(engine, [Town, House]);
    const after = await roundTrips(engine, House.sceneName, 3, () => loops(context, buffer));
    expect({ after, sources: context.sources.length }).toEqual({ after: [1, 1, 1], sources: 1 });
    await engine.stop();
    expect(context.sources.map((s) => [s.starts, s.stops])).toEqual([[1, 1]]);
  });

  it("a track of the scene factory, frozen at sleep and played again by onEnter at the wake (fresh: false): 1 loop on the same node", async () => {
    const { engine, context } = await openRealWorld();
    const buffer = new FakeBuffer();
    let music: SoundHandle | undefined;
    const enters: boolean[] = [];
    const Town = defineScene(
      uid("town"),
      () => {
        music = useSound(buffer, { loop: true });
        onEnter((_params, info) => {
          enters.push(info?.fresh === true);
          music?.play();
        });
      },
      { keepAlive: true },
    );
    const House = defineScene(uid("house"), () => {});
    await start(engine, [Town, House]);
    const [node] = context.sources;
    const after = await roundTrips(engine, House.sceneName, 3, () => loops(context, buffer));
    expect({
      enters,
      after,
      sources: context.sources.length,
      same: context.sources[0] === node,
    }).toEqual({ enters: [true, false, false, false], after: [1, 1, 1], sources: 1, same: true });
  });

  it("a track made in onEnter itself (the entry scope, core T16): stopped at the sleep, one new at the wake -> 1 loop", async () => {
    const { engine, context } = await openRealWorld();
    const buffer = new FakeBuffer();
    const Town = defineScene(
      uid("town"),
      () => {
        onEnter(() => useSound(buffer, { loop: true }).play());
      },
      { keepAlive: true },
    );
    const House = defineScene(uid("house"), () => {});
    await start(engine, [Town, House]);
    const after = await roundTrips(engine, House.sceneName, 3, () => loops(context, buffer));
    expect({ after, stopped: context.sources.filter((s) => s.stops === 1).length }).toEqual({
      after: [1, 1, 1],
      stopped: 3,
    });
  });
});
