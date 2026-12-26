const test = require("node:test");
const assert = require("node:assert/strict");
const { AudioEditingEngine, applyAudioFades, createOscillatorPreview } = require("../../../.pw-platform-tests/platform-web/src/audioEditing.js");

test("audio engine exports valid interleaved stereo PCM WAV", async () => {
  const engine = new AudioEditingEngine();
  const left = Float32Array.from([-1, 0, 1]);
  const right = Float32Array.from([1, 0, -1]);
  const blob = engine.encodeWAVChannels([left, right], 48000);
  const buffer = await blob.arrayBuffer();
  const view = new DataView(buffer);

  assert.equal(blob.type, "audio/wav");
  assert.equal(view.getUint16(20, true), 1);
  assert.equal(view.getUint16(22, true), 2);
  assert.equal(view.getUint32(24, true), 48000);
  assert.equal(view.getUint16(32, true), 4);
  assert.equal(view.getUint16(34, true), 16);
  assert.equal(view.getUint32(40, true), 12);
  assert.equal(view.getInt16(44, true), -32768);
  assert.equal(view.getInt16(46, true), 32767);
  assert.equal(view.getInt16(48, true), 0);
  assert.equal(view.getInt16(50, true), 0);
  assert.equal(view.getInt16(52, true), 32767);
  assert.equal(view.getInt16(54, true), -32768);
});

test("audio engine rejects invalid channel buffers", () => {
  const engine = new AudioEditingEngine();
  assert.throws(() => engine.encodeWAVChannels([], 44100), /empty or inconsistent/i);
  assert.throws(
    () => engine.encodeWAVChannels([new Float32Array([0, 1]), new Float32Array([0])], 44100),
    /empty or inconsistent/i,
  );
  assert.throws(
    () => engine.encodeWAVChannels([new Float32Array([0])], 0),
    /sample rate/i,
  );
});

test("audio synthesis reports unsupported outside browser environments", () => {
  const engine = new AudioEditingEngine();
  const result = engine.generateTone(440);
  assert.equal(result.note, "A4");
  assert.equal(result.status, "unsupported");
});

test("audio fades are applied to copied channels without mutating source samples", () => {
  const source = Float32Array.from([1, 1, 1, 1, 1]);
  const [faded] = applyAudioFades([source], 1, {
    fadeInSeconds: 2,
    fadeOutSeconds: 2,
  });
  assert.deepEqual(Array.from(faded), [0, 1, 1, 1, 0]);
  assert.deepEqual(Array.from(source), [1, 1, 1, 1, 1]);
});

test("audio fades reject durations longer than the selected segment", () => {
  assert.throws(
    () => applyAudioFades([new Float32Array(5)], 1, {
      fadeInSeconds: 3,
      fadeOutSeconds: 3,
    }),
    /exceed the selected audio segment/i,
  );
});

test("audio engine decodes once and exports multiple selected segments", async () => {
  const originalWindow = global.window;
  const originalDocument = global.document;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  const channels = [
    Float32Array.from([0, 0.25, 0.5, 0.75]),
    Float32Array.from([1, 0.75, 0.5, 0.25]),
  ];
  const listeners = new Map();
  const audioElement = {
    duration: 4,
    preload: "",
    _src: "",
    set src(value) { this._src = value; },
    get src() { return this._src; },
    addEventListener(name, listener) {
      const entries = listeners.get(name) || new Set();
      entries.add(listener);
      listeners.set(name, entries);
    },
    removeEventListener(name, listener) {
      listeners.get(name)?.delete(listener);
    },
    removeAttribute(name) {
      if (name === "src") this._src = "";
    },
    load() {
      if (this._src) {
        queueMicrotask(() => {
          for (const listener of listeners.get("loadedmetadata") || []) {
            listener();
          }
        });
      }
    },
  };
  Object.defineProperty(global, "document", {
    configurable: true,
    writable: true,
    value: { createElement: (tag) => tag === "audio" ? audioElement : null },
  });
  URL.createObjectURL = () => "blob:audio-test";
  URL.revokeObjectURL = () => {};
  class MockAudioContext {
    state = "running";
    async decodeAudioData() {
      return {
        length: 4,
        numberOfChannels: 2,
        duration: 4,
        sampleRate: 1,
        getChannelData(index) { return channels[index]; },
      };
    }
    async close() { this.state = "closed"; }
  }
  Object.defineProperty(global, "window", {
    configurable: true,
    writable: true,
    value: {
      AudioContext: MockAudioContext,
      setTimeout: global.setTimeout.bind(global),
      clearTimeout: global.clearTimeout.bind(global),
    },
  });

  try {
    const engine = new AudioEditingEngine();
    const file = new File([new Uint8Array([1])], "sample.wav");
    const blobs = await engine.trimAudioSegments(file, [
      { startTime: 0, endTime: 2 },
      { startTime: 2, endTime: 4 },
    ]);
    assert.equal(blobs.length, 2);
    assert.ok(blobs.every((blob) => blob.type === "audio/wav"));
    const first = new DataView(await blobs[0].arrayBuffer());
    assert.equal(first.getUint16(22, true), 2);
    assert.equal(first.getUint32(40, true), 8);
  } finally {
    if (originalWindow === undefined) delete global.window;
    else Object.defineProperty(global, "window", {
      configurable: true,
      writable: true,
      value: originalWindow,
    });
    if (originalDocument === undefined) delete global.document;
    else Object.defineProperty(global, "document", {
      configurable: true,
      writable: true,
      value: originalDocument,
    });
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  }
});

test("oscillator previews represent the selected waveform and enforce bounds", () => {
  const sine = createOscillatorPreview("sine", 64, 2);
  const square = createOscillatorPreview("square", 64, 2);
  const saw = createOscillatorPreview("sawtooth", 64, 2);
  const triangle = createOscillatorPreview("triangle", 64, 2);
  assert.equal(sine.length, 64);
  assert.ok(sine.some((sample) => sample > 0 && sample < 1));
  assert.ok(square.every((sample) => sample === 1));
  assert.ok(saw.some((sample) => sample === 0));
  assert.ok(triangle.some((sample) => sample < 1));
  assert.throws(() => createOscillatorPreview("sine", 4), /between 8 and 2,048/i);
});
