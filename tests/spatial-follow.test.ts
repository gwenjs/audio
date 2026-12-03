import { afterEach, describe, expect, it } from "vitest";
import { FakeBuffer, FakeContext, FakeGain } from "./support/fake-audio.js";
import { openAudio, openEngine, releaseEngines } from "./support/audio.js";
import { orthographic, perspective } from "./support/spatial.js";
import { frame, openWorld, spawnEmitter } from "./support/world.js";
import { createAudioPlugin } from "../src/index.js";

afterEach(releaseEngines);

describe("spatial follow", () => {
  it("an actor sound at x=100 pans right with the camera at x=0 and left after the camera moves to x=200 with no new play()", async () => {
    const { engine, context, cameras } = await openWorld({ camera: orthographic(0) });
    const emitter = await spawnEmitter(engine, new FakeBuffer());
    emitter.handle.play();
    expect(context.stereoPanners).toHaveLength(1);
    expect(context.sources).toHaveLength(1);
    await frame(engine);
    expect(context.stereoPanners[0]?.pan.value).toBeCloseTo(0.25, 5);
    cameras.set("main", orthographic(200));
    await engine.advance(1 / 60);
    expect(context.stereoPanners[0]?.pan.value).toBeCloseTo(-0.25, 5);
    expect(context.sources).toHaveLength(1);
  });

  it("the pan scale is the viewport width in world units: pixels over zoom", async () => {
    const { engine, context } = await openWorld({
      camera: orthographic(0, { zoom: 2 }),
      pixels: { width: 400, height: 300 },
    });
    const emitter = await spawnEmitter(engine, new FakeBuffer(), {}, { x: 50, y: 0 });
    emitter.handle.play();
    expect(context.stereoPanners).toHaveLength(1);
    await frame(engine);
    expect(context.stereoPanners[0]?.pan.value).toBeCloseTo(0.5, 5);
    const far = await spawnEmitter(engine, new FakeBuffer(), {}, { x: 5000, y: 0 });
    far.handle.play();
    await engine.advance(1 / 60);
    expect(context.stereoPanners[1]?.pan.value).toBe(1);
  });

  it("a perspective camera creates a PannerNode with rolloffFactor 0 without maxDistance", async () => {
    const { engine, context } = await openWorld({ camera: perspective({ x: 0, y: 0, z: 0 }) });
    const emitter = await spawnEmitter(engine, new FakeBuffer());
    emitter.handle.play();
    expect(context.panners).toHaveLength(1);
    expect(context.stereoPanners).toHaveLength(0);
    const panner = context.panners[0];
    expect(panner?.rolloffFactor).toBe(0);
    expect(panner?.distanceModel).toBe("linear");
    expect(panner?.refDistance).toBe(1);
    expect(panner?.maxDistance).toBe(10000);
  });

  it("maxDistance sets the linear model and maxDistance on the panner", async () => {
    const { engine, context } = await openWorld({ camera: perspective({ x: 0, y: 0, z: 0 }) });
    const emitter = await spawnEmitter(engine, new FakeBuffer(), { maxDistance: 40 });
    emitter.handle.play();
    expect(context.panners).toHaveLength(1);
    const panner = context.panners[0];
    expect(panner?.distanceModel).toBe("linear");
    expect(panner?.maxDistance).toBe(40);
    expect(panner?.rolloffFactor).toBe(1);
    expect(panner?.refDistance).toBe(1);
  });

  it("no camera plugin gives a listener at the origin and the sound still plays", async () => {
    const context = new FakeContext("running");
    const { engine, errors } = await openAudio({ context: () => context });
    const emitter = await spawnEmitter(engine, new FakeBuffer());
    emitter.handle.play();
    expect(context.sources.map((source) => source.starts)).toEqual([1]);
    await frame(engine);
    const listener = context.listener;
    expect([listener.positionX.value, listener.positionY.value, listener.positionZ.value]).toEqual([
      0, 0, 0,
    ]);
    expect([listener.forwardX.value, listener.forwardY.value, listener.forwardZ.value]).toEqual([
      0, 0, -1,
    ]);
    expect([listener.upX.value, listener.upY.value, listener.upZ.value]).toEqual([0, 1, 0]);
    expect(context.stereoPanners[0]?.pan.value).toBe(0);
    expect(errors).toEqual([]);
  });

  it("a higher-priority camera on another viewport does not become the listener", async () => {
    const { engine, context, cameras } = await openWorld({ camera: orthographic(0) });
    cameras.set("minimap", orthographic(900, { viewportId: "minimap", priority: 9 }));
    const emitter = await spawnEmitter(engine, new FakeBuffer());
    emitter.handle.play();
    expect(context.stereoPanners).toHaveLength(1);
    await frame(engine);
    expect(context.stereoPanners[0]?.pan.value).toBeCloseTo(0.25, 5);
  });

  it("listenerViewport chooses the viewport whose camera is the listener", async () => {
    const { engine, context, cameras } = await openWorld({
      camera: orthographic(0),
      audio: { listenerViewport: "p2" },
    });
    cameras.set("p2", orthographic(300, { viewportId: "p2" }));
    const emitter = await spawnEmitter(engine, new FakeBuffer());
    emitter.handle.play();
    expect(context.stereoPanners).toHaveLength(1);
    await frame(engine);
    expect(context.stereoPanners[0]?.pan.value).toBeCloseTo(-0.5, 5);
  });

  it("2D maxDistance attenuates linearly to 0", async () => {
    const { engine, context } = await openWorld({ camera: orthographic(0) });
    const near = await spawnEmitter(
      engine,
      new FakeBuffer(),
      { maxDistance: 200 },
      { x: 50, y: 0 },
    );
    const edge = await spawnEmitter(
      engine,
      new FakeBuffer(),
      { maxDistance: 100 },
      { x: 100, y: 0 },
    );
    const beyond = await spawnEmitter(
      engine,
      new FakeBuffer(),
      { maxDistance: 100 },
      { x: 300, y: 0 },
    );
    for (const emitter of [near, edge, beyond]) emitter.handle.play();
    expect(context.sources).toHaveLength(3);
    await frame(engine);
    const gains = context.stereoPanners.map((panner) => panner.connections[0]);
    expect(gains.map((gain) => (gain instanceof FakeGain ? gain.gain.value : Number.NaN))).toEqual([
      0.75, 0, 0,
    ]);
  });

  it("an absent or inactive camera state on listenerViewport falls back to the origin listener", async () => {
    const { engine, context, cameras } = await openWorld({ camera: orthographic(0) });
    const emitter = await spawnEmitter(engine, new FakeBuffer());
    emitter.handle.play();
    expect(context.stereoPanners).toHaveLength(1);
    await frame(engine);
    expect(context.stereoPanners[0]?.pan.value).toBeCloseTo(0.25, 5);
    cameras.set("main", orthographic(-100, { active: false }));
    await engine.advance(1 / 60);
    expect(context.stereoPanners[0]?.pan.value).toBe(0);
    expect(context.listener.positionX.value).toBe(0);
    cameras.set("main", orthographic(0));
    await engine.advance(1 / 60);
    expect(context.stereoPanners[0]?.pan.value).toBeCloseTo(0.25, 5);
    cameras.clearFrame();
    await engine.advance(1 / 60);
    expect(context.stereoPanners[0]?.pan.value).toBe(0);
    expect([context.listener.positionX.value, context.listener.forwardZ.value]).toEqual([0, -1]);
  });

  it("a perspective camera moves the listener and orients it by the YXZ Euler", async () => {
    const { engine, context } = await openWorld({
      camera: perspective({ x: 1, y: 2, z: 3 }, { x: 0, y: Math.PI / 2, z: 0 }),
    });
    const emitter = await spawnEmitter(engine, new FakeBuffer(), {}, { x: 4, y: 5 });
    emitter.handle.play();
    expect(context.panners).toHaveLength(1);
    await frame(engine);
    const listener = context.listener;
    expect([listener.positionX.value, listener.positionY.value, listener.positionZ.value]).toEqual([
      1, 2, 3,
    ]);
    expect(listener.forwardX.value).toBeCloseTo(-1, 5);
    expect(listener.forwardY.value).toBeCloseTo(0, 5);
    expect(listener.forwardZ.value).toBeCloseTo(0, 5);
    expect(listener.upY.value).toBeCloseTo(1, 5);
    const panner = context.panners[0];
    expect([panner?.positionX.value, panner?.positionY.value, panner?.positionZ.value]).toEqual([
      4, 5, 0,
    ]);
  });

  it("a position callback is read at each engine:render", async () => {
    const { engine, context } = await openWorld({ camera: orthographic(0) });
    let x = 0;
    const emitter = await spawnEmitter(
      engine,
      new FakeBuffer(),
      { position: () => ({ x, y: 0, z: 0 }) },
      { x: 700, y: 0 },
    );
    emitter.handle.play();
    expect(context.stereoPanners).toHaveLength(1);
    await frame(engine);
    expect(context.stereoPanners[0]?.pan.value).toBe(0);
    x = 200;
    await engine.advance(1 / 60);
    expect(context.stereoPanners[0]?.pan.value).toBeCloseTo(0.5, 5);
  });

  it("stop() disconnects the source and the render update skips it", async () => {
    const { engine, context, cameras } = await openWorld({ camera: orthographic(0) });
    const emitter = await spawnEmitter(engine, new FakeBuffer());
    emitter.handle.play();
    expect(context.sources).toHaveLength(1);
    await frame(engine);
    const before = context.stereoPanners[0]?.pan.value;
    emitter.handle.stop();
    expect(context.sources[0]?.stops).toBe(1);
    expect(context.sources[0]?.disconnects).toBe(1);
    expect(context.stereoPanners[0]?.disconnects).toBe(1);
    cameras.set("main", orthographic(200));
    await engine.advance(1 / 60);
    expect(context.stereoPanners[0]?.pan.value).toBe(before);
  });

  it("a source that ended is dropped from the render update", async () => {
    const { engine, context, cameras } = await openWorld({ camera: orthographic(0) });
    const emitter = await spawnEmitter(engine, new FakeBuffer());
    emitter.handle.play();
    expect(context.sources).toHaveLength(1);
    await frame(engine);
    context.sources[0]?.end();
    const before = context.stereoPanners[0]?.pan.value;
    cameras.set("main", orthographic(200));
    await engine.advance(1 / 60);
    expect(context.stereoPanners[0]?.pan.value).toBe(before);
    expect(context.stereoPanners[0]?.disconnects).toBe(1);
  });

  it("two engines keep their own listener and their own sources", async () => {
    const a = await openWorld({ camera: orthographic(0) });
    const b = await openWorld({ camera: orthographic(200) });
    const first = await spawnEmitter(a.engine, new FakeBuffer());
    const second = await spawnEmitter(b.engine, new FakeBuffer());
    first.handle.play();
    second.handle.play();
    expect([a.context.sources.length, b.context.sources.length]).toEqual([1, 1]);
    await frame(a.engine);
    await frame(b.engine);
    expect(a.context.stereoPanners[0]?.pan.value).toBeCloseTo(0.25, 5);
    expect(b.context.stereoPanners[0]?.pan.value).toBeCloseTo(-0.25, 5);
  });

  it("unuse removes the engine:render listener", async () => {
    const engine = await openEngine();
    const before = engine.getStats().hookListeners;
    await engine.use(createAudioPlugin({ context: () => new FakeContext("running") }));
    expect(engine.getStats().hookListeners).toBeGreaterThan(before);
    await engine.unuse("@gwenjs/audio");
    expect(engine.getStats().hookListeners).toBe(before);
  });
});
