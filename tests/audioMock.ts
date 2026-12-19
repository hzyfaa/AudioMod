import { vi } from "vitest";

export function mockParameter(value = 0) {
  return { value, cancelScheduledValues: vi.fn(), setTargetAtTime: vi.fn() };
}

export function mockNode() {
  return {
    connect: vi.fn((node: unknown) => node),
    disconnect: vi.fn(),
    gain: mockParameter(1),
    frequency: mockParameter(),
    Q: mockParameter(),
    type: "",
    buffer: null,
  };
}

export class MockAudioContext {
  static instances: MockAudioContext[] = [];
  // Small sample rate keeps synthesized test buffers cheap.
  sampleRate = 100;
  currentTime = 0;
  state = "running";
  onstatechange: (() => void) | null = null;

  destination = mockNode();
  gains: ReturnType<typeof mockNode>[] = [];
  filters: ReturnType<typeof mockNode>[] = [];
  source = mockNode();
  convolver = mockNode();

  createGain = vi.fn(() => {
    const node = mockNode();
    this.gains.push(node);
    return node;
  });

  createBiquadFilter = vi.fn(() => {
    const node = mockNode();
    this.filters.push(node);
    return node;
  });

  createMediaElementSource = vi.fn(() => this.source);
  createConvolver = vi.fn(() => this.convolver);

  createBuffer = vi.fn((channels: number, length: number) => {
    const data = Array.from(
      { length: channels },
      () => new Float32Array(length),
    );
    return { getChannelData: (channel: number) => data[channel] };
  });

  resume = vi.fn(async () => {
    this.state = "running";
  });

  suspend = vi.fn(async () => {
    this.state = "suspended";
  });

  close = vi.fn(async () => {
    this.state = "closed";
  });

  constructor() {
    MockAudioContext.instances.push(this);
  }
}

// jsdom has no file URLs or media playback. Keep these mocks installed until
// React unmounts the player, which also calls pause() and load().
export function mockMediaPlayback() {
  let count = 0;
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL = vi.fn(() => `blob:test-${++count}`);
      static revokeObjectURL = vi.fn();
    },
  );
  vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(
    async function (this: HTMLMediaElement) {
      Object.defineProperty(this, "paused", {
        configurable: true,
        value: false,
      });
      this.dispatchEvent(new Event("play"));
    },
  );
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    Object.defineProperty(this, "paused", { configurable: true, value: true });
    this.dispatchEvent(new Event("pause"));
  });
}
