import { afterEach, describe, expect, it } from "vitest";
import { runtimeOf } from "../src/runtime.js";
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

  it("a job given to whenReady never runs while the state is unavailable", async () => {
    const { audio } = await openAudio();
    const runtime = runtimeOf(audio);
    const ran: string[] = [];
    expect(runtime).toBeDefined();
    runtime?.whenReady(() => ran.push("job"));
    expect(ran).toEqual([]);
    expect(runtime?.busNode("master")).toBeUndefined();
  });
});
