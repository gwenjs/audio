import type { GwenConfigIssue } from "@gwenjs/schema";
import type { AudioOptions } from "./types.js";

const OWNER = "@gwenjs/audio";
/** Build feature `simulationHold`: no define means on. */
const SIM_HOLD = typeof __GWEN_SIM_HOLD__ !== "undefined" ? __GWEN_SIM_HOLD__ : true;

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
  if (typeof pauseOnHidden !== "boolean") {
    issues.push(issue("pauseOnHidden", "a boolean", pauseOnHidden));
  }
  if (typeof listenerViewport !== "string" || listenerViewport === "") {
    issues.push(issue("listenerViewport", "a non-empty string", listenerViewport));
  }
  if (context !== undefined && typeof context !== "function") {
    issues.push(issue("context", "a function returning an audio context", context));
  }
  return issues;
}
