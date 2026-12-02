import type { AudioContextLike, GainNodeLike } from "../../src/types.js";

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

/** A recording `AudioContextLike`. `resume()` resolves at once. */
export class FakeContext implements AudioContextLike {
  state: "running" | "suspended" | "closed" | "interrupted";
  readonly currentTime = 0;
  readonly destination = { kind: "destination" };
  readonly listener = { kind: "listener" };
  readonly gains: FakeGain[] = [];
  closeCalls = 0;

  constructor(initial: "running" | "suspended" = "suspended") {
    this.state = initial;
  }

  resume(): Promise<void> {
    this.state = "running";
    return Promise.resolve();
  }
  suspend(): Promise<void> {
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
  createBufferSource(): unknown {
    return {};
  }
  createStereoPanner(): unknown {
    return {};
  }
  createPanner(): unknown {
    return {};
  }
}
