/** The largest size with the same proportions that fits. Never larger than the original. */
export function fit(
  width: number,
  height: number,
  maxWidth: number,
  maxHeight: number,
  maxArea = Infinity,
): [width: number, height: number] {
  const scale = Math.min(1, maxWidth / width, maxHeight / height, Math.sqrt(maxArea / (width * height)));
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
}

/** The type of an image from its first bytes, because the name and the given type can be wrong. */
export function typeOf(bytes: Uint8Array): string | undefined {
  const text = String.fromCharCode(...bytes.subarray(0, 12));
  if (text.startsWith('\xff\xd8\xff')) return 'image/jpeg';
  if (text.startsWith('\x89PNG')) return 'image/png';
  if (text.startsWith('GIF8')) return 'image/gif';
  if (/^RIFF[^]{4}WEBP/.test(text)) return 'image/webp';
  return undefined;
}

/** Gives a file name the ending of its new type. */
export function rename(name: string, type: string): string {
  const ending = type === 'image/jpeg' ? 'jpg' : type.replace('image/', '');
  if (type === 'image/jpeg' && /\.jpe?g$/i.test(name)) return name;
  if (name.toLowerCase().endsWith(`.${ending}`)) return name;
  return `${name.replace(/\.[^./\\]*$/, '') || 'photo'}.${ending}`;
}
