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

type ResumeMode = "resolve" | "reject" | "defer";

/** A recording `AudioContextLike`. `resume()` resolves, rejects or waits for `settle()`. */
export class FakeContext implements AudioContextLike {
  state: "running" | "suspended" | "closed" | "interrupted";
  readonly currentTime = 0;
  readonly destination = { kind: "destination" };
  readonly listener = { kind: "listener" };
  readonly gains: FakeGain[] = [];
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
