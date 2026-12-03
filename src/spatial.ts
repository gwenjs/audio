import type { CameraState, CameraStateStore, ScreenInfoStore } from "@gwenjs/schema";
import type { ListenerLike, PannerLike, SoundPosition, StereoPannerLike } from "./types.js";

/** Where the listener is and what it faces. `halfWidth` is half the viewport width in world units (2D). */
export interface ListenerPose {
  mode: "2d" | "3d";
  x: number;
  y: number;
  z: number;
  forwardX: number;
  forwardY: number;
  forwardZ: number;
  upX: number;
  upY: number;
  upZ: number;
  halfWidth: number;
}

/** A pose at the origin facing -Z, in 2D, with no pan scale. Used when no camera is available. */
export function originPose(into: ListenerPose): ListenerPose {
  into.mode = "2d";
  into.x = into.y = into.z = 0;
  into.forwardX = into.forwardY = 0;
  into.forwardZ = -1;
  into.upX = into.upZ = 0;
  into.upY = 1;
  into.halfWidth = 0;
  return into;
}

export function createPose(): ListenerPose {
  return originPose({
    mode: "2d",
    x: 0,
    y: 0,
    z: 0,
    forwardX: 0,
    forwardY: 0,
    forwardZ: -1,
    upX: 0,
    upY: 1,
    upZ: 0,
    halfWidth: 0,
  });
}

/**
 * Reads the listener from the camera of one viewport. An absent or inactive state gives the origin.
 * An orthographic camera is 2D and `zoom` is pixels per world unit, so half the viewport width in
 * world units is `pixels.width / zoom / 2`. A perspective camera is 3D and its Euler is YXZ.
 */
export function readPose(
  into: ListenerPose,
  cameras: CameraStateStore | undefined,
  screens: ScreenInfoStore | undefined,
  viewportId: string,
): ListenerPose {
  const camera: CameraState | undefined = cameras?.get(viewportId);
  if (camera === undefined || !camera.active) return originPose(into);
  const { position, rotation } = camera.worldTransform;
  if (camera.projection.type === "orthographic") {
    originPose(into);
    into.x = position.x;
    into.y = position.y;
    into.z = position.z;
    const pixels = screens?.getOrCreateInfo(viewportId).pixels.width ?? 0;
    const half = pixels / camera.projection.zoom / 2;
    into.halfWidth = Number.isFinite(half) && half > 0 ? half : 0;
    return into;
  }
  const cx = Math.cos(rotation.x);
  const sx = Math.sin(rotation.x);
  const cy = Math.cos(rotation.y);
  const sy = Math.sin(rotation.y);
  const cz = Math.cos(rotation.z);
  const sz = Math.sin(rotation.z);
  into.mode = "3d";
  into.x = position.x;
  into.y = position.y;
  into.z = position.z;
  into.halfWidth = 0;
  into.forwardX = -sy * cx;
  into.forwardY = sx;
  into.forwardZ = -cy * cx;
  into.upX = -cy * sz + sy * sx * cz;
  into.upY = cx * cz;
  into.upZ = sy * sz + cy * sx * cz;
  return into;
}

/** Writes a pose to the Web Audio listener. */
export function writeListener(listener: ListenerLike, pose: ListenerPose): void {
  listener.positionX.value = pose.x;
  listener.positionY.value = pose.y;
  listener.positionZ.value = pose.z;
  listener.forwardX.value = pose.forwardX;
  listener.forwardY.value = pose.forwardY;
  listener.forwardZ.value = pose.forwardZ;
  listener.upX.value = pose.upX;
  listener.upY.value = pose.upY;
  listener.upZ.value = pose.upZ;
}

/** A `PannerNode` whose defaults (inverse model, rolloff 1) would attenuate: set all four fields. */
export function configurePanner(panner: PannerLike, maxDistance: number | undefined): void {
  panner.distanceModel = "linear";
  panner.refDistance = 1;
  panner.maxDistance = maxDistance ?? 10000;
  panner.rolloffFactor = maxDistance === undefined ? 0 : 1;
}

/** Linear gain from `1` at the listener to `0` at `maxDistance` and beyond. */
export function attenuation(distance: number, maxDistance: number | undefined): number {
  if (maxDistance === undefined) return 1;
  return Math.max(0, 1 - distance / maxDistance);
}

/** 2D stereo pan of a source `dx` world units right of the listener. 0 when the scale is unknown. */
export function pan2d(dx: number, halfWidth: number): number {
  if (halfWidth <= 0) return 0;
  return Math.min(1, Math.max(-1, dx / halfWidth));
}

/** Applies a pose to one source and returns the distance gain (2D only; 1 in 3D, the panner attenuates). */
export function applySource(
  node: StereoPannerLike | PannerLike,
  position: SoundPosition,
  pose: ListenerPose,
  maxDistance: number | undefined,
): number {
  if ("pan" in node) {
    if (pose.mode !== "2d") return 1;
    node.pan.value = pan2d(position.x - pose.x, pose.halfWidth);
    return attenuation(Math.hypot(position.x - pose.x, position.y - pose.y), maxDistance);
  }
  if (pose.mode !== "3d") return 1;
  node.positionX.value = position.x;
  node.positionY.value = position.y;
  node.positionZ.value = position.z;
  return 1;
}
