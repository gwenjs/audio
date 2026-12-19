import type { GwenConfigIssue } from "@gwenjs/schema";
import type { AudioOptions } from "./types.js";

const OWNER = "@gwenjs/audio";
/** Build feature `simulationHold`: no define means on. */
const SIM_HOLD = typeof __GWEN_SIM_HOLD__ !== "undefined" ? __GWEN_SIM_HOLD__ : true;
/** Module flag of `audioTimeScale`, declared in `module.ts`: no define means on. */
declare const __GWEN_AUDIO_TIMESCALE__: boolean | undefined;
const TIMESCALE = typeof __GWEN_AUDIO_TIMESCALE__ !== "undefined" ? __GWEN_AUDIO_TIMESCALE__ : true;

function describe(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (typeof value === "object") return "object";
  return `${typeof value} ${String(value)}`;
}

function isUnitInterval(value: unknown): boolean {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
}

function issue(path: string, expected: string, received: unknown): GwenConfigIssue {
  return { path, expected, received: describe(received), owner: OWNER };
}

/** The issue of a `followTimeScale` value, or none. Called in dev or with the feature on. */
function followIssue(path: string, value: unknown): GwenConfigIssue[] {
  if (value === undefined) return [];
  if (!TIMESCALE) {
    const off =
      'nothing: "audioTimeScale" is off (set features.audioTimeScale = true in gwen.config.ts)';
    return [issue(path, off, value)];
  }
  return typeof value === "boolean" ? [] : [issue(path, "a boolean", value)];
}

function validateBuses(buses: unknown): GwenConfigIssue[] {
  if (typeof buses !== "object" || buses === null || Array.isArray(buses)) {
    return [issue("buses", "an object of bus options", buses)];
  }
  const issues: GwenConfigIssue[] = [];
  for (const [name, bus] of Object.entries(buses)) {
    if (name === "master") {
      issues.push(issue("buses.master", "a bus name other than master (use masterVolume)", bus));
      continue;
    }
    if (typeof bus !== "object" || bus === null || Array.isArray(bus)) {
      issues.push(issue(`buses.${name}`, "an object", bus));
      continue;
    }
    const volume: unknown = Reflect.get(bus, "volume");
    if (volume !== undefined && !isUnitInterval(volume)) {
      issues.push(issue(`buses.${name}.volume`, "a number from 0 to 1", volume));
    }
    const muted: unknown = Reflect.get(bus, "muted");
    if (muted !== undefined && typeof muted !== "boolean") {
      issues.push(issue(`buses.${name}.muted`, "a boolean", muted));
    }
    const ignorePause = SIM_HOLD && "ignorePause" in bus ? bus.ignorePause : undefined;
    if (ignorePause !== undefined && typeof ignorePause !== "boolean") {
      issues.push(issue(`buses.${name}.ignorePause`, "a boolean", ignorePause));
    }
    if (TIMESCALE || __GWEN_DEV__) {
      const follow = "followTimeScale" in bus ? bus.followTimeScale : undefined;
      issues.push(...followIssue(`buses.${name}.followTimeScale`, follow));
    }
  }
  return issues;
}

/** Issues of an options object, in a fixed field order. Runs before `setup()`. */
export function validateAudioOptions(options: Readonly<AudioOptions>): readonly GwenConfigIssue[] {
  const issues: GwenConfigIssue[] = [];
  const { masterVolume, buses, pauseOnHidden, listenerViewport, context } = options;
  if (!isUnitInterval(masterVolume)) {
    issues.push(issue("masterVolume", "a number from 0 to 1", masterVolume));
  }
  issues.push(...validateBuses(buses));
  if (TIMESCALE || __GWEN_DEV__)
    issues.push(...followIssue("followTimeScale", options.followTimeScale));
  if (typeof pauseOnHidden !== "boolean") {
    issues.push(issue("pauseOnHidden", "a boolean", pauseOnHidden));
  }
  if (options.spatial !== undefined && typeof options.spatial !== "boolean") {
    issues.push(issue("spatial", "a boolean", options.spatial));
  }
  if (typeof listenerViewport !== "string" || listenerViewport === "") {
    issues.push(issue("listenerViewport", "a non-empty string", listenerViewport));
  }
  if (context !== undefined && typeof context !== "function") {
    issues.push(issue("context", "a function returning an audio context", context));
  }
  return issues;
}
