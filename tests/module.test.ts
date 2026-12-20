import type { AutoImport, GwenKit, PluginDeclaration } from "@gwenjs/schema";
import { describe, expect, it } from "vitest";
import audioModule from "../src/module.js";

interface Recorded {
  plugins: PluginDeclaration[];
  imports: AutoImport[];
}

/** A kit that records the plugin declarations and the auto-imports and ignores every other call. */
function recordingKit(recorded: Recorded): GwenKit {
  const kit = {
    addPlugin: (declaration: PluginDeclaration) => {
      recorded.plugins.push(declaration);
    },
    addAutoImports: (imports: AutoImport[]) => {
      recorded.imports.push(...imports);
    },
    addVitePlugin() {},
    addSourceTransform() {},
    extendViteConfig() {},
    hook() {},
    options: {},
    useFeature(): void {},
  };
  return kit;
}

async function runModule(): Promise<Recorded> {
  const recorded: Recorded = { plugins: [], imports: [] };
  await audioModule.setup({}, recordingKit(recorded));
  return recorded;
}

describe("module", () => {
  it("the module default export has meta.name @gwenjs/audio and adds a PluginDeclaration", async () => {
    const { plugins } = await runModule();
    expect(audioModule.meta?.name).toBe("@gwenjs/audio");
    expect(plugins).toHaveLength(1);
    expect(plugins[0]).toMatchObject({
      src: "@gwenjs/audio",
      export: "createAudioPlugin",
      provides: ["audio"],
      requires: { optional: ["assets", "cameraManager", "screenService", "viewportManager"] },
    });
    expect(plugins[0]).not.toHaveProperty("setup");
  });

  it("the module auto-imports useSound from @gwenjs/audio", async () => {
    const { imports } = await runModule();
    expect(imports.map((entry) => `${entry.name} from ${entry.from}`)).toEqual([
      "useSound from @gwenjs/audio",
    ]);
  });
});
