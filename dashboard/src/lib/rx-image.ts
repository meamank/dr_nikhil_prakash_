/**
 * Client-side prescription photo pre-processing (Pipeline 1).
 *
 * - EXIF orientation is corrected on decode (`imageOrientation: "from-image"`,
 *   with an <img> fallback where the option is unsupported).
 * - The longest edge is resized to max 1600px (aspect preserved).
 * - Export is JPEG quality 0.85 — legible handwriting at ~200-500 KB.
 * - Staff can apply quick 90° rotation steps before upload.
 */

export const RX_MAX_EDGE = 1600
export const RX_JPEG_QUALITY = 0.85

/** Decode an image file to a bitmap with EXIF orientation applied. */
export async function decodeRxImage(source: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(source, { imageOrientation: "from-image" })
  } catch {
    // Older engines ignore the option — fall back to a plain <img> decode
    // (orientation may be off; staff can fix it with the rotate buttons).
    const url = URL.createObjectURL(source)
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image()
        el.onload = () => resolve(el)
        el.onerror = () =>
          reject(new Error("Could not read that image file"))
        el.src = url
      })
      return await createImageBitmap(img)
    } finally {
      URL.revokeObjectURL(url)
    }
  }
}

/** Capture the current frame of a live <video> element as a bitmap. */
export async function captureVideoFrame(
  video: HTMLVideoElement
): Promise<ImageBitmap> {
  const width = video.videoWidth
  const height = video.videoHeight
  if (!width || !height) throw new Error("Camera is not ready yet")
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("Canvas is not available")
  ctx.drawImage(video, 0, 0, width, height)
  return await createImageBitmap(canvas)
}

/**
 * Render a bitmap to a canvas: applies `rotationDeg` (any multiple of 90),
 * then scales so the longest edge is RX_MAX_EDGE. Returns the canvas so the
 * caller can preview (toDataURL) or export (toBlob) from the same pixels.
 */
export function renderProcessed(
  bitmap: ImageBitmap,
  rotationDeg: number
): HTMLCanvasElement {
  const normalized = ((Math.round(rotationDeg / 90) % 4) + 4) % 4
  const swap = normalized % 2 === 1
  const srcW = swap ? bitmap.height : bitmap.width
  const srcH = swap ? bitmap.width : bitmap.height
  const scale = Math.min(1, RX_MAX_EDGE / Math.max(srcW, srcH))
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(srcW * scale))
  canvas.height = Math.max(1, Math.round(srcH * scale))
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("Canvas is not available")
  ctx.save()
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.rotate((normalized * Math.PI) / 2)
  ctx.scale(scale, scale)
  ctx.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2)
  ctx.restore()
  return canvas
}

/** Export a processed canvas as a JPEG blob ready for upload. */
export function canvasToJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("Could not compress photo")),
      "image/jpeg",
      RX_JPEG_QUALITY
    )
  })
}
