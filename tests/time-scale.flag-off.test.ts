// Runs in the projects of vitest.config.ts that define `__GWEN_AUDIO_TIMESCALE__` as false.
import { afterEach, describe, expect, it } from "vitest";
import { createAudioPlugin, useSound } from "../src/index.js";
import { openAudio, openEngine, releaseEngines } from "./support/audio.js";
import { FakeBuffer, FakeContext } from "./support/fake-audio.js";

afterEach(releaseEngines);

/** Options as a caller outside the type system builds them: from JSON text. */
function fromJson(text: string): Parameters<typeof createAudioPlugin>[0] {
  return JSON.parse(text);
}

/** What `fn` threw, or undefined. */
function thrownBy(fn: () => unknown): unknown {
  try {
    fn();
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("build feature audioTimeScale off", () => {
  it("useSound({ followTimeScale }) throws AUDIO:FEATURE_DISABLED in dev, never in prod", async () => {
    const context = new FakeContext("running");
    const { engine } = await openAudio({ context: () => context });
    const buffer = new FakeBuffer();
    const thrown = thrownBy(() =>
      engine.run(() => useSound(buffer, { followTimeScale: true, loop: true }).play()),
    );
    if (__GWEN_DEV__) {
      expect(thrown).toMatchObject({ code: "AUDIO:FEATURE_DISABLED" });
      expect(thrown instanceof Error ? thrown.message : "").toContain(
        'useSound({ followTimeScale }) needs the build feature "audioTimeScale", which is off in this build. Set features.audioTimeScale = true in gwen.config.ts.',
      );
    } else {
      engine.time.timeScale = 0.5;
      const source = context.sources.find((s) => s.buffer === buffer);
      expect({ thrown, rate: source?.playbackRate.value }).toEqual({
        thrown: undefined,
        rate: 1,
      });
    }
  });

  it("dev: followTimeScale and buses.<name>.followTimeScale are config issues naming the path", async () => {
    const engine = await openEngine();
    const plugin = createAudioPlugin(
      fromJson('{"followTimeScale":true,"buses":{"sfx":{"followTimeScale":true}}}'),
    );
    let thrown: unknown;
    try {
      await engine.use(plugin);
    } catch (error) {
      thrown = error;
    }
    if (__GWEN_DEV__) {
      expect(thrown).toMatchObject({
        code: "CORE:PLUGIN_OPTIONS_INVALID",
        issues: [
          { path: "buses.sfx.followTimeScale", received: "boolean true" },
          { path: "followTimeScale", received: "boolean true" },
        ],
      });
      expect(thrown instanceof Error ? thrown.message : "").toContain('"audioTimeScale" is off');
    } else {
      expect(thrown).toBeUndefined();
    }
  });
});
