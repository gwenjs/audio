import type { GwenEngine } from "#gwen/core";
import { defineActor, definePrefab, useActor } from "#gwen/actor";
import { defineScene, onEnter, useScenes, useSystem } from "#gwen/scene";
import { defineSystem } from "#gwen/system";
import { startScenes } from "@gwenjs/core/testing";
import type { SceneFactory } from "#gwen/scene";
import { afterEach, describe, expect, it } from "vitest";
import { useSound } from "../src/index.js";
import type { SoundHandle } from "../src/index.js";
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

/** Live sources of `buffer` whose playhead moves and that are heard. */
const advancing = (context: FakeContext, buffer: AudioBuffer): number =>
  live(context, buffer).filter((s) => s.playbackRate.value > 0 && gainOf(s) > 0).length;

/** The value of the per-sound gain the source feeds (a non-spatial sound). */
function gainOf(source: FakeSource): number {
  const node = source.connections[0];
  return node instanceof FakeGain ? node.gain.value : -1;
}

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

const nav = (engine: GwenEngine) => engine.run(() => useScenes());

/** Runs `make` and records the code of what it throws: a refused call shows as a value, not a crash. */
function attempt<T>(errors: string[], make: () => T): T | undefined {
  try {
    return make();
  } catch (error) {
    errors.push(error instanceof Error && "code" in error ? String(error.code) : String(error));
    return undefined;
  }
}

describe("a scene owns its sounds (real WASM)", () => {
  it("Forest -> Cave: the ambience played in Forest's onEnter stops, the Cave's own sound plays alone", async () => {
    const { engine, context } = await openRealWorld();
    const forest = new FakeBuffer();
    const cave = new FakeBuffer();
    const Forest = defineScene(uid("forest"), () => {
      onEnter(() => useSound(forest, { loop: true }).play());
    });
    const Cave = defineScene(uid("cave"), () => {
      onEnter(() => useSound(cave, { loop: true }).play());
    });
    await start(engine, [Forest, Cave]);
    expect(live(context, forest)).toHaveLength(1);
    await nav(engine).replace(Cave.sceneName);
    expect({
      forestInCave: live(context, forest).length,
      cave: live(context, cave).length,
    }).toEqual({ forestInCave: 0, cave: 1 });
  });

  it("useSound(buffer, { loop: true }).play() in a scene factory: started 1, stopped 0 while the scene lives, stopped 1 when it is left", async () => {
    const { engine, context } = await openRealWorld();
    const buffer = new FakeBuffer();
    const errors: string[] = [];
    const A = defineScene(uid("factory"), () => {
      attempt(errors, () => useSound(buffer, { loop: true }))?.play();
    });
    const B = defineScene(uid("next"), () => {});
    await start(engine, [A, B]);
    const ofA = (): number[][] =>
      context.sources.filter((s) => s.buffer === buffer).map((s) => [s.starts, s.stops]);
    expect({ errors, sources: ofA() }).toEqual({ errors: [], sources: [[1, 0]] });
    await nav(engine).replace(B.sceneName);
    expect(ofA()).toEqual([[1, 1]]);
  });

  it("a sound played by a system of the scene stops when the scene is left", async () => {
    const { engine, context } = await openRealWorld();
    const buffer = new FakeBuffer();
    const Ambience = defineSystem(uid("ambience"), () => {
      useSound(buffer, { loop: true }).play();
    });
    const A = defineScene(uid("with-system"), () => {
      useSystem(Ambience());
    });
    const B = defineScene(uid("next"), () => {});
    await start(engine, [A, B]);
    expect(live(context, buffer)).toHaveLength(1);
    await nav(engine).replace(B.sceneName);
    expect(live(context, buffer)).toHaveLength(0);
  });

  it("a sound played by an actor spawned in the scene stops when the scene is left", async () => {
    const { engine, context } = await openRealWorld();
    const buffer = new FakeBuffer();
    const Torch = defineActor(uid("torch"), definePrefab([]), () => {
      useSound(buffer, { loop: true, spatial: false }).play();
    });
    await engine.use(Torch.plugin);
    const A = defineScene(uid("with-actor"), () => {
      onEnter(() => {
        useActor(Torch).spawn();
      });
    });
    const B = defineScene(uid("next"), () => {});
    await start(engine, [A, B]);
    expect(live(context, buffer)).toHaveLength(1);
    await nav(engine).replace(B.sceneName);
    expect(live(context, buffer)).toHaveLength(0);
  });

  it("a sound played outside any scope plays across a scene change and stops at plugin teardown", async () => {
    const { engine, context } = await openRealWorld();
    const buffer = new FakeBuffer();
    const A = defineScene(uid("a"), () => {});
    const B = defineScene(uid("b"), () => {});
    await start(engine, [A, B]);
    const handle = engine.run(() => useSound(buffer, { loop: true }));
    handle.play();
    await nav(engine).replace(B.sceneName);
    expect(context.sources.map((s) => [s.starts, s.stops])).toEqual([[1, 0]]);
    await engine.stop();
    expect(context.sources.map((s) => [s.starts, s.stops])).toEqual([[1, 1]]);
    expect(handle.playing).toBe(false);
  });
});

describe("a sleeping keepAlive scene freezes its sounds (real WASM)", () => {
  it("core dormancy alone: 0 voice of the sleeping scene advances (decision 15)", async () => {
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
    expect(advancing(context, buffer)).toBe(1);
    await nav(engine).push(House.sceneName);
    // The measurement of decision 15: a sound is not an entity, so dormancy alone freezes nothing.
    expect(advancing(context, buffer)).toBe(0);
  });

  it("Town -> House -> back(): the same source node plays again, one music source, two round trips", async () => {
    const { engine, context } = await openRealWorld();
    const buffer = new FakeBuffer();
    const errors: string[] = [];
    let music: SoundHandle | undefined;
    const Town = defineScene(
      uid("town"),
      () => {
        music = attempt(errors, () => useSound(buffer, { loop: true, volume: 0.5 }));
        onEnter(() => music?.play());
      },
      { keepAlive: true },
    );
    const House = defineScene(uid("house"), () => {});
    await start(engine, [Town, House]);
    expect({ errors, sources: context.sources.length }).toEqual({ errors: [], sources: 1 });
    const [node] = context.sources;
    for (let round = 0; round < 2; round += 1) {
      await nav(engine).push(House.sceneName);
      expect(node?.playbackRate.value).toBe(0);
      expect(node === undefined ? -1 : gainOf(node)).toBe(0);
      expect(advancing(context, buffer)).toBe(0);
      await nav(engine).back();
      expect({
        sources: context.sources.length,
        same: context.sources[0] === node,
        rate: node?.playbackRate.value,
        gain: node === undefined ? -1 : gainOf(node),
        live: live(context, buffer).length,
      }).toEqual({ sources: 1, same: true, rate: 1, gain: 0.5, live: 1 });
    }
  });

  it("a sound of the sleeping scene started while it sleeps starts frozen and plays at the wake", async () => {
    const { engine, context } = await openRealWorld();
    const buffer = new FakeBuffer();
    const errors: string[] = [];
    let late: SoundHandle | undefined;
    const Town = defineScene(
      uid("town"),
      () => {
        late = attempt(errors, () => useSound(buffer, { loop: true }));
      },
      { keepAlive: true },
    );
    const House = defineScene(uid("house"), () => {});
    await start(engine, [Town, House]);
    await nav(engine).push(House.sceneName);
    late?.play();
    expect({
      errors,
      live: live(context, buffer).length,
      advancing: advancing(context, buffer),
    }).toEqual({
      errors: [],
      live: 1,
      advancing: 0,
    });
    await nav(engine).back();
    expect({ sources: context.sources.length, advancing: advancing(context, buffer) }).toEqual({
      sources: 1,
      advancing: 1,
    });
  });
});
