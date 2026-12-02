import { afterEach, describe, expect, it } from "vitest";
import { openAudio, releaseEngines } from "./support/audio.js";

afterEach(releaseEngines);

describe("headless", () => {
  it("with no AudioContext the state is unavailable and every call keeps the bus model and never throws", async () => {
    expect(typeof AudioContext).toBe("undefined");
    const { audio, errors } = await openAudio({ buses: { music: { volume: 0.3 } } });
    expect(audio.state).toBe("unavailable");
    expect(audio.getVolume("music")).toBe(0.3);
    audio.setVolume("music", 0.6);
    audio.setMuted("music", true);
    expect(audio.getVolume("music")).toBe(0.6);
    audio.setVolume("fx", 1);
    expect(errors.map((e) => e.code)).toEqual(["AUDIO:BUS_UNKNOWN"]);
  });
});
