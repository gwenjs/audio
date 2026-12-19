import type { AudioContextLike, GainNodeLike } from "../../src/types.js";

export class FakeParam {
  value = 0;
}

export class FakeBuffer implements AudioBuffer {
  readonly duration = 1;
  readonly length = 44100;
  readonly numberOfChannels = 1;
  readonly sampleRate = 44100;
  copyFromChannel(): void {}
  copyToChannel(): void {}
  getChannelData(): Float32Array<ArrayBuffer> {
    return new Float32Array(1);
  }
}

/** Records one `AudioBufferSourceNode`. `end()` plays the part of the platform firing `ended`. */
export class FakeSource {
  buffer: AudioBuffer | null = null;
  loop = false;
  onended: ((event: Event) => void) | null = null;
  /** 0 freezes the playhead, 1 is normal speed. */
  readonly playbackRate = { value: 1 };
  starts = 0;
  stops = 0;
  disconnects = 0;
  readonly connections: unknown[] = [];
  connect(destination: unknown): unknown {
    this.connections.push(destination);
    return destination;
  }
  disconnect(): void {
    this.disconnects += 1;
  }
  start(): void {
    this.starts += 1;
  }
  stop(): void {
    this.stops += 1;
  }
  end(): void {
    this.onended?.(new Event("ended"));
  }
}

export class FakeStereoPanner {
  readonly pan = new FakeParam();
  disconnects = 0;
  readonly connections: unknown[] = [];
  connect(destination: unknown): unknown {
    this.connections.push(destination);
    return destination;
  }
  disconnect(): void {
    this.disconnects += 1;
  }
}

/** A `PannerNode` at the W3C defaults: it attenuates until the plugin overrides them. */
export class FakePanner {
  distanceModel: "linear" | "inverse" | "exponential" = "inverse";
  refDistance = 1;
  maxDistance = 10000;
  rolloffFactor = 1;
  readonly positionX = new FakeParam();
  readonly positionY = new FakeParam();
  readonly positionZ = new FakeParam();
  disconnects = 0;
  readonly connections: unknown[] = [];
  connect(destination: unknown): unknown {
    this.connections.push(destination);
    return destination;
  }
  disconnect(): void {
    this.disconnects += 1;
  }
}

export class FakeListener {
  readonly positionX = new FakeParam();
  readonly positionY = new FakeParam();
  readonly positionZ = new FakeParam();
  readonly forwardX = new FakeParam();
  readonly forwardY = new FakeParam();
  readonly forwardZ = new FakeParam();
  readonly upX = new FakeParam();
  readonly upY = new FakeParam();
  readonly upZ = new FakeParam();
}

export class FakeGain implements GainNodeLike {
  readonly gain = { value: 1 };
  readonly connections: unknown[] = [];
  disconnects = 0;
  connect(destination: unknown): unknown {
    this.connections.push(destination);
    return destination;
  }
  disconnect(): void {
    this.disconnects += 1;
  }
}

type ResumeMode = "resolve" | "reject" | "defer";

/** A recording `AudioContextLike`. `resume()` resolves, rejects or waits for `settle()`. */
export class FakeContext implements AudioContextLike {
  state: "running" | "suspended" | "closed" | "interrupted";
  readonly currentTime = 0;
  readonly destination = { kind: "destination" };
  readonly listener = new FakeListener();
  readonly gains: FakeGain[] = [];
  readonly sources: FakeSource[] = [];
  readonly stereoPanners: FakeStereoPanner[] = [];
  readonly panners: FakePanner[] = [];
  resumeCalls = 0;
  suspendCalls = 0;
  closeCalls = 0;
  mode: ResumeMode;
  private readonly waiting: Array<() => void> = [];

  constructor(initial: "running" | "suspended" = "suspended", mode: ResumeMode = "resolve") {
    this.state = initial;
    this.mode = mode;
  }

  resume(): Promise<void> {
    this.resumeCalls += 1;
    if (this.mode === "reject") return Promise.reject(new Error("NotAllowedError"));
    if (this.mode === "resolve") {
      this.state = "running";
      return Promise.resolve();
    }
    return new Promise((ok) => this.waiting.push(ok));
  }
  /** Resolves every pending `resume()`. */
  settle(): void {
    this.state = "running";
    for (const pending of this.waiting.splice(0)) pending();
  }
  suspend(): Promise<void> {
    this.suspendCalls += 1;
    this.state = "suspended";
    return Promise.resolve();
  }
  close(): Promise<void> {
    this.closeCalls += 1;
    this.state = "closed";
    return Promise.resolve();
  }
  createGain(): FakeGain {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain;
  }
  createBufferSource(): FakeSource {
    const source = new FakeSource();
    this.sources.push(source);
    return source;
  }
  createStereoPanner(): FakeStereoPanner {
    const panner = new FakeStereoPanner();
    this.stereoPanners.push(panner);
    return panner;
  }
  createPanner(): FakePanner {
    const panner = new FakePanner();
    this.panners.push(panner);
    return panner;
  }
}
