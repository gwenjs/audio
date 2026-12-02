import type { GwenEngine } from "@gwenjs/core";
import { createEngine } from "@gwenjs/core/node";
import type { GwenErrorPayload } from "@gwenjs/schema";
import { createAudioPlugin } from "../../src/index.js";
import type { AudioOptions, AudioService } from "../../src/index.js";

const engines: GwenEngine[] = [];

/** A real light engine of `@gwenjs/core/node`. `releaseEngines` stops it. */
export async function openEngine(): Promise<GwenEngine> {
  const engine = await createEngine({ variant: "light", maxEntities: 64 });
  engines.push(engine);
  return engine;
}

export interface AudioHarness {
  engine: GwenEngine;
  audio: AudioService;
  /** Every payload emitted on `engine.errors`. */
  errors: GwenErrorPayload[];
}

/** An engine with `createAudioPlugin(options)` installed. */
export async function openAudio(options?: AudioOptions): Promise<AudioHarness> {
  const engine = await openEngine();
  const errors: GwenErrorPayload[] = [];
  engine.errors.on((payload) => errors.push(payload));
  await engine.use(createAudioPlugin(options));
  return { engine, audio: engine.inject("audio"), errors };
}

/** Stops every engine opened since the last call. Run it in `afterEach`. */
export async function releaseEngines(): Promise<void> {
  await Promise.all(engines.splice(0).map((engine) => engine.stop()));
}

/** Lets resolved and rejected promises run their callbacks. */
export async function flush(): Promise<void> {
  for (let turn = 0; turn < 5; turn += 1) await Promise.resolve();
}

/** `document.addEventListener` and `removeEventListener` calls, by event type. `restore` undoes the wrap. */
export function watchListeners(): { added: string[]; removed: string[]; restore: () => void } {
  const added: string[] = [];
  const removed: string[] = [];
  const add = document.addEventListener.bind(document);
  const remove = document.removeEventListener.bind(document);
  document.addEventListener = (
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions,
  ) => {
    added.push(type);
    add(type, listener, options);
  };
  document.removeEventListener = (
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | EventListenerOptions,
  ) => {
    removed.push(type);
    remove(type, listener, options);
  };
  return {
    added,
    removed,
    restore() {
      document.addEventListener = add;
      document.removeEventListener = remove;
    },
  };
}
