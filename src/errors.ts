import { GwenError } from "@gwenjs/schema";
import type { GwenPluginEngine } from "@gwenjs/schema";

/** Error codes of the audio plugin. Both are reported as `engine.errors` warnings, never thrown. */
export const AudioErrorCodes = {
  BUS_UNKNOWN: "AUDIO:BUS_UNKNOWN",
  ASSET_NOT_LOADED: "AUDIO:ASSET_NOT_LOADED",
} as const;

export type AudioErrorCode = (typeof AudioErrorCodes)[keyof typeof AudioErrorCodes];

const HINTS: Record<AudioErrorCode, string> = {
  "AUDIO:BUS_UNKNOWN": "Declare the bus in createAudioPlugin({ buses }).",
  "AUDIO:ASSET_NOT_LOADED": "Register the ref with useAsset(ref) in the scene factory.",
};

/** Base class of the errors of `@gwenjs/audio`. */
export class GwenAudioError extends GwenError {
  static readonly docsBase = "https://gwenjs.github.io/audio";

  constructor(
    code: AudioErrorCode,
    what: string,
    options?: { composable?: string; cause?: unknown },
  ) {
    super(code, what, {
      ...options,
      hint: __GWEN_DEV__ ? HINTS[code] : undefined,
    });
    this.name = "GwenAudioError";
  }
}

/** Reports `code` on `engine.errors` at level `warning`. Never throws. */
export function reportWarning(
  engine: { errors: Pick<GwenPluginEngine["errors"], "emit"> },
  code: AudioErrorCode,
  what: string,
  composable: string,
): void {
  const error = new GwenAudioError(code, what, { composable });
  engine.errors.emit({
    level: "warning",
    code: error.code,
    message: error.message,
    source: "@gwenjs/audio",
    error,
  });
}
