import { createChannel } from './decrackle/decrackle.js';

const HOP = 256;
/** Hand the page back its main thread this often while a track is being cleaned. */
const SLICE_MS = 30;

/** The parts of AudioBuffer and BaseAudioContext used here (so tests need no Web Audio). */
interface Track {
  readonly length: number;
  readonly numberOfChannels: number;
  readonly sampleRate: number;
  getChannelData(channel: number): Float32Array;
}
interface TrackMaker<T extends Track> {
  createBuffer(channels: number, length: number, sampleRate: number): T;
}

/**
 * "Clean my rip": runs LvW-DeCrackle over a decoded track before it reaches the deck, so clicks,
 * crackle, hiss and rumble that were in the file are gone and only the deck's own surface noise
 * remains. Same length out; the model's 256-sample delay is removed. Returns null when `stale()`
 * turns true (another track was loaded meanwhile).
 */
export async function cleanRip<T extends Track>(
  ctx: TrackMaker<T>,
  buffer: Track,
  stale: () => boolean,
): Promise<T | null> {
  const n = buffer.length;
  const frames = Math.ceil(n / HOP) + 1;
  const out = ctx.createBuffer(buffer.numberOfChannels, n, buffer.sampleRate);
  const chunk = new Float32Array(HOP);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const x = buffer.getChannelData(c);
    const y = out.getChannelData(c);
    const channel = createChannel(buffer.sampleRate);
    let slice = performance.now();
    for (let t = 0; t < frames; t++) {
      chunk.fill(0);
      chunk.set(x.subarray(t * HOP, Math.min(n, t * HOP + HOP)));
      const o = channel.push(chunk, false);
      // frame t finishes the samples [(t - 1) * HOP, t * HOP)
      if (t > 0) y.set(o.subarray(0, Math.min(HOP, n - (t - 1) * HOP)), (t - 1) * HOP);
      if (performance.now() - slice > SLICE_MS) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        if (stale()) return null;
        slice = performance.now();
      }
    }
  }
  return out;
}
