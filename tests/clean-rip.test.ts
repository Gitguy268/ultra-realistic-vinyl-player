import { describe, expect, it } from 'vitest';
import { cleanRip } from '../src/audio/clean-rip';

/** Just enough of AudioBuffer and BaseAudioContext for cleanRip. */
function fakeBuffer(channels: Float32Array[], sampleRate: number) {
  return {
    length: channels[0].length,
    numberOfChannels: channels.length,
    sampleRate,
    getChannelData: (c: number) => channels[c],
  };
}
const ctx = {
  createBuffer: (n: number, length: number, sampleRate: number) =>
    fakeBuffer(
      Array.from({ length: n }, () => new Float32Array(length)),
      sampleRate,
    ),
};

function snrDb(ref: Float32Array, out: Float32Array): number {
  let s = 0;
  let e = 0;
  for (let i = 0; i < ref.length; i++) {
    s += ref[i] ** 2;
    e += (out[i] - ref[i]) ** 2;
  }
  return 10 * Math.log10(s / e);
}

describe('cleanRip', () => {
  const sr = 48000;
  const n = sr * 2 + 77; // not a multiple of the hop
  const tone = new Float32Array(n);
  for (let i = 0; i < n; i++)
    tone[i] =
      0.3 * Math.sin((2 * Math.PI * 440 * i) / sr) + 0.1 * Math.sin((2 * Math.PI * 1320 * i) / sr);

  it('keeps the length and leaves clean music alone', async () => {
    const out = await cleanRip(ctx, fakeBuffer([tone, tone.slice()], sr), () => false);
    expect(out?.length).toBe(n);
    // skip the first 20 ms: the model starts from silence
    const skip = Math.round(sr * 0.02);
    expect(snrDb(tone.subarray(skip), out!.getChannelData(0).subarray(skip))).toBeGreaterThan(25);
  });

  it('takes clicks out', async () => {
    const clicky = tone.slice();
    const near = new Uint8Array(n); // 2 ms around each click
    for (let i = sr / 4; i < n; i += sr / 5) {
      clicky[i] += 0.8;
      near.fill(1, i - 96, i + 96);
    }
    const out = (await cleanRip(ctx, fakeBuffer([clicky], sr), () => false))!.getChannelData(0);
    let before = 0;
    let after = 0;
    for (let i = 0; i < n; i++)
      if (near[i]) {
        before += (clicky[i] - tone[i]) ** 2;
        after += (out[i] - tone[i]) ** 2;
      }
    // the error left around the clicks is at least 6 dB below the clicks themselves
    expect(10 * Math.log10(before / after)).toBeGreaterThan(6);
  });

  it('stops when another track is loaded', async () => {
    const long = new Float32Array(sr * 20);
    expect(await cleanRip(ctx, fakeBuffer([long], sr), () => true)).toBeNull();
  });
});
