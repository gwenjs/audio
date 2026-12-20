// Real app builds through `gwen()`: the audio module declares `audioSpatial` from its options. Under the
// default `spatial` the feature is on when the game binds `useSound`; `spatial: false` fixes it off.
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
/** The argument of `audio(...)` in `modules`. */
const NOT_SPATIAL = `{ spatial: false }`;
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
async function game(
  name: string,
  system: string,
  config = "",
  options = "",
): Promise<Built | string> {
  const dir = writeGame(games, name, system, config, options);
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
  it("module defaults, no features key: useSound bound by import, auto-import or alias builds on with the panner code; never bound builds off", async () => {
    const built = {
      imported: shape(await game("imported", systemCalling(PLAIN))),
      auto: shape(await game("auto", AUTO)),
      alias: shape(await game("alias", ALIAS)),
      optOut: shape(await game("opt-out", systemCalling(`useSound(buffer, { spatial: false });`))),
      unbound: shape(await game("unbound-default", UNBOUND)),
    };
    const on = { flag: true, panner: true };
    const off = { flag: false, panner: false };
    expect(built).toEqual({ imported: on, auto: on, alias: on, optOut: on, unbound: off });
  });

  it("happy: audio({ spatial: false }), no opt-in call or never bound: off, no panner code, a smaller bundle", async () => {
    const on = await game("on", systemCalling(PLAIN));
    const off = await game("off", systemCalling(PLAIN), "", NOT_SPATIAL);
    const unbound = await game("unbound", UNBOUND, "", NOT_SPATIAL);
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

  it("audio({ spatial: false }): a spatial: true or position call fails with VITE:FEATURE_OFF at the file and line, naming the module", async () => {
    const optIn = await game("opt-in", systemCalling(OPT_IN), "", NOT_SPATIAL);
    const position = await game("position", systemCalling(POSITION), "", NOT_SPATIAL);
    // A doubt is not a use: the feature stays off, and the doubt is reported with file and line.
    const doubt = await game(
      "doubt-off",
      systemCalling(`const options = { bus: "sfx" };\n  useSound(buffer, options).play();`),
      "",
      NOT_SPATIAL,
    );
    const optOut = await game(
      "opt-out-off",
      systemCalling(`useSound(buffer, { spatial: false }).play();`),
      "",
      NOT_SPATIAL,
    );
    const moduleOff = (what: string) =>
      expect.stringMatching(
        new RegExp(
          `src/systems/Game\\.ts:\\d+ uses ${what}[^\\n]*, but the module "@gwenjs/audio" turns "audioSpatial" off\\.[\\s\\S]*\\(VITE:FEATURE_OFF\\)`,
        ),
      );
    expect({
      optIn: shape(optIn),
      position: shape(position),
      optOut: shape(optOut),
      doubt: shape(doubt),
      reported:
        typeof doubt === "string"
          ? []
          : doubt.doubts
              .filter((use) => use.feature === "audioSpatial")
              .map(({ file, line }) => ({ file, line })),
    }).toEqual({
      optIn: { error: moduleOff("useSound\\(\\{ spatial: true \\}\\)") },
      position: { error: moduleOff("useSound\\(\\{ position \\}\\)") },
      optOut: { flag: false, panner: false },
      doubt: { flag: false, panner: false },
      reported: [{ file: "src/systems/Game.ts", line: 9 }],
    });
  });

  it("unhappy: features.audioSpatial false and a useSound binding under the module defaults, or an opt-in call, fail with VITE:FEATURE_OFF at the file and line", async () => {
    const plain = await game("forced-plain", systemCalling(PLAIN), FORCED_OFF);
    const spatial = await game("forced-spatial", systemCalling(OPT_IN), FORCED_OFF);
    const position = await game("forced-position", systemCalling(POSITION), FORCED_OFF);
    // `audio({ spatial: false })` with it: actor sounds are not spatial, a plain call builds off.
    const plainNotSpatial = await game(
      "forced-plain-not-spatial",
      systemCalling(PLAIN),
      FORCED_OFF,
      NOT_SPATIAL,
    );
    const configOff = (what: string) =>
      expect.stringMatching(
        new RegExp(
          `src/systems/Game\\.ts:\\d+ uses ${what}[^\\n]*, but features\\.audioSpatial is false in the config\\.[\\s\\S]*\\(VITE:FEATURE_OFF\\)`,
        ),
      );
    expect({
      plain: shape(plain),
      spatial: shape(spatial),
      position: shape(position),
      plainNotSpatial: shape(plainNotSpatial),
    }).toEqual({
      plain: { error: configOff("useSound") },
      spatial: { error: configOff("useSound") },
      position: { error: configOff("useSound") },
      plainNotSpatial: { flag: false, panner: false },
    });
  });
});
