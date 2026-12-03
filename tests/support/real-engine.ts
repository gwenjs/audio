import type { GwenEngine } from "@gwenjs/core";
import { createRealEngine } from "@gwenjs/core/testing";
import type { RealEngineHandle } from "@gwenjs/core/testing";
import type { CameraState, GwenErrorPayload } from "@gwenjs/schema";
import { createAudioPlugin } from "../../src/index.js";
import type { AudioOptions } from "../../src/index.js";
import { assetsHost, FakeAssets } from "./assets.js";
import { FakeContext } from "./fake-audio.js";
import { cameraHost, FakeCameras, FakeScreens } from "./spatial.js";

const handles: RealEngineHandle[] = [];

/** One real WASM engine with the audio plugin, the assets contract fake and the camera contract fakes. */
export interface RealWorld {
  engine: GwenEngine;
  /** Every payload emitted on `engine.errors`. */
  errors: GwenErrorPayload[];
  assets: FakeAssets;
  cameras: FakeCameras;
  /** `engine.getStats().hookListeners` before the audio plugin was installed. */
  baseline: number;
  /** Runs `frames` frames of `1/60` s. The first call starts the engine. */
  advance(frames: number): Promise<void>;
}

export interface RealAudioWorld extends RealWorld {
  context: FakeContext;
}

async function open(audio: AudioOptions, camera: CameraState | undefined): Promise<RealWorld> {
  const handle = await createRealEngine({ variant: "light", maxEntities: 64 });
  handles.push(handle);
  const { engine } = handle;
  const errors: GwenErrorPayload[] = [];
  engine.errors.on((payload) => errors.push(payload));
  const assets = new FakeAssets();
  const cameras = new FakeCameras();
  if (camera !== undefined) cameras.set("main", camera);
  await engine.use(assetsHost(assets));
  await engine.use(cameraHost(cameras, new FakeScreens()));
  const baseline = engine.getStats().hookListeners;
  await engine.use(createAudioPlugin(audio));
  return {
    engine,
    errors,
    assets,
    cameras,
    baseline,
    advance: (frames) => handle.advance(frames, 1 / 60),
  };
}

/** A real WASM engine whose audio plugin owns a running `FakeContext`. */
export async function openRealWorld(
  options: { camera?: CameraState; audio?: AudioOptions } = {},
): Promise<RealAudioWorld> {
  const context = new FakeContext("running");
  const world = await open({ context: () => context, ...options.audio }, options.camera);
  return { ...world, context };
}

/** A real WASM engine whose audio plugin finds no `AudioContext`: the state is `unavailable`. */
export async function openHeadlessWorld(): Promise<RealWorld> {
  return open({}, undefined);
}

/** Stops every engine opened since the last call, one after the other. Run it in `afterEach`. */
export async function disposeRealWorlds(): Promise<void> {
  for (const handle of handles.splice(0)) await handle.dispose();
}
