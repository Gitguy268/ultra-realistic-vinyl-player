/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
/// <reference lib="dom.asynciterable" />
import { expect, test } from 'vitest';
import type { TrackStore } from '../src/library/db';
import { importFiles } from '../src/library/importer';

declare global {
  const __PROFILE__: 'app' | 'html';
}

/** The smallest MP3 the tag reader accepts: ID3v2.3 text frames, then two silent MPEG frames. */
function taggedMp3(frames: Record<string, string>): File {
  const text = new TextEncoder();
  const body = Object.entries(frames).flatMap(([id, value]) => {
    const data = [0, ...text.encode(value)];
    return [...text.encode(id), 0, 0, 0, data.length, 0, 0, ...data];
  });
  const size = [21, 14, 7, 0].map((shift) => (body.length >> shift) & 0x7f);
  const audio = new Uint8Array(417 * 2);
  for (const at of [0, 417]) audio.set([0xff, 0xfb, 0x90, 0x00], at);
  const head = new Uint8Array([...text.encode('ID3'), 3, 0, 0, ...size, ...body]);
  return new File([head, audio], 'untitled.mp3', { type: 'audio/mpeg' });
}

test('the tags of an imported file reach the track', async () => {
  const file = taggedMp3({
    TIT2: 'So What',
    TPE1: 'Miles Davis',
    TALB: 'Kind of Blue',
    TCON: 'Jazz',
    TYER: '1959',
  });
  const store = { add: async () => {}, put: async () => {} } as unknown as TrackStore;
  const { tracks } = await importFiles([file], store, () => {}, new AbortController().signal);
  expect(tracks[0]?.tags).toEqual({
    title: 'So What',
    artist: 'Miles Davis',
    album: 'Kind of Blue',
    year: 1959,
    genre: 'Jazz',
  });
});
