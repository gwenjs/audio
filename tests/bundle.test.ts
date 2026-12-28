// @vitest-environment node
// A game that imports this package and uses nothing of it holds none of its code (gwenjs/gwen#2050).
// Real `vite build` of a game, on the built package (`pnpm build` first), resolved like an installed one.
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { engineEntryAliases } from "@gwenjs/vite";
import { build } from "vite";
import { afterEach, describe, expect, it } from "vitest";
import { readJson, root } from "./support/repo.js";

const games: string[] = [];
afterEach(() => {
  for (const game of games.splice(0)) rmSync(game, { recursive: true, force: true });
});

/** The code of the game whose entry is `source`, built with this package in its `node_modules`. */
async function bundleOf(source: string): Promise<string> {
  const game = mkdtempSync(path.join(tmpdir(), "audio-bundle-"));
  games.push(game);
  mkdirSync(path.join(game, "node_modules/@gwenjs"), { recursive: true });
  symlinkSync(root, path.join(game, "node_modules/@gwenjs/audio"), "dir");
  writeFileSync(path.join(game, "game.js"), source);
  const built = await build({
    root: game,
    configFile: false,
    logLevel: "silent",
    resolve: { alias: engineEntryAliases() },
    build: { write: false, rollupOptions: { input: path.join(game, "game.js") } },
  });
  if (!("output" in built)) throw new Error("one build, one output");
  return built.output.map((file) => (file.type === "chunk" ? file.code : file.fileName)).join("\n");
}

const EMPTY_GAME = 'console.log("empty game");\n';

describe("the bundle of a game", () => {
  it.each([
    ["@gwenjs/audio", "{ useSound }"],
    ["@gwenjs/audio/module", "audio"],
  ])(
    "an empty game that imports %s and does not use it is the empty game",
    async (entry, binding) => {
      const empty = await bundleOf(EMPTY_GAME);
      expect(await bundleOf(`import ${binding} from "${entry}";\n${EMPTY_GAME}`)).toBe(empty);
      expect(await bundleOf(`import "${entry}";\n${EMPTY_GAME}`)).toBe(empty);
    },
  );

  it("package.json says that no file has a side effect", () => {
    expect(readJson("package.json").sideEffects).toBe(false);
  });

  it("a game that uses useSound holds its code", async () => {
    const used = `import { useSound } from "@gwenjs/audio";\nconsole.log(useSound);\n`;
    expect(await bundleOf(used)).toContain("audioTimeScale");
  });
});
