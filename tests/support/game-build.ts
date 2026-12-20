// Real app builds through `gwen()`: the audio module declares its features, `gwen:features` decides them.
// Each fixture game lists `audio(...)` from `@gwenjs/audio/module` in `gwen.config.ts`; its `node_modules/@gwenjs/audio` links to
// this package, so the module and the runtime are the built `dist` (run `pnpm build` first).
import fs from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { gwen } from "@gwenjs/vite";
import { build } from "vite";
import type { Plugin } from "vite";

const root = path.resolve(import.meta.dirname, "../..");

/** The first line of a fixture `Game.ts`. Exported below: a line that starts with `export` reads as an import of the core. */
const SYSTEM_IMPORT = `import { defineSystem } from "@gwenjs/core/system";`;
export { SYSTEM_IMPORT };

/** A fresh directory for fixture games. A dot directory at the root: the repo scans of `src` and `tests` do not read it. */
export function openGames(): string {
  return fs.mkdtempSync(path.join(root, ".games-"));
}

export const closeGames = (games: string): void =>
  fs.rmSync(games, { recursive: true, force: true });

/** A use the scan found, as `gwen:features` reports it. */
export interface FoundUse {
  readonly feature: string;
  readonly file: string;
  readonly line: number;
  readonly what: string;
}

interface FeaturesApi {
  flags(environment?: string): ReadonlyMap<string, boolean>;
  doubts(environment?: string): readonly FoundUse[];
}

function isFeaturesApi(value: unknown): value is FeaturesApi {
  return typeof value === "object" && value !== null && "flags" in value && "doubts" in value;
}

/**
 * A game whose `src/systems/Game.ts` is `system`, with `config` added to its `gwen.config.ts` and
 * `options` the argument of `audio(...)` in its `modules`.
 */
export function writeGame(
  games: string,
  name: string,
  system: string,
  config = "",
  options = "",
): string {
  const dir = path.join(games, name);
  const files: Record<string, string> = {
    "package.json": `{ "name": "fixture-${name}", "private": true, "type": "module" }\n`,
    "index.html": `<!doctype html>\n<html><body><script type="module" src="/@gwenjs/gwen-entry"></script></body></html>\n`,
    "gwen.config.ts": `import audio from "@gwenjs/audio/module";\n\nexport default {\n  modules: [audio(${options})],\n  engine: { variant: "light", maxEntities: 64 },\n${config}};\n`,
    "src/plugins/game.ts": `import { definePlugin } from "@gwenjs/kit/plugin";\nimport { Game } from "../systems/Game";\nexport default definePlugin(() => ({ name: "fixture:game", setup: (engine) => engine.use(Game()) }));\n`,
    "src/systems/Game.ts": system,
  };
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  }
  fs.mkdirSync(path.join(dir, "node_modules", "@gwenjs"), { recursive: true });
  fs.symlinkSync(root, path.join(dir, "node_modules", "@gwenjs", "audio"), "dir");
  return dir;
}

/** A `Game.ts` that imports `useSound` and runs `call` on line 6. */
export function systemCalling(call: string): string {
  return `${SYSTEM_IMPORT}\nimport { useSound } from "@gwenjs/audio";\n\nexport const Game = defineSystem("Game", () => {\n  const buffer = new AudioBuffer({ length: 1, sampleRate: 44100 });\n  ${call}\n});\n`;
}

/** What `gwen:features` decided for the client build, and the JavaScript chunks with their bytes. */
export interface Built {
  flags: ReadonlyMap<string, boolean>;
  doubts: readonly FoundUse[];
  code: string;
  raw: number;
  gzip: number;
}

/** Builds the game in `dir` as `gwen build` does (prod, minified) and reads what the build decided. */
export async function buildGame(dir: string): Promise<Built> {
  let features: Plugin | undefined;
  let flags: ReadonlyMap<string, boolean> = new Map();
  let doubts: readonly FoundUse[] = [];
  const probe: Plugin = {
    name: "fixture:read-features",
    configResolved(config) {
      features = config.plugins.find((plugin) => plugin.name === "gwen:features");
    },
    closeBundle() {
      const api: unknown = features?.api;
      if (isFeaturesApi(api)) {
        flags = api.flags("client");
        doubts = api.doubts("client");
      }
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
  const chunks = outputs
    .flatMap((output) => output.output)
    .map((chunk) => (chunk.type === "chunk" ? chunk.code : ""));
  const code = chunks.join("\n");
  const raw = chunks.reduce((sum, chunk) => sum + Buffer.byteLength(chunk), 0);
  const gzip = chunks.reduce((sum, chunk) => sum + gzipSync(chunk).byteLength, 0);
  return { flags, doubts, code, raw, gzip };
}

/** What a build threw, or undefined when it built. */
export async function buildError(dir: string): Promise<string | undefined> {
  try {
    await buildGame(dir);
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  return undefined;
}
