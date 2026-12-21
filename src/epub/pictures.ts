/**
 * A book's pictures, made no larger than a screen can show.
 *
 * A picture is unpacked to its full size in memory once it is drawn, four bytes a pixel: a photo of 3000 × 2000 takes
 * 24 MB however small it is shown. A book of 24 such photos grew Chrome's page by 700 MB as the reader scrolled through
 * them, past where an iPhone closes the page; shrunk, and drawn only near the screen (epub.ts), by 340 MB (crash red
 * team, 21 Dec 2026). A picture wider or taller than
 * LARGEST_SIDE_PX is drawn once at that size and kept so; the full picture is let go at once.
 */

/** The longest side a picture keeps, in pixels: a phone's width (about 400 points) at three pixels a point. */
export const LARGEST_SIDE_PX = 1200;
/** Pictures smaller than this, in bytes, are kept as they are without a look: a picture this small cannot be large. */
const SMALL_FILE_BYTES = 200_000;
/** Kinds of picture that are drawn smaller. An SVG is drawn at any size for nothing; a GIF may move. */
const SHRUNK_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/bmp']);

/** The size a picture of `width` × `height` is shrunk to, or null when it is small enough as it is. */
export function shrunkSize(width: number, height: number, largest = LARGEST_SIDE_PX): { width: number; height: number } | null {
  const side = Math.max(width, height);
  if (side <= largest) return null;
  const scale = largest / side;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * The picture as a blob no larger than LARGEST_SIDE_PX on either side: the same blob when it is small enough, of a
 * kind not shrunk, or when the browser cannot shrink it (no OffscreenCanvas). A JPEG stays a JPEG; other pictures,
 * which may be partly see-through, become PNGs.
 */
export async function fittedPicture(picture: Blob): Promise<Blob> {
  if (picture.size < SMALL_FILE_BYTES || !SHRUNK_TYPES.has(picture.type)) return picture;
  if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas !== 'function') return picture;
  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(picture);
    const size = shrunkSize(bitmap.width, bitmap.height);
    if (!size) return picture;
    const canvas = new OffscreenCanvas(size.width, size.height);
    const context = canvas.getContext('2d');
    if (!context) return picture;
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    bitmap.close();
    bitmap = undefined;
    const type = picture.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
    return await canvas.convertToBlob(type === 'image/jpeg' ? { type, quality: 0.9 } : { type });
  } catch {
    // A picture the browser cannot read is shown (or not) as the book has it.
    return picture;
  } finally {
    bitmap?.close();
  }
}
