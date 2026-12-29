/**
 * Makes a phone photo small enough for a weak connection: at most 1600 px, JPEG. The copy also has no
 * location or phone data in it. Returns the original when the browser can't read it; the server checks the type.
 */
export async function shrinkPhoto(file: File, max = 1600): Promise<Blob> {
  try {
    const img = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.close();
    return await new Promise<Blob>(done => canvas.toBlob(b => done(b ?? file), 'image/jpeg', 0.82));
  } catch {
    return file;
  }
}
