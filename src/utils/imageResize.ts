const MAX_EDGE = 1600;
const JPEG_QUALITY = 0.85;

export async function fileToResizedJpegBlob(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not prepare the image.');
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) reject(new Error('Could not compress that photo.'));
      else resolve(blob);
    }, 'image/jpeg', JPEG_QUALITY);
  });
}

export async function filesToResizedJpegBlobs(files: FileList | File[]): Promise<Blob[]> {
  const list = [...files];
  return Promise.all(list.map((file) => fileToResizedJpegBlob(file)));
}