import path from "node:path";
import { describe, expect, it } from "vitest";
import { AudioErrorCodes, GwenAudioError } from "../src/index.js";
import { isRecord, readJson, readText } from "./support/repo.js";

const PAGES = [
  {
    lang: "en",
    errors: "docs/api/errors.md",
    api: "docs/api/index.md",
    guide: "docs/guide/getting-started.md",
  },
  {
    lang: "fr",
    errors: "docs/fr/api/errors.md",
    api: "docs/fr/api/index.md",
    guide: "docs/fr/guide/getting-started.md",
  },
] as const;

const RECIPE = "https://gwenjs.github.io/assets/api/#headless-audio";

/** The names of one list ("values" or "types") of one entry of `public-api.snap.json`. */
function snapshotNames(entry: string, key: "values" | "types"): string[] {
  const surface = readJson("public-api.snap.json")[entry];
  const list = isRecord(surface) ? surface[key] : undefined;
  return Array.isArray(list) ? list.filter((name): name is string => typeof name === "string") : [];
}

/** The fragment of the `docsUrl` that `GwenAudioError` links to for `code`. */
function fragmentOf(code: (typeof AudioErrorCodes)[keyof typeof AudioErrorCodes]): string {
  return new GwenAudioError(code, "probe").docsUrl?.split("#")[1] ?? "";
}

describe.each(PAGES)("docs ($lang)", (page) => {
  it("errors page has one anchor per AUDIO: code, on the fragment the error links to", () => {
    const text = readText(page.errors);
    for (const code of Object.values(AudioErrorCodes)) {
      const fragment = fragmentOf(code);
      expect(fragment, `docsUrl fragment of ${code}`).not.toBe("");
      expect(text, code).toContain(`### ${code} {#${fragment}}`);
    }
  });

  it("api page documents every public symbol of public-api.snap.json under its own heading", () => {
    const symbols = [...snapshotNames(".", "values"), ...snapshotNames(".", "types")];
    expect(symbols.length, "symbols read from the snapshot").toBeGreaterThan(0);
    const text = readText(page.api);
    for (const symbol of symbols) expect(text, symbol).toMatch(new RegExp(`^##+ ${symbol}$`, "m"));
  });

  it("api page names every plugin option, sound option and service member", () => {
    const text = readText(page.api);
    const pluginOptions = ["masterVolume", "buses", "pauseOnHidden", "listenerViewport", "context"];
    const soundOptions = ["bus", "volume", "loop", "spatial", "position", "maxDistance"];
    const members = ["state", "setVolume", "setMuted", "getVolume", "playing"];
    const names = pluginOptions.concat(soundOptions, members);
    // A table row that starts with the name: `setVolume(bus, value)` is the row of `setVolume`.
    for (const name of names) expect(text, name).toMatch(new RegExp(`^\\| \`${name}\\b`, "m"));
  });

  it("api page says useSound is valid in a scene factory and how a sleeping keepAlive scene freezes it", () => {
    const text = readText(page.api);
    expect(text).toContain("onEnter");
    expect(text).not.toContain("CORE:OUTSIDE_ENGINE_CONTEXT");
    expect(text).toContain("`keepAlive`");
  });

  it("api page states the kept-scene music pattern: spawn the music actor in onEnter only when fresh", () => {
    const text = readText(page.api);
    expect(text).toContain("onEnter((_params, info) => { if (info?.fresh) music.spawn(); })");
    expect(text).toContain("`fresh: false`");
  });

  it("api page shows the headless case (state unavailable) and links the assets headless recipe", () => {
    const text = readText(page.api);
    expect(text).toContain('`"unavailable"`');
    expect(text).toContain(RECIPE);
  });

  it("getting-started shows gwen add @gwenjs/audio and an actor calling useSound", () => {
    const text = readText(page.guide);
    expect(text).toContain("gwen add @gwenjs/audio");
    expect(text).not.toMatch(/gwen add audio\b/);
    expect(text).toMatch(/defineActor\([\s\S]*useSound\(\w+/);
  });
});

describe.each(["docs/index.md", "docs/fr/index.md"])("home page %s", (index) => {
  it("links the getting-started, api and errors pages, and each link target exists", () => {
    const text = readText(index);
    for (const target of ["./guide/getting-started.md", "./api/index.md", "./api/errors.md"]) {
      expect(text, target).toContain(`](${target})`);
      readText(path.posix.join(path.posix.dirname(index), target));
    }
  });
});

describe("README", () => {
  it("names every exported value and type, shows an actor calling useSound and links the docs", () => {
    const text = readText("README.md");
    const names = [
      ...snapshotNames(".", "values"),
      ...snapshotNames(".", "types"),
      ...snapshotNames("./module", "values"),
    ];
    expect(names.length, "names read from the snapshot").toBeGreaterThan(0);
    for (const name of names) expect(text, name).toContain(name);
    expect(text).toContain("gwen add @gwenjs/audio");
    expect(text).toMatch(/useSound\(\w+/);
    expect(text).toContain("https://gwenjs.github.io/audio/");
  });
});
