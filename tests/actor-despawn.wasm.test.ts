import { defineActor, definePrefab, useActor, useTransform } from "@gwenjs/core/actor";
import { afterEach, describe, expect, it } from "vitest";
import { useSound } from "../src/index.js";
import type { SoundHandle } from "../src/index.js";
import { audioRef } from "./support/assets.js";
import { FakeBuffer } from "./support/fake-audio.js";
import { disposeRealWorlds, openRealWorld } from "./support/real-engine.js";
import { spawnEmitter } from "./support/world.js";

afterEach(disposeRealWorlds);

describe("actor sounds on a real WASM engine", () => {
  it("an actor's sound on a raw AudioBuffer stops when the actor is despawned", async () => {
    const { engine, context } = await openRealWorld();
    const emitter = await spawnEmitter(engine, new FakeBuffer());
    emitter.handle.play();
    expect(context.sources.map((source) => source.starts)).toEqual([1]);
    expect(emitter.handle.playing).toBe(true);
    emitter.despawn();
    expect(context.sources.map((source) => source.stops)).toEqual([1]);
    expect(emitter.handle.playing).toBe(false);
  });

  it("an actor's sound on an AssetRef served by the assets contract fake stops when the actor is despawned", async () => {
    const { engine, context, assets } = await openRealWorld();
    const ref = audioRef("boom");
    const buffer = new FakeBuffer();
    assets.load(ref, buffer);
    const emitter = await spawnEmitter(engine, ref);
    emitter.handle.play();
    expect(context.sources.map((source) => source.starts)).toEqual([1]);
    expect(context.sources[0]?.buffer).toBe(buffer);
    expect(assets.gets).toBe(1);
    emitter.despawn();
    expect(context.sources.map((source) => source.stops)).toEqual([1]);
    expect(emitter.handle.playing).toBe(false);
  });

  it("despawning one of two actors of the same prefab stops only its own sound", async () => {
    const { engine, context } = await openRealWorld();
    const sounds: SoundHandle[] = [];
    const Twin = defineActor("sound-twin", definePrefab([]), () => {
      useTransform().setPosition(0, 0);
      sounds.push(useSound(new FakeBuffer(), { spatial: false }));
    });
    await engine.use(Twin.plugin);
    const actors = engine.run(() => useActor(Twin));
    const first = actors.spawn();
    const second = actors.spawn();
    expect(sounds).toHaveLength(2);
    sounds[0]?.play();
    sounds[1]?.play();
    expect(context.sources.map((source) => source.starts)).toEqual([1, 1]);
    actors.despawn(first);
    expect(context.sources.map((source) => source.stops)).toEqual([1, 0]);
    expect(sounds.map((sound) => sound.playing)).toEqual([false, true]);
    actors.despawn(second);
    expect(context.sources.map((source) => source.stops)).toEqual([1, 1]);
    expect(sounds.map((sound) => sound.playing)).toEqual([false, false]);
  });

  it("engine.stop() leaves zero engine:render listeners, no live source and a closed context", async () => {
    const { engine, context, baseline } = await openRealWorld();
    const probe = [`PROBE baseline=${baseline}`, `afterAudio=${engine.getStats().hookListeners}`];
    const emitter = await spawnEmitter(engine, new FakeBuffer());
    probe.push(`afterActor=${engine.getStats().hookListeners}`);
    const scopeless = engine.run(() => useSound(new FakeBuffer(), { spatial: false }));
    emitter.handle.play();
    scopeless.play();
    expect(context.sources.map((source) => source.starts)).toEqual([1, 1]);
    expect(engine.getStats().hookListeners).toBeGreaterThan(baseline);
    probe.push(`afterSounds=${engine.getStats().hookListeners}`);
    await engine.stop();
    probe.push(`afterStop=${engine.getStats().hookListeners}`);
    console.log(probe.join(" "));
    expect(context.sources.map((source) => source.stops >= 1)).toEqual([true, true]);
    expect(scopeless.playing).toBe(false);
    expect(context.closeCalls).toBe(1);
    expect(engine.getStats().hookListeners).toBeLessThanOrEqual(baseline);
  });
});
