import { resolve } from "node:path";
import { engineEntryAliases } from "@gwenjs/vite";
import { build } from "vite";
import type { Rolldown } from "vite";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..");

/** Builds `src/index.ts` minified, as an app build does, with `__GWEN_SIM_HOLD__` set to `simHold`. */
async function bundle(simHold: boolean): Promise<string> {
  const result = await build({
    configFile: false,
    logLevel: "silent",
    root,
    resolve: { alias: engineEntryAliases() },
    define: { __GWEN_DEV__: "false", __GWEN_SIM_HOLD__: String(simHold) },
    build: {
      write: false,
      minify: true,
      lib: { entry: resolve(root, "src/index.ts"), formats: ["es"], fileName: () => "index.js" },
      rollupOptions: { external: [/^@gwenjs\//, /^#gwen\//] },
    },
  });
  const outputs: Rolldown.RolldownOutput[] = Array.isArray(result) ? result : [];
  return outputs
    .flatMap((output) => output.output)
    .map((chunk) => (chunk.type === "chunk" ? chunk.code : ""))
    .join("\n");
}

describe("build feature simulationHold", () => {
  it("on: the bundle holds the pause policy (engine:pause, ignorePause, the bus names)", async () => {
    const code = await bundle(true);
    expect({
      pause: code.includes("engine:pause"),
      resume: code.includes("engine:resume"),
      option: code.includes("ignorePause"),
    }).toEqual({ pause: true, resume: true, option: true });
  });

  it("off: 0 byte of the policy, no engine:pause listener, no ignorePause read", async () => {
    const code = await bundle(false);
    expect({
      pause: code.includes("engine:pause"),
      resume: code.includes("engine:resume"),
      option: code.includes("ignorePause"),
    }).toEqual({ pause: false, resume: false, option: false });
  });
});
