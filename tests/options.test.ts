import { afterEach, describe, expect, it } from "vitest";
import { createAudioPlugin } from "../src/index.js";
import { openEngine, releaseEngines } from "./support/audio.js";

afterEach(releaseEngines);

/** Options as a caller outside the type system builds them: from JSON text. */
function fromJson(text: string): Parameters<typeof createAudioPlugin>[0] {
  return JSON.parse(text);
}

describe("options.validate", () => {
  it("an empty listenerViewport rejects use() before setup", async () => {
    const engine = await openEngine();
    await expect(engine.use(createAudioPlugin({ listenerViewport: "" }))).rejects.toMatchObject({
      code: "CORE:PLUGIN_OPTIONS_INVALID",
      issues: [
        { path: "listenerViewport", expected: "a non-empty string", owner: "@gwenjs/audio" },
      ],
    });
    expect(engine.tryInject("audio")).toBeUndefined();
  });

  it("masterVolume outside [0,1] rejects use()", async () => {
    const engine = await openEngine();
    await expect(engine.use(createAudioPlugin({ masterVolume: 1.5 }))).rejects.toMatchObject({
      code: "CORE:PLUGIN_OPTIONS_INVALID",
      issues: [{ path: "masterVolume", received: "number 1.5" }],
    });
  });

  it("a bus volume that is not a number rejects use()", async () => {
    const engine = await openEngine();
    const plugin = createAudioPlugin(fromJson('{"buses":{"music":{"volume":"loud"}}}'));
    await expect(engine.use(plugin)).rejects.toMatchObject({
      code: "CORE:PLUGIN_OPTIONS_INVALID",
      issues: [
        { path: "buses.music.volume", expected: "a number from 0 to 1", received: "string loud" },
      ],
    });
  });

  it('buses.music.ignorePause "yes" rejects use() with CORE:PLUGIN_OPTIONS_INVALID naming the path', async () => {
    const engine = await openEngine();
    const plugin = createAudioPlugin(fromJson('{"buses":{"music":{"ignorePause":"yes"}}}'));
    let thrown: unknown;
    try {
      await engine.use(plugin);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toMatchObject({
      code: "CORE:PLUGIN_OPTIONS_INVALID",
      issues: [{ path: "buses.music.ignorePause", expected: "a boolean", received: "string yes" }],
    });
    expect(thrown instanceof Error ? thrown.message : "").toContain(
      '"buses.music.ignorePause" expected a boolean',
    );
    expect(engine.tryInject("audio")).toBeUndefined();
  });

  it("every bad option is listed, in field order", () => {
    const plugin = createAudioPlugin(
      fromJson(
        '{"masterVolume":-1,"buses":{"a":{"muted":"yes"},"b":3},"pauseOnHidden":"no","listenerViewport":7}',
      ),
    );
    expect(plugin.validateOptions().map((issue) => issue.path)).toEqual([
      "masterVolume",
      "buses.a.muted",
      "buses.b",
      "pauseOnHidden",
      "listenerViewport",
    ]);
  });

  it("buses that is not an object, a master bus and a non-function context are rejected", () => {
    const paths = (text: string) =>
      createAudioPlugin(fromJson(text))
        .validateOptions()
        .map((issue) => issue.path);
    expect(paths('{"buses":[]}')).toEqual(["buses"]);
    expect(paths('{"buses":null}')).toEqual(["buses"]);
    expect(paths('{"buses":{"master":{"volume":0.5}}}')).toEqual(["buses.master"]);
    expect(paths('{"context":"ctx"}')).toEqual(["context"]);
  });

  it("0 and 1 are valid for masterVolume and bus volume, just outside them is not", () => {
    const valid = [
      undefined,
      {},
      { masterVolume: 0, buses: { music: { volume: 1, muted: true } } },
      { masterVolume: 1, pauseOnHidden: false, listenerViewport: "p1" },
    ];
    expect(valid.map((options) => createAudioPlugin(options).validateOptions())).toEqual([
      [],
      [],
      [],
      [],
    ]);
    const paths = (options: Parameters<typeof createAudioPlugin>[0]) =>
      createAudioPlugin(options)
        .validateOptions()
        .map((issue) => issue.path);
    expect(paths({ masterVolume: 1.0001 })).toEqual(["masterVolume"]);
    expect(paths({ masterVolume: -0.0001 })).toEqual(["masterVolume"]);
    expect(paths({ buses: { music: { volume: 1.0001 } } })).toEqual(["buses.music.volume"]);
  });

  it('followTimeScale "yes" on the plugin and on a bus rejects use() naming both paths', async () => {
    const engine = await openEngine();
    const plugin = createAudioPlugin(
      fromJson('{"followTimeScale":"yes","buses":{"sfx":{"followTimeScale":1}}}'),
    );
    await expect(engine.use(plugin)).rejects.toMatchObject({
      code: "CORE:PLUGIN_OPTIONS_INVALID",
      issues: [
        { path: "buses.sfx.followTimeScale", expected: "a boolean", received: "number 1" },
        { path: "followTimeScale", expected: "a boolean", received: "string yes" },
      ],
    });
  });

  it('spatial "yes" rejects use() naming the path', async () => {
    const engine = await openEngine();
    await expect(
      engine.use(createAudioPlugin(fromJson('{"spatial":"yes"}'))),
    ).rejects.toMatchObject({
      code: "CORE:PLUGIN_OPTIONS_INVALID",
      issues: [{ path: "spatial", expected: "a boolean", received: "string yes" }],
    });
  });
});
