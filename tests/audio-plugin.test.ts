// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { createAudioPlugin } from "../src/index.js";
import { FakeContext } from "./support/fake-audio.js";
import { openAudio, openEngine, releaseEngines, watchListeners } from "./support/audio.js";

afterEach(releaseEngines);

describe("buses", () => {
  it("master and named buses apply volume and mute at runtime", async () => {
    const context = new FakeContext("running");
    const { audio } = await openAudio({ context: () => context, buses: { music: {} } });
    const [master, music] = context.gains;
    expect(context.gains).toHaveLength(2);
    expect(master?.connections).toEqual([context.destination]);
    expect(music?.connections).toEqual([master]);
    audio.setVolume("music", 0.5);
    audio.setVolume("master", 0.25);
    expect([music?.gain.value, master?.gain.value]).toEqual([0.5, 0.25]);
    expect([audio.getVolume("music"), audio.getVolume("master")]).toEqual([0.5, 0.25]);
    audio.setMuted("music", true);
    expect(music?.gain.value).toBe(0);
    expect(audio.getVolume("music")).toBe(0.5);
    audio.setVolume("music", 0.75);
    expect(music?.gain.value).toBe(0);
    audio.setMuted("music", false);
    expect(music?.gain.value).toBe(0.75);
  });

  it("declared buses and masterVolume start at their configured volume and mute", async () => {
    const context = new FakeContext("running");
    const { audio } = await openAudio({
      context: () => context,
      masterVolume: 0.8,
      buses: { music: { volume: 0.4 }, sfx: { volume: 0.9, muted: true } },
    });
    const [master, music, sfx] = context.gains;
    expect([master?.gain.value, music?.gain.value, sfx?.gain.value]).toEqual([0.8, 0.4, 0]);
    expect([audio.getVolume("master"), audio.getVolume("sfx")]).toEqual([0.8, 0.9]);
  });

  it("setVolume clamps to [0,1]", async () => {
    const context = new FakeContext("running");
    const { audio } = await openAudio({ context: () => context, buses: { music: {} } });
    audio.setVolume("music", 7);
    expect(audio.getVolume("music")).toBe(1);
    expect(context.gains[1]?.gain.value).toBe(1);
    audio.setVolume("music", -3);
    expect(audio.getVolume("music")).toBe(0);
    expect(context.gains[1]?.gain.value).toBe(0);
  });

  it("setVolume ignores a value that is not a finite number", async () => {
    const context = new FakeContext("running");
    const { audio, errors } = await openAudio({ context: () => context, buses: { music: {} } });
    audio.setVolume("music", 0.5);
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY]) audio.setVolume("music", value);
    expect(audio.getVolume("music")).toBe(0.5);
    expect(context.gains[1]?.gain.value).toBe(0.5);
    expect(errors).toEqual([]);
  });

  it("an unknown bus warns AUDIO:BUS_UNKNOWN and does not throw", async () => {
    const context = new FakeContext("running");
    const { audio, errors } = await openAudio({ context: () => context });
    audio.setVolume("fx", 0.5);
    audio.setMuted("fx", true);
    expect(audio.getVolume("fx")).toBe(1);
    expect(errors.map((e) => [e.level, e.code, e.source])).toEqual([
      ["warning", "AUDIO:BUS_UNKNOWN", "@gwenjs/audio"],
      ["warning", "AUDIO:BUS_UNKNOWN", "@gwenjs/audio"],
      ["warning", "AUDIO:BUS_UNKNOWN", "@gwenjs/audio"],
    ]);
    expect(errors[0]?.message).toContain('Bus "fx" is not declared.');
    expect(context.gains).toHaveLength(1);
  });
});

describe("install and lifecycle", () => {
  it("the plugin installs with no assets, camera or viewport provider and provides a working service", async () => {
    const context = new FakeContext("suspended");
    const { engine, audio } = await openAudio({ context: () => context });
    expect(engine.tryInject("assets")).toBeUndefined();
    expect(engine.tryInject("cameraManager")).toBeUndefined();
    expect(engine.tryInject("viewportManager")).toBeUndefined();
    expect(audio.state).toBe("locked");
  });

  it("state follows the injected context: running starts running, suspended starts locked", async () => {
    const running = await openAudio({ context: () => new FakeContext("running") });
    const locked = await openAudio({ context: () => new FakeContext("suspended") });
    expect([running.audio.state, locked.audio.state]).toEqual(["running", "locked"]);
  });

  it("teardown closes the context and disconnects every bus", async () => {
    const context = new FakeContext("suspended");
    const { engine } = await openAudio({ context: () => context, buses: { music: {} } });
    expect(context.closeCalls).toBe(0);
    await engine.stop();
    expect(context.closeCalls).toBe(1);
    expect(context.gains.map((gain) => gain.disconnects)).toEqual([1, 1]);
  });

  it("unuse then use again closes the first context and opens a new one", async () => {
    const contexts: FakeContext[] = [];
    const options = {
      context: () => {
        const context = new FakeContext("suspended");
        contexts.push(context);
        return context;
      },
    };
    const engine = await openEngine();
    await engine.use(createAudioPlugin(options));
    await engine.unuse("@gwenjs/audio");
    expect(contexts.map((c) => c.closeCalls)).toEqual([1]);
    await engine.use(createAudioPlugin(options));
    expect(contexts.map((c) => c.closeCalls)).toEqual([1, 0]);
    expect(engine.inject("audio").state).toBe("locked");
  });

  it("teardown removes every DOM listener", async () => {
    const watch = watchListeners();
    try {
      const { engine } = await openAudio({ context: () => new FakeContext("suspended") });
      expect(watch.added.slice().sort()).toEqual(
        ["keydown", "pointerdown", "touchend", "visibilitychange"].sort(),
      );
      expect(watch.removed).toEqual([]);
      await engine.stop();
      expect(watch.removed.slice().sort()).toEqual(watch.added.slice().sort());
    } finally {
      watch.restore();
    }
  });

  it("unuse then use again leaves one live set of listeners", async () => {
    const watch = watchListeners();
    try {
      const options = { context: () => new FakeContext("suspended") };
      const engine = await openEngine();
      await engine.use(createAudioPlugin(options));
      await engine.unuse("@gwenjs/audio");
      expect(watch.removed).toHaveLength(4);
      await engine.use(createAudioPlugin(options));
      expect(watch.added).toHaveLength(8);
      expect(watch.removed).toHaveLength(4);
    } finally {
      watch.restore();
    }
  });

  it("two engines have independent contexts, buses and states", async () => {
    const first = new FakeContext("running");
    const second = new FakeContext("suspended");
    const a = await openAudio({ context: () => first, buses: { music: {} } });
    const b = await openAudio({ context: () => second, buses: { music: {} } });
    a.audio.setVolume("music", 0.2);
    expect([a.audio.getVolume("music"), b.audio.getVolume("music")]).toEqual([0.2, 1]);
    expect([a.audio.state, b.audio.state]).toEqual(["running", "locked"]);
    await a.engine.stop();
    expect([first.closeCalls, second.closeCalls]).toEqual([1, 0]);
  });
});
