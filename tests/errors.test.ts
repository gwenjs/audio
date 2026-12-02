import { describe, expect, it } from "vitest";
import { AudioErrorCodes, GwenAudioError } from "../src/errors.js";

describe("GwenAudioError", () => {
  it("carries the code and the composable, links to the Pages docs and keeps the hint for dev only", () => {
    const cause = new TypeError("boom");
    const error = new GwenAudioError(AudioErrorCodes.BUS_UNKNOWN, 'Bus "fx" is not declared.', {
      composable: "AudioService.setVolume",
      cause,
    });
    expect(error.code).toBe("AUDIO:BUS_UNKNOWN");
    expect(error.cause).toBe(cause);
    expect(error.composable).toBe("AudioService.setVolume");
    expect(error.docsUrl).toBe("https://gwenjs.github.io/audio/api/errors#audio-bus-unknown");
    expect(error.hint === undefined).toBe(!__GWEN_DEV__);
  });

  it("lists exactly the two AUDIO: codes", () => {
    expect(Object.values(AudioErrorCodes).sort()).toEqual([
      "AUDIO:ASSET_NOT_LOADED",
      "AUDIO:BUS_UNKNOWN",
    ]);
  });
});
