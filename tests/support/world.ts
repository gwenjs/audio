import type { GwenEngine } from "@gwenjs/core";
import { defineActor, definePrefab, useActor } from "@gwenjs/core/actor";
import { useSound } from "../../src/index.js";
import type { AudioOptions, SoundHandle, SoundOptions, SoundSource } from "../../src/index.js";
import { FakeContext } from "./fake-audio.js";
import { openAudio } from "./audio.js";
import type { AudioHarness } from "./audio.js";

const Prefab = definePrefab([]);
let counter = 0;

export interface World extends AudioHarness {
  context: FakeContext;
}

/** A running fake context and the audio plugin. */
export async function openWorld(options: { audio?: AudioOptions } = {}): Promise<World> {
  const context = new FakeContext("running");
  const harness = await openAudio({ context: () => context, ...options.audio });
  return { ...harness, context };
}

export interface Emitter {
  handle: SoundHandle;
  despawn(): void;
}

/** Spawns an actor whose factory calls `useSound(source, options)`. */
export async function spawnEmitter(
  engine: GwenEngine,
  source: SoundSource,
  options: SoundOptions = {},
): Promise<Emitter> {
  let handle: SoundHandle | undefined;
  counter += 1;
  const Emitter = defineActor(`sound-emitter-${counter}`, Prefab, () => {
    handle = useSound(source, options);
  });
  await engine.use(Emitter.plugin);
  const actors = engine.run(() => useActor(Emitter));
  const id = actors.spawn();
  if (handle === undefined) throw new Error("the emitter factory did not run");
  return { handle, despawn: () => actors.despawn(id) };
}
