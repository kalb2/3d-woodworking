import { describe, expect, it } from 'vitest';
import { MemoryCommunityMedia, previewObjectKey } from './media.ts';

describe('community media', () => {
  it('stores and reads preview bytes in memory', async () => {
    const media = new MemoryCommunityMedia();
    const key = previewObjectKey('plan-1');
    const data = new Uint8Array([1, 2, 3]).buffer;
    await media.put(key, data, 'image/jpeg');
    const roundTrip = await media.get(key);
    expect(roundTrip?.contentType).toBe('image/jpeg');
    expect(new Uint8Array(roundTrip?.data ?? [])).toEqual(new Uint8Array([1, 2, 3]));
  });
});