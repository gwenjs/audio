import { afterEach, describe, expect, it } from "vitest";
import { useSound } from "../src/index.js";
import { openAudio, releaseEngines } from "./support/audio.js";
import { FakeBuffer, FakeContext, FakeGain } from "./support/fake-audio.js";
import type { FakeSource } from "./support/fake-audio.js";

afterEach(releaseEngines);

/** True when the source is started, not stopped, its playhead moves and it is heard. */
function heard(source: FakeSource): boolean {
  const node = source.connections[0];
  return (
    source.starts > 0 &&
    source.stops === 0 &&
    source.playbackRate.value > 0 &&
    node instanceof FakeGain &&
    node.gain.value > 0
  );
}

describe("buses that play under a pause", () => {
  it("only the exact names music and ui play under a hold; Music, bgm and master freeze", async () => {
    const context = new FakeContext("running");
    const names = ["music", "ui", "Music", "bgm", "master"] as const;
    const { engine } = await openAudio({
      context: () => context,
      buses: { music: {}, ui: {}, Music: {}, bgm: {} },
    });
    const sounds = names.map((bus) => {
      const buffer = new FakeBuffer();
      engine.run(() => useSound(buffer, { bus, loop: true })).play();
      return [bus, buffer] as const;
    });
    const read = (): Record<string, number> =>
      Object.fromEntries(
        sounds.map(([bus, buffer]) => [
          bus,
          context.sources.filter((s) => s.buffer === buffer && heard(s)).length,
        ]),
      );
    const release = engine.time.holdSimulation("game");
    const held = read();
    release();
    expect({ held, released: read() }).toEqual({
      held: { music: 1, ui: 1, Music: 0, bgm: 0, master: 0 },
      released: { music: 1, ui: 1, Music: 1, bgm: 1, master: 1 },
    });
  });
});
