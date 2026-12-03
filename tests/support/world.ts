import type { GwenEngine } from "@gwenjs/core";
import { defineActor, definePrefab, useActor, useTransform } from "@gwenjs/core/actor";
import type { CameraState } from "@gwenjs/schema";
import { useSound } from "../../src/index.js";
import type { AudioOptions, SoundHandle, SoundOptions, SoundSource } from "../../src/index.js";
import { FakeContext } from "./fake-audio.js";
import { openAudio } from "./audio.js";
import type { AudioHarness } from "./audio.js";
import { cameraHost, FakeCameras, FakeScreens } from "./spatial.js";

const Prefab = definePrefab([]);
let counter = 0;

export interface World extends AudioHarness {
  context: FakeContext;
  cameras: FakeCameras;
  screens: FakeScreens;
}

/** A running fake context, the audio plugin, and a local host providing the camera and screen contracts. */
export async function openWorld(
  options: {
    camera?: CameraState;
    audio?: AudioOptions;
    pixels?: { width: number; height: number };
  } = {},
): Promise<World> {
  const context = new FakeContext("running");
  const harness = await openAudio({ context: () => context, ...options.audio });
  const cameras = new FakeCameras();
  if (options.camera !== undefined) cameras.set("main", options.camera);
  const screens = new FakeScreens(options.pixels);
  await harness.engine.use(cameraHost(cameras, screens));
  return { ...harness, context, cameras, screens };
}

/** Runs one frame, so `engine:render` fires. */
export async function frame(engine: GwenEngine): Promise<void> {
  await engine.startExternal();
  await engine.advance(1 / 60);
}

export interface Emitter {
  handle: SoundHandle;
  despawn(): void;
}

/** Spawns an actor at `x, y` whose factory calls `useSound(source, options)`. */
export async function spawnEmitter(
  engine: GwenEngine,
  source: SoundSource,
  options: SoundOptions = {},
  at: { x: number; y: number } = { x: 100, y: 0 },
): Promise<Emitter> {
  let handle: SoundHandle | undefined;
  counter += 1;
  const Emitter = defineActor(`sound-emitter-${counter}`, Prefab, () => {
    useTransform().setPosition(at.x, at.y);
    handle = useSound(source, options);
  });
  await engine.use(Emitter.plugin);
  const actors = engine.run(() => useActor(Emitter));
  const id = actors.spawn();
  if (handle === undefined) throw new Error("the emitter factory did not run");
  return { handle, despawn: () => actors.despawn(id) };
}
