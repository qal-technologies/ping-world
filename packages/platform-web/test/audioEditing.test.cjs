const test = require("node:test");
const assert = require("node:assert/strict");
const { AudioEditingEngine, applyAudioFades } = require("../../../.pw-platform-tests/platform-web/src/audioEditing.js");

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
