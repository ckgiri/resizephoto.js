import { fit, rename, typeOf } from './fit.js';

export type PhotoType = 'image/jpeg' | 'image/webp' | 'image/png';

export interface Options {
  /** In pixels. Default: 1920. */
  maxWidth?: number;
  /** In pixels. Default: 1920. */
  maxHeight?: number;
  /** Lowers the quality, and then the size, until the file is not larger than this. */
  maxBytes?: number;
  /** From 0 to 1, for JPEG and WebP. Default: 0.8. */
  quality?: number;
  /** Default: the type of the photo, and JPEG for types that browsers cannot write. */
  type?: PhotoType;
  /** Fills transparent parts in a JPEG. Default: white. */
  background?: string;
  /**
   * Returns the same file, with its metadata, when it fits already and would not get smaller. Default: true.
   * With false, the result never contains metadata such as the place where the photo was taken.
   */
  keepOriginal?: boolean;
  /** Stops the work. */
  signal?: AbortSignal;
}

type Canvas = HTMLCanvasElement | OffscreenCanvas;
type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** iPhones and iPads return an empty picture for a larger canvas. */
const MAX_AREA = 4096 * 4096;
/** Below this, photos look bad, and fewer pixels are the better way to save space. */
const LOWEST_QUALITY = 0.5;

/** Makes a photo smaller. Runs in a page or in a worker. */
export async function resizePhoto(photo: Blob, options: Options = {}): Promise<File> {
  const { maxWidth = 1920, maxHeight = 1920, maxBytes = Infinity, quality = 0.8, background = '#fff' } = options;
  const { keepOriginal = true, signal } = options;
  for (const [name, value] of Object.entries({ maxWidth, maxHeight, maxBytes, quality })) {
    if (!(value > 0)) throw new RangeError(`resizephoto.js: ${name} must be larger than 0`);
  }
  if (quality > 1) throw new RangeError('resizephoto.js: quality must be from 0 to 1, for example 0.8');
  signal?.throwIfAborted();
  if (typeof document === 'undefined' && typeof OffscreenCanvas === 'undefined') {
    throw new Error('resizephoto.js: this only works in a browser, and in workers only with OffscreenCanvas');
  }

  const found = typeOf(new Uint8Array(await photo.slice(0, 12).arrayBuffer())) ?? photo.type;
  // Animations and drawings are no photos, and would lose more than they gain.
  if (!options.type && /^image\/(?:gif|svg\+xml)$/.test(found)) return toFile(photo, photo, found);
  const wanted = options.type ?? (/^image\/(?:jpeg|png|webp)$/.test(found) ? found : 'image/jpeg');

  const source = await decode(photo, found);
  let canvas: Canvas | undefined;
  try {
    signal?.throwIfAborted();
    const { width, height } = source;
    let size = fit(width, height, maxWidth, maxHeight, MAX_AREA);
    const fits = size[0] === width && size[1] === height && photo.size <= maxBytes;
    let type = wanted;
    let result: Blob | undefined;

    while (!result) {
      release(canvas);
      canvas = draw(source, size, type === 'image/jpeg' ? background : undefined);
      let blob = await encode(canvas, type, quality);
      if (blob.type !== type) {
        // Safari cannot write WebP, and returns a PNG.
        type = isTransparent(canvas) ? 'image/png' : 'image/jpeg';
        blob = await encode(canvas, type, quality);
      }
      signal?.throwIfAborted();

      if (blob.size > maxBytes && type !== 'image/png') {
        blob = (await lowerQuality(canvas, type, quality, maxBytes, signal)) ?? blob;
      }
      if (blob.size <= maxBytes || Math.max(...size) <= 16) {
        result = blob;
      } else {
        const scale = Math.min(0.9, Math.sqrt(maxBytes / blob.size));
        size = fit(size[0], size[1], size[0] * scale, size[1] * scale);
      }
    }

    if (keepOriginal && fits && found === wanted && photo.size <= result.size) return toFile(photo, photo, found);
    return toFile(result, photo, type);
  } finally {
    release(canvas);
    if ('close' in source) source.close();
  }
}

/** The best quality that is small enough, or undefined when even the lowest quality is too large. */
async function lowerQuality(
  canvas: Canvas,
  type: string,
  highest: number,
  maxBytes: number,
  signal: AbortSignal | undefined,
): Promise<Blob | undefined> {
  let low = Math.min(LOWEST_QUALITY, highest);
  let high = highest;
  let best = await encode(canvas, type, low);
  if (best.size > maxBytes) return undefined;
  for (let step = 0; step < 4 && high - low > 0.02; step++) {
    signal?.throwIfAborted();
    const middle = (low + high) / 2;
    const blob = await encode(canvas, type, middle);
    if (blob.size <= maxBytes) {
      best = blob;
      low = middle;
    } else high = middle;
  }
  return best;
}

/** Reads the photo and turns it the right way up. */
async function decode(photo: Blob, type: string): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(photo, { imageOrientation: 'from-image' });
  } catch {
    // Some browsers read more types, such as SVG, only in an image element.
    if (typeof document !== 'undefined') {
      const url = URL.createObjectURL(photo);
      try {
        const image = new Image();
        image.src = url;
        await image.decode();
        if (image.width && image.height) return image;
      } catch {
        // The message below is clearer.
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    throw new TypeError(`resizephoto.js: this browser cannot read the file (${type || 'unknown type'})`);
  }
}

function draw(source: ImageBitmap | HTMLImageElement, [width, height]: [number, number], background?: string): Canvas {
  let from: ImageBitmap | HTMLImageElement | Canvas = source;
  let size: [number, number] = [source.width, source.height];
  // Some browsers skip pixels when a picture gets much smaller at once, so it is halved step by step.
  while (size[0] > width * 2 && size[1] > height * 2) {
    size = fit(size[0], size[1], Math.ceil(size[0] / 2), Math.ceil(size[1] / 2), MAX_AREA);
    const half = paint(from, size);
    if (from !== source) release(from as Canvas);
    from = half;
  }
  const canvas = paint(from, [width, height], background);
  if (from !== source) release(from as Canvas);
  return canvas;
}

function paint(from: CanvasImageSource, [width, height]: [number, number], background?: string): Canvas {
  const canvas =
    typeof document === 'undefined'
      ? new OffscreenCanvas(width, height)
      : Object.assign(document.createElement('canvas'), { width, height });
  const context = canvas.getContext('2d') as Context | null;
  if (!context) throw new Error('resizephoto.js: the browser has no memory left for this photo');
  if (background) {
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);
  }
  context.imageSmoothingQuality = 'high';
  context.drawImage(from, 0, 0, width, height);
  return canvas;
}

async function encode(canvas: Canvas, type: string, quality: number): Promise<Blob> {
  const blob =
    'convertToBlob' in canvas
      ? await canvas.convertToBlob({ type, quality })
      : await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  if (!blob) throw new Error('resizephoto.js: the browser could not write the photo');
  return blob;
}

function isTransparent(canvas: Canvas): boolean {
  const { data } = (canvas.getContext('2d') as Context).getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) return true;
  return false;
}

/** Safari keeps the memory of a canvas for a long time, unless it is empty. */
function release(canvas: Canvas | undefined): void {
  if (canvas) canvas.width = canvas.height = 0;
}

function toFile(content: Blob, photo: Blob, type: string): File {
  if (content === photo && photo instanceof File) return photo;
  const { name = 'photo', lastModified = Date.now() } = photo as Partial<File>;
  return new File([content], rename(name, type), { type, lastModified });
}
