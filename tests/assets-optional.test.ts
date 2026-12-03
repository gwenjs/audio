import { afterEach, describe, expect, it } from "vitest";
import { useSound } from "../src/index.js";
import type { SoundHandle, SoundSource } from "../src/index.js";
import { FakeBuffer, FakeContext } from "./support/fake-audio.js";
import { openAudio, releaseEngines } from "./support/audio.js";
import type { AudioHarness } from "./support/audio.js";
import { assetsHost, audioRef, FakeAssets } from "./support/assets.js";

afterEach(releaseEngines);

function sound(harness: AudioHarness, source: SoundSource): SoundHandle {
  return harness.engine.run(() => useSound(source, { spatial: false }));
}

describe("assets are optional", () => {
  it("without an assets provider the plugin installs and useSound(buffer) plays", async () => {
    const context = new FakeContext("running");
    const harness = await openAudio({ context: () => context });
    expect(harness.engine.tryInject("assets")).toBeUndefined();
    const buffer = new FakeBuffer();
    sound(harness, buffer).play();
    expect(context.sources.map((source) => source.starts)).toEqual([1]);
    expect(context.sources[0]?.buffer).toBe(buffer);
    expect(harness.errors).toEqual([]);
  });

  it("with a provider useSound(ref) reads the buffer through AssetsService.get", async () => {
    const context = new FakeContext("running");
    const harness = await openAudio({ context: () => context });
    const assets = new FakeAssets();
    const ref = audioRef("jump");
    const buffer = new FakeBuffer();
    assets.load(ref, buffer);
    await harness.engine.use(assetsHost(assets));
    sound(harness, ref).play();
    expect(context.sources.map((source) => source.starts)).toEqual([1]);
    expect(context.sources[0]?.buffer).toBe(buffer);
    expect(assets.gets).toBe(1);
    expect(harness.errors).toEqual([]);
  });

  it("play() on an AssetRef without a provider emits AUDIO:ASSET_NOT_LOADED once and does not throw", async () => {
    const context = new FakeContext("running");
    const harness = await openAudio({ context: () => context });
    const handle = sound(harness, audioRef("jump"));
    expect(() => handle.play()).not.toThrow();
    expect(harness.errors.map((error) => [error.level, error.code])).toEqual([
      ["warning", "AUDIO:ASSET_NOT_LOADED"],
    ]);
    expect(context.sources).toHaveLength(0);
    expect(handle.playing).toBe(false);
  });

  it("play() on a ref the provider has not loaded emits AUDIO:ASSET_NOT_LOADED and plays nothing", async () => {
    const context = new FakeContext("running");
    const harness = await openAudio({ context: () => context });
    const assets = new FakeAssets();
    await harness.engine.use(assetsHost(assets));
    const handle = sound(harness, audioRef("never-registered"));
    expect(() => handle.play()).not.toThrow();
    expect(harness.errors.map((error) => [error.level, error.code])).toEqual([
      ["warning", "AUDIO:ASSET_NOT_LOADED"],
    ]);
    expect(context.sources).toHaveLength(0);
    expect(assets.gets).toBe(0);
  });

  it("a provider installed later is used by the next useSound(ref)", async () => {
    const context = new FakeContext("running");
    const harness = await openAudio({ context: () => context });
    const ref = audioRef("late");
    sound(harness, ref).play();
    expect(harness.errors.map((error) => error.code)).toEqual(["AUDIO:ASSET_NOT_LOADED"]);
    const assets = new FakeAssets();
    assets.load(ref, new FakeBuffer());
    await harness.engine.use(assetsHost(assets));
    sound(harness, ref).play();
    expect(context.sources.map((source) => source.starts)).toEqual([1]);
    expect(harness.errors).toHaveLength(1);
  });

  it("a provider installed after useSound is used by the next play() of the same handle", async () => {
    const context = new FakeContext("running");
    const harness = await openAudio({ context: () => context });
    const ref = audioRef("same-handle");
    const handle = sound(harness, ref);
    handle.play();
    expect(harness.errors.map((error) => error.code)).toEqual(["AUDIO:ASSET_NOT_LOADED"]);
    const assets = new FakeAssets();
    assets.load(ref, new FakeBuffer());
    await harness.engine.use(assetsHost(assets));
    handle.play();
    expect(context.sources.map((source) => source.starts)).toEqual([1]);
    expect(harness.errors).toHaveLength(1);
  });
});
