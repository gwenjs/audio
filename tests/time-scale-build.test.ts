// Real app builds through `gwen()`: the audio module declares `audioTimeScale`, `gwen:features` decides it.
// Each fixture game lists `@gwenjs/audio` in `gwen.config.ts`; its `node_modules/@gwenjs/audio` links to
// this package, so the module and the runtime are the built `dist` (run `pnpm build` first).
import fs from "node:fs";
import path from "node:path";
import { gwen } from "@gwenjs/vite";
import { build } from "vite";
import type { Plugin } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "..");
const TIMEOUT = 60_000;
let games = "";

beforeAll(() => {
  // A dot directory at the root: the repo scans of `src` and `tests` do not read it.
  games = fs.mkdtempSync(path.join(root, ".games-"));
});
afterAll(() => {
  fs.rmSync(games, { recursive: true, force: true });
});

interface FlagsApi {
  flags(environment?: string): ReadonlyMap<string, boolean>;
}

function isFlagsApi(value: unknown): value is FlagsApi {
  return typeof value === "object" && value !== null && "flags" in value;
}

/** A game with one system that runs `call`, `config` added to its `gwen.config.ts`, `options` the argument of `audio(...)`. */
function writeGame(name: string, call: string, config = "", options = ""): string {
  const dir = path.join(games, name);
  const files: Record<string, string> = {
    "package.json": `{ "name": "fixture-${name}", "private": true, "type": "module" }\n`,
    "index.html": `<!doctype html>\n<html><body><script type="module" src="/@gwenjs/gwen-entry"></script></body></html>\n`,
    "gwen.config.ts": `import audio from "@gwenjs/audio/module";\n\nexport default {\n  modules: [audio(${options})],\n  engine: { variant: "light", maxEntities: 64 },\n${config}};\n`,
    "src/plugins/game.ts": `import { definePlugin } from "@gwenjs/kit/plugin";\nimport { Game } from "../systems/Game";\nexport default definePlugin(() => ({ name: "fixture:game", setup: (engine) => engine.use(Game()) }));\n`,
    // The call is on line 6.
    "src/systems/Game.ts": `import { defineSystem } from "@gwenjs/core/system";\nimport { useSound } from "@gwenjs/audio";\n\nexport const Game = defineSystem("Game", () => {\n  const buffer = new AudioBuffer({ length: 1, sampleRate: 44100 });\n  ${call}\n});\n`,
  };
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  }
  fs.mkdirSync(path.join(dir, "node_modules", "@gwenjs"), { recursive: true });
  fs.symlinkSync(root, path.join(dir, "node_modules", "@gwenjs", "audio"), "dir");
  return dir;
}

interface Built {
  /** `audioTimeScale` as `gwen:features` decided it for the client build. */
  audioTimeScale: boolean | undefined;
  /** The JavaScript of the app bundle. */
  code: string;
}

/** Builds the game in `dir` as `gwen build` does (prod, minified) and reads what the build decided. */
async function buildGame(dir: string): Promise<Built> {
  let features: Plugin | undefined;
  let audioTimeScale: boolean | undefined;
  const probe: Plugin = {
    name: "fixture:read-features",
    configResolved(config) {
      features = config.plugins.find((plugin) => plugin.name === "gwen:features");
    },
    closeBundle() {
      const api: unknown = features?.api;
      if (isFlagsApi(api)) audioTimeScale = api.flags("client").get("audioTimeScale");
    },
  };
  const result = await build({
    root: dir,
    configFile: false,
    logLevel: "silent",
    plugins: [gwen(), probe],
    build: { write: false },
  });
  const outputs = Array.isArray(result) ? result : "output" in result ? [result] : [];
  const code = outputs
    .flatMap((output) => output.output)
    .map((chunk) => (chunk.type === "chunk" ? chunk.code : ""))
    .join("\n");
  return { audioTimeScale, code };
}

const PLAIN = `useSound(buffer, { bus: "sfx" }).play();`;
const FOLLOW = `useSound(buffer, { bus: "sfx", followTimeScale: true }).play();`;

describe("module feature audioTimeScale in a real gwen() build", { timeout: TIMEOUT }, () => {
  it("no use: off and 0 byte of the follower; a useSound followTimeScale call: on, the follower is in", async () => {
    const off = await buildGame(writeGame("plain", PLAIN));
    const on = await buildGame(writeGame("follow", FOLLOW));
    expect({
      off: { flag: off.audioTimeScale, code: off.code.includes("followTimeScale") },
      on: { flag: on.audioTimeScale, code: on.code.includes("followTimeScale") },
    }).toEqual({ off: { flag: false, code: false }, on: { flag: true, code: true } });
  });

  it("the key in audio({ ... }) of gwen.config.ts, no use and no features key: on", async () => {
    const plugin = await buildGame(
      writeGame("config-plugin", PLAIN, "", `{ followTimeScale: true }`),
    );
    const bus = await buildGame(
      writeGame("config-bus", PLAIN, "", `{ buses: { sfx: { followTimeScale: true } } }`),
    );
    expect({ plugin: plugin.audioTimeScale, bus: bus.audioTimeScale }).toEqual({
      plugin: true,
      bus: true,
    });
  });

  it("unhappy: features.audioTimeScale false and a followTimeScale call fail with VITE:FEATURE_OFF at the file and line", async () => {
    const dir = writeGame("forced-off", FOLLOW, `  features: { audioTimeScale: false },\n`);
    let thrown: unknown;
    try {
      await buildGame(dir);
    } catch (error) {
      thrown = error;
    }
    // The line is the one of the transformed module (10 for the call on line 6): not asserted here.
    const message = thrown instanceof Error ? thrown.message : "";
    expect(message).toMatch(
      /src\/systems\/Game\.ts:\d+ uses useSound\(\{ followTimeScale \}\) \(@gwenjs\/audio\), but features\.audioTimeScale is false/,
    );
    expect(message).toContain("(VITE:FEATURE_OFF)");
  });
});
