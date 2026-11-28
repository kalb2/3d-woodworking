export const COMMUNITY_PREVIEW_MAX_BYTES = 400_000;
export const COMMUNITY_PHOTO_MAX_BYTES = 800_000;
export const COMMUNITY_MAX_PHOTOS_PER_PLAN = 6;
export const COMMUNITY_MEDIA_UPLOAD_MAX_PER_WINDOW = 30;

export const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/webp', 'image/png']);

export function previewObjectKey(planId: string): string {
  return `previews/${planId}.jpg`;
}

export function photoObjectKey(planId: string, photoId: string): string {
  return `photos/${planId}/${photoId}.jpg`;
}

export interface CommunityMedia {
  put(key: string, data: ArrayBuffer, contentType: string): Promise<void>;
  get(key: string): Promise<{ data: ArrayBuffer; contentType: string } | null>;
  delete(key: string): Promise<void>;
}

export interface MediaSnapshot {
  objects: [string, string][];
}

export class MemoryCommunityMedia implements CommunityMedia {
  private objects = new Map<string, { data: string; contentType: string }>();

  snapshot(): MediaSnapshot {
    return { objects: [...this.objects.entries()].map(([key, item]) => [key, JSON.stringify(item)]) };
  }

  restore(data: Partial<MediaSnapshot>) {
    this.objects.clear();
    for (const [key, raw] of data.objects ?? []) {
      try {
        const item = JSON.parse(raw) as { data: string; contentType: string };
        this.objects.set(key, item);
      } catch {
        // skip corrupt row
      }
    }
  }

  async put(key: string, data: ArrayBuffer, contentType: string): Promise<void> {
    const bytes = new Uint8Array(data);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
    this.objects.set(key, { data: btoa(binary), contentType });
  }

  async get(key: string): Promise<{ data: ArrayBuffer; contentType: string } | null> {
    const item = this.objects.get(key);
    if (!item) return null;
    const binary = atob(item.data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return { data: bytes.buffer, contentType: item.contentType };
  }

  async delete(key: string): Promise<void> {
    this.objects.delete(key);
  }
}

export interface R2Like {
  put(key: string, value: ArrayBuffer | ReadableStream, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(key: string): Promise<{ body: ReadableStream; httpMetadata?: { contentType?: string } } | null>;
  delete(key: string): Promise<void>;
}

export class R2CommunityMedia implements CommunityMedia {
  private readonly bucket: R2Like;

  constructor(bucket: R2Like) {
    this.bucket = bucket;
  }

  async put(key: string, data: ArrayBuffer, contentType: string): Promise<void> {
    await this.bucket.put(key, data, { httpMetadata: { contentType } });
  }

  async get(key: string): Promise<{ data: ArrayBuffer; contentType: string } | null> {
    const object = await this.bucket.get(key);
    if (!object) return null;
    const data = await new Response(object.body).arrayBuffer();
    return { data, contentType: object.httpMetadata?.contentType || 'image/jpeg' };
  }

  async delete(key: string): Promise<void> {
    await this.bucket.delete(key);
  }
}

export function uploadActorBucket(actorId: string): string {
  return `community:media:actor:${actorId}`;
}