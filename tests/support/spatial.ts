import { definePlugin } from "@gwenjs/kit/plugin";
import type {
  CameraState,
  CameraStateStore,
  ScreenInfoStore,
  ViewportBounds,
  ViewportPixels,
  ViewportScreenInfo,
} from "@gwenjs/schema";

/** A camera state with the fields a test does not care about filled in. */
export function orthographic(
  x: number,
  options: { zoom?: number; viewportId?: string; active?: boolean; priority?: number } = {},
): CameraState {
  return {
    worldTransform: { position: { x, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 } },
    projection: { type: "orthographic", zoom: options.zoom ?? 1, near: -1, far: 1 },
    viewportId: options.viewportId ?? "main",
    active: options.active ?? true,
    priority: options.priority ?? 0,
  };
}

/** A perspective camera at `position`, rotated by `rotation` (radians, YXZ). */
export function perspective(
  position: { x: number; y: number; z: number },
  rotation = { x: 0, y: 0, z: 0 },
  viewportId = "main",
): CameraState {
  return {
    worldTransform: { position, rotation },
    projection: { type: "perspective", fov: Math.PI / 3, near: 0.1, far: 1000 },
    viewportId,
    active: true,
    priority: 0,
  };
}

export class FakeCameras implements CameraStateStore {
  private readonly states = new Map<string, CameraState>();
  set(viewportId: string, state: CameraState): void {
    this.states.set(viewportId, state);
  }
  get(viewportId: string): CameraState | undefined {
    return this.states.get(viewportId);
  }
  getAll(): ReadonlyMap<string, CameraState> {
    return this.states;
  }
  clearFrame(): void {
    this.states.clear();
  }
}

export class FakeScreens implements ScreenInfoStore {
  readonly devicePixelRatio = 1;
  private readonly infos = new Map<string, ViewportScreenInfo>();
  constructor(private readonly pixels: ViewportPixels = { width: 800, height: 600 }) {}
  registerBoundsProvider(): void {}
  hasBoundsProvider(): boolean {
    return false;
  }
  computeBoundsFor(): ViewportBounds | undefined {
    return undefined;
  }
  setContainerSize(): void {}
  getOrCreateInfo(viewportId: string): ViewportScreenInfo {
    const known = this.infos.get(viewportId);
    if (known !== undefined) return known;
    const info: ViewportScreenInfo = { pixels: this.pixels, dpr: 1, bounds: undefined };
    this.infos.set(viewportId, info);
    return info;
  }
  removeViewport(viewportId: string): void {
    this.infos.delete(viewportId);
  }
  computeAllBounds(): void {}
}

/** A local host plugin that provides the camera and screen contracts (no `@gwenjs/app`, no renderer package). */
export function cameraHost(cameras: FakeCameras, screens: FakeScreens) {
  return definePlugin({ provides: ["cameraManager", "screenService"] }, () => ({
    name: "test-camera-host",
    setup(engine) {
      engine.provide("cameraManager", cameras);
      engine.provide("screenService", screens);
    },
  }))();
}
