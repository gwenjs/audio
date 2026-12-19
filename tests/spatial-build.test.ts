// Real app builds through `gwen()`: the audio module declares `audioSpatial`, its opt-in rules, and
// turns it on from its default `spatial` in `setup`.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  buildError,
  buildGame,
  closeGames,
  openGames,
  SYSTEM_IMPORT,
  systemCalling,
  writeGame,
} from "./support/game-build.js";
import type { Built } from "./support/game-build.js";

const TIMEOUT = 60_000;
let games = "";

beforeAll(() => {
  games = openGames();
});
afterAll(() => {
  closeGames(games);
});

const PLAIN = `useSound(buffer).play();`;
const OPT_IN = `useSound(buffer, { spatial: true }).play();`;
const POSITION = `useSound(buffer, { position: () => ({ x: 1, y: 0, z: 0 }) }).play();`;
const NOT_SPATIAL = `  audio: { spatial: false },\n`;
const FORCED_OFF = `  features: { audioSpatial: false },\n`;
/** A system with no `useSound`. */
const UNBOUND = `${SYSTEM_IMPORT}\n\nexport const Game = defineSystem("Game", () => {});\n`;
/** `useSound` through the auto-import: no import line. */
const AUTO = `${SYSTEM_IMPORT}\n\nexport const Game = defineSystem("Game", () => {\n  useSound(new AudioBuffer({ length: 1, sampleRate: 44100 })).play();\n});\n`;
/** `useSound` under an alias. */
const ALIAS = systemCalling(`sound(buffer).play();`).replace(
  "import { useSound }",
  "import { useSound as sound }",
);

/** The build, or the message it failed with. */
async function game(name: string, system: string, config = ""): Promise<Built | string> {
  const dir = writeGame(games, name, system, config);
  return (await buildError(dir)) ?? buildGame(dir);
}

/** The flag, and whether the bundle holds the panner code. */
const shape = (built: Built | string) =>
  typeof built === "string"
    ? { error: built }
    : {
        flag: built.flags.get("audioSpatial"),
        panner: built.code.includes("createStereoPanner") || built.code.includes("distanceModel"),
      };
const bytes = (built: Built | string): { raw: number; gzip: number } =>
  typeof built === "string" ? { raw: Number.NaN, gzip: Number.NaN } : built;

describe("module feature audioSpatial in a real gwen() build", { timeout: TIMEOUT }, () => {
  it("module defaults, no features key: useSound bound by import, auto-import or alias builds on with the panner code", async () => {
    const built = {
      imported: shape(await game("imported", systemCalling(PLAIN))),
      auto: shape(await game("auto", AUTO)),
      alias: shape(await game("alias", ALIAS)),
      optOut: shape(await game("opt-out", systemCalling(`useSound(buffer, { spatial: false });`))),
      // The module default turns it on in `setup`, where the scan is not known: never bound is on too,
      // and only the plugin side of it (pose, render listener) stays in the bundle.
      unbound: shape(await game("unbound-default", UNBOUND)),
    };
    const on = { flag: true, panner: true };
    const unbound = { flag: true, panner: false };
    expect(built).toEqual({ imported: on, auto: on, alias: on, optOut: on, unbound });
  });

  it("happy: audio.spatial false, no opt-in call or never bound: off, no panner code, a smaller bundle", async () => {
    const on = await game("on", systemCalling(PLAIN));
    const off = await game("off", systemCalling(PLAIN), NOT_SPATIAL);
    const unbound = await game("unbound", UNBOUND, NOT_SPATIAL);
    expect({
      off: shape(off),
      unbound: shape(unbound),
      smaller: bytes(off).raw < bytes(on).raw && bytes(off).gzip < bytes(on).gzip,
    }).toEqual({
      off: { flag: false, panner: false },
      unbound: { flag: false, panner: false },
      smaller: true,
    });
  });

  it("audio.spatial false: a spatial: true or position call turns it on; options the scan cannot read are a doubt reported with file and line", async () => {
    const optIn = await game("opt-in", systemCalling(OPT_IN), NOT_SPATIAL);
    const position = await game("position", systemCalling(POSITION), NOT_SPATIAL);
    const doubt = await game(
      "doubt",
      systemCalling(`const options = { bus: "sfx" };\n  useSound(buffer, options).play();`),
      NOT_SPATIAL,
    );
    expect({
      optIn: shape(optIn),
      position: shape(position),
      doubt: shape(doubt),
      reported:
        typeof doubt === "string"
          ? []
          : doubt.doubts
              .filter((use) => use.feature === "audioSpatial")
              .map(({ feature, file }) => ({ feature, file })),
    }).toEqual({
      optIn: { flag: true, panner: true },
      position: { flag: true, panner: true },
      doubt: { flag: true, panner: true },
      reported: [{ feature: "audioSpatial", file: "src/systems/Game.ts" }],
    });
    expect(
      typeof doubt === "string"
        ? 0
        : doubt.doubts.find((use) => use.feature === "audioSpatial")?.line,
    ).toBeGreaterThan(0);
  });

  it("unhappy: features.audioSpatial false and a spatial: true or position call fail with VITE:FEATURE_OFF at the file and line", async () => {
    const plain = await game("forced-plain", systemCalling(PLAIN), FORCED_OFF);
    const spatial = await game("forced-spatial", systemCalling(OPT_IN), FORCED_OFF);
    const position = await game("forced-position", systemCalling(POSITION), FORCED_OFF);
    expect({ plain: shape(plain), spatial: shape(spatial), position: shape(position) }).toEqual({
      plain: { flag: false, panner: false },
      spatial: {
        error: expect.stringMatching(
          /src\/systems\/Game\.ts:\d+ uses useSound\(\{ spatial: true \}\) \(@gwenjs\/audio\), but features\.audioSpatial is false in the config\.[\s\S]*\(VITE:FEATURE_OFF\)/,
        ),
      },
      position: {
        error: expect.stringMatching(
          /src\/systems\/Game\.ts:\d+ uses useSound\(\{ position \}\) \(@gwenjs\/audio\), but features\.audioSpatial is false in the config\.[\s\S]*\(VITE:FEATURE_OFF\)/,
        ),
      },
    });
  });
});
