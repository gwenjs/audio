// A kit (a module that brings other modules) compiled against the built package (`pnpm build` first).
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { root } from "./support/repo.js";

const KIT = `
import { defineGwenModule } from "@gwenjs/kit/module";
import audio, { type AudioOptions } from "@gwenjs/audio/module";

export const options: AudioOptions = { masterVolume: 0.8 };
export const make = () => audio({ masterVolume: 0.8 });
export default defineGwenModule({ meta: { name: "kit" }, setup() {} });
`;

/** The declarations and the errors of a kit that installs the built package and imports `./module` alone. */
function kitDeclarations(): { errors: string[]; text: string } {
  const kit = mkdtempSync(path.join(tmpdir(), "audio-kit-"));
  try {
    const file = path.join(kit, "kit.ts");
    writeFileSync(file, KIT);
    const scope = path.join(kit, "node_modules/@gwenjs");
    mkdirSync(scope, { recursive: true });
    symlinkSync(root, path.join(scope, "audio"), "dir");
    // A kit is a module: it has the package that types one.
    symlinkSync(path.join(root, "node_modules/@gwenjs/kit"), path.join(scope, "kit"), "dir");
    const program = ts.createProgram({
      rootNames: [file],
      options: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ESNext,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
        lib: ["lib.es2022.d.ts", "lib.dom.d.ts"],
        types: [],
        strict: true,
        declaration: true,
        emitDeclarationOnly: true,
        skipLibCheck: true,
      },
    });
    let text = "";
    const { diagnostics } = program.emit(undefined, (_name, content) => {
      text += content;
    });
    const errors = [...ts.getPreEmitDiagnostics(program), ...diagnostics].map((diagnostic) =>
      ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
    );
    return { errors: [...new Set(errors)], text };
  } finally {
    rmSync(kit, { recursive: true, force: true });
  }
}

describe("audio declarations for a kit", () => {
  it("a kit that imports ./module alone names the options and emits the type of a call that it returns", () => {
    const { errors, text } = kitDeclarations();
    expect(errors).toEqual([]);
    expect(text).toMatch(/make: \(\) => .*AudioOptions/);
  });
});
